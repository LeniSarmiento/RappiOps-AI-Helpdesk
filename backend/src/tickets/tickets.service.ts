import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  Prisma,
  TicketCategory,
  TicketPriority,
  TicketSource,
  TicketStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { CreateTicketMessageDto } from './dto/create-ticket-message.dto';
import { ListTicketsQueryDto } from './dto/list-tickets-query.dto';
import {
  ALLOWED_STATUS_TRANSITIONS,
  isStatusTransitionAllowed,
} from './ticket-transitions';
import {
  mapTicketToResponse,
  TicketResponse,
  TicketWithRelations,
} from './ticket.mapper';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 6;
const MAX_CODE_GENERATION_ATTEMPTS = 3;
const MAX_CONCURRENCY_RETRIES = 6;

const TICKET_RELATIONS_INCLUDE = {
  assignedTo: true,
  messages: {
    orderBy: { createdAt: 'asc' as const },
  },
  timelineEvents: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.TicketInclude;

const PRISMA_CONNECTION_ERROR_CODES = new Set([
  'P1000',
  'P1001',
  'P1002',
  'P1008',
  'P1017',
]);

class ConcurrentTicketModificationError extends Error {
  constructor() {
    super('El estado del ticket cambió concurrentemente');
  }
}

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListTicketsQueryDto = {}): Promise<TicketResponse[]> {
    try {
      const where: Prisma.TicketWhereInput = {};

      if (query.status) {
        where.status = query.status;
      }
      if (query.priority) {
        where.priority = query.priority;
      }
      if (query.category) {
        where.category = query.category;
      }
      if (query.search) {
        where.OR = [
          { code: { contains: query.search, mode: 'insensitive' } },
          { title: { contains: query.search, mode: 'insensitive' } },
          { merchantName: { contains: query.search, mode: 'insensitive' } },
        ];
      }

      const tickets = await this.prisma.ticket.findMany({
        where,
        include: TICKET_RELATIONS_INCLUDE,
        orderBy: { createdAt: 'desc' },
      });

      const now = new Date();
      return tickets.map((ticket) => mapTicketToResponse(ticket, now));
    } catch (error) {
      this.handlePersistenceError(error, 'listar tickets');
    }
  }

  async findOne(id: string): Promise<TicketResponse> {
    const normalizedId = id.trim();
    if (!normalizedId) {
      throw new NotFoundException('Ticket no encontrado');
    }

    try {
      const ticket = await this.prisma.ticket.findUnique({
        where: { id: normalizedId },
        include: TICKET_RELATIONS_INCLUDE,
      });

      if (!ticket) {
        throw new NotFoundException(`Ticket ${normalizedId} no encontrado`);
      }

      return mapTicketToResponse(ticket);
    } catch (error) {
      this.handlePersistenceError(error, `consultar ticket ${normalizedId}`);
    }
  }

  async create(dto: CreateTicketDto): Promise<TicketResponse> {
    const category = dto.category ?? TicketCategory.GENERAL;
    const priority = dto.priority ?? TicketPriority.MEDIUM;

    for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
      const code = this.generateReadableCode();
      try {
        const created = await this.prisma.$transaction(async (tx) => {
          return tx.ticket.create({
            data: {
              code,
              title: dto.title,
              description: dto.description,
              merchantName: dto.merchantName,
              merchantEmail: dto.merchantEmail ?? null,
              source: TicketSource.WEB_FORM,
              status: TicketStatus.NEW,
              priority,
              category,
              aiClassified: false,
              aiConfidence: null,
              aiSuggestedReply: null,
              assignedToId: null,
              slaDeadline: null,
              slaBreached: false,
              messages: {
                create: {
                  authorId: null,
                  senderName: dto.merchantName,
                  senderType: 'MERCHANT',
                  body: dto.description,
                },
              },
              timelineEvents: {
                create: {
                  eventType: 'INGESTED',
                  description: 'Ticket creado desde formulario web',
                  metadata: {
                    source: TicketSource.WEB_FORM,
                    category,
                    priority,
                    authenticated: false,
                  },
                },
              },
            },
            include: TICKET_RELATIONS_INCLUDE,
          });
        });

        return mapTicketToResponse(created);
      } catch (error) {
        if (
          this.isUniqueCodeCollision(error) &&
          attempt < MAX_CODE_GENERATION_ATTEMPTS
        ) {
          continue;
        }
        this.handlePersistenceError(error, 'crear ticket');
      }
    }

    throw new InternalServerErrorException(
      'No fue posible generar un código único para el ticket',
    );
  }

  async update(id: string, dto: UpdateTicketDto): Promise<TicketResponse> {
    const normalizedId = id.trim();
    if (!normalizedId) {
      throw new NotFoundException('Ticket no encontrado');
    }

    if (
      dto.status === undefined &&
      dto.priority === undefined &&
      dto.category === undefined
    ) {
      throw new BadRequestException(
        'Debe proporcionar al menos un campo válido para actualizar (status, priority o category)',
      );
    }

    try {
      const updated = await this.runSerializableWithRetry(async (tx) => {
        const existing = await tx.ticket.findUnique({
          where: { id: normalizedId },
        });

        if (!existing) {
          throw new NotFoundException(`Ticket ${normalizedId} no encontrado`);
        }

        const statusChanged =
          dto.status !== undefined && dto.status !== existing.status;

        if (
          statusChanged &&
          dto.status &&
          !isStatusTransitionAllowed(existing.status, dto.status)
        ) {
          const allowed = ALLOWED_STATUS_TRANSITIONS[existing.status];
          const allowedLabel =
            allowed.length > 0 ? allowed.join(', ') : 'ninguna (estado terminal)';
          throw new BadRequestException(
            `Transición de estado no permitida: ${existing.status} -> ${dto.status}. Permitidas: ${allowedLabel}`,
          );
        }

        const now = new Date();
        const scalarData: Prisma.TicketUpdateManyMutationInput = {};
        const eventsToCreate: Array<{
          eventType: string;
          description: string;
          metadata: Prisma.InputJsonValue;
        }> = [];

        if (statusChanged && dto.status) {
          scalarData.status = dto.status;
          if (dto.status === TicketStatus.RESOLVED && !existing.resolvedAt) {
            scalarData.resolvedAt = now;
          }
          eventsToCreate.push({
            eventType: 'STATUS_CHANGED',
            description: `Estado cambiado de ${existing.status} a ${dto.status}`,
            metadata: {
              from: existing.status,
              to: dto.status,
            },
          });
        }

        const changedAttributes: Record<string, { from: string; to: string }> =
          {};

        if (dto.priority !== undefined && dto.priority !== existing.priority) {
          scalarData.priority = dto.priority;
          changedAttributes.priority = {
            from: existing.priority,
            to: dto.priority,
          };
        }

        if (dto.category !== undefined && dto.category !== existing.category) {
          scalarData.category = dto.category;
          changedAttributes.category = {
            from: existing.category,
            to: dto.category,
          };
        }

        if (Object.keys(changedAttributes).length > 0) {
          eventsToCreate.push({
            eventType: 'TICKET_UPDATED',
            description: `Atributos actualizados: ${Object.keys(changedAttributes).join(', ')}`,
            metadata: changedAttributes,
          });
        }

        if (Object.keys(scalarData).length > 0) {
          scalarData.updatedAt = now;
          const result = await tx.ticket.updateMany({
            where: {
              id: normalizedId,
              status: existing.status,
            },
            data: scalarData,
          });

          if (result.count === 0) {
            throw new ConcurrentTicketModificationError();
          }

          for (const ev of eventsToCreate) {
            await tx.ticketEvent.create({
              data: {
                ticketId: normalizedId,
                eventType: ev.eventType,
                description: ev.description,
                metadata: ev.metadata,
              },
            });
          }
        }

        return tx.ticket.findUniqueOrThrow({
          where: { id: normalizedId },
          include: TICKET_RELATIONS_INCLUDE,
        });
      });

      return mapTicketToResponse(updated);
    } catch (error) {
      this.handlePersistenceError(error, `actualizar ticket ${normalizedId}`);
    }
  }

  async addMessage(
    id: string,
    dto: CreateTicketMessageDto,
  ): Promise<TicketResponse> {
    const normalizedId = id.trim();
    if (!normalizedId) {
      throw new NotFoundException('Ticket no encontrado');
    }

    const senderType = dto.senderType ?? 'AGENT';
    const closeTicket = dto.closeTicket === true;

    if (senderType === 'MERCHANT' && closeTicket) {
      throw new BadRequestException(
        'Un mensaje enviado con senderType MERCHANT no puede cerrar ni resolver un ticket',
      );
    }

    try {
      const updated = await this.runSerializableWithRetry(async (tx) => {
        const existing = await tx.ticket.findUnique({
          where: { id: normalizedId },
        });

        if (!existing) {
          throw new NotFoundException(`Ticket ${normalizedId} no encontrado`);
        }

        // Regla explícita: RESOLVED es terminal y no acepta nuevos mensajes.
        if (existing.status === TicketStatus.RESOLVED) {
          throw new BadRequestException(
            'El ticket se encuentra en estado RESOLVED y no admite mensajes adicionales',
          );
        }

        if (
          closeTicket &&
          !isStatusTransitionAllowed(existing.status, TicketStatus.RESOLVED)
        ) {
          throw new BadRequestException(
            `No se puede cerrar el ticket desde el estado ${existing.status}`,
          );
        }

        const now = new Date();
        const isFirstAgentResponse =
          senderType === 'AGENT' && existing.firstRespondedAt === null;

        const scalarUpdate: Prisma.TicketUpdateManyMutationInput = {
          updatedAt: now,
        };

        if (isFirstAgentResponse) {
          scalarUpdate.firstRespondedAt = now;
        }

        if (closeTicket) {
          scalarUpdate.status = TicketStatus.RESOLVED;
          if (!existing.resolvedAt) {
            scalarUpdate.resolvedAt = now;
          }
        }

        // Condición atómica sobre status y firstRespondedAt para impedir que dos respuestas
        // simultáneas sobrescriban la primera respuesta o violen un estado terminal.
        const guard = await tx.ticket.updateMany({
          where: {
            id: normalizedId,
            status: existing.status,
            ...(senderType === 'AGENT'
              ? { firstRespondedAt: existing.firstRespondedAt }
              : {}),
          },
          data: scalarUpdate,
        });

        if (guard.count === 0) {
          throw new ConcurrentTicketModificationError();
        }

        await tx.ticketMessage.create({
          data: {
            ticketId: normalizedId,
            authorId: null,
            senderName: dto.senderName,
            senderType,
            body: dto.body,
          },
        });

        await tx.ticketEvent.create({
          data: {
            ticketId: normalizedId,
            eventType:
              senderType === 'AGENT' ? 'AGENT_REPLIED' : 'MERCHANT_REPLIED',
            description:
              senderType === 'AGENT'
                ? isFirstAgentResponse
                  ? 'Primera respuesta registrada (rol declarado: agente, sin autenticar)'
                  : 'Respuesta registrada (rol declarado: agente, sin autenticar)'
                : 'Mensaje registrado (rol declarado: comercio, sin autenticar)',
            metadata: {
              declaredSenderName: dto.senderName,
              declaredSenderType: senderType,
              isFirstResponse: isFirstAgentResponse,
              authenticated: false,
            },
          },
        });

        if (closeTicket) {
          await tx.ticketEvent.create({
            data: {
              ticketId: normalizedId,
              eventType: 'STATUS_CHANGED',
              description: `Estado cambiado de ${existing.status} a ${TicketStatus.RESOLVED}`,
              metadata: {
                from: existing.status,
                to: TicketStatus.RESOLVED,
                trigger: 'reply_close',
              },
            },
          });
        }

        return tx.ticket.findUniqueOrThrow({
          where: { id: normalizedId },
          include: TICKET_RELATIONS_INCLUDE,
        });
      });

      return mapTicketToResponse(updated);
    } catch (error) {
      this.handlePersistenceError(
        error,
        `agregar mensaje al ticket ${normalizedId}`,
      );
    }
  }

  generateReadableCode(): string {
    const bytes = randomBytes(CODE_LENGTH);
    let suffix = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    return `TK-${suffix}`;
  }

  private async runSerializableWithRetry(
    operation: (tx: Prisma.TransactionClient) => Promise<TicketWithRelations>,
  ): Promise<TicketWithRelations> {
    for (let attempt = 1; attempt <= MAX_CONCURRENCY_RETRIES; attempt++) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (
          this.isRetryableConcurrencyError(error) &&
          attempt < MAX_CONCURRENCY_RETRIES
        ) {
          const backoffMs = 5 * attempt;
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          continue;
        }
        if (this.isRetryableConcurrencyError(error)) {
          throw new ConflictException(
            'El ticket fue modificado concurrentemente; por favor reintenta la operación',
          );
        }
        throw error;
      }
    }

    throw new ConflictException(
      'El ticket fue modificado concurrentemente; por favor reintenta la operación',
    );
  }

  private isRetryableConcurrencyError(error: unknown): boolean {
    if (error instanceof ConcurrentTicketModificationError) {
      return true;
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    ) {
      return true;
    }
    return false;
  }

  private isUniqueCodeCollision(error: unknown): boolean {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
      return false;
    }
    if (error.code !== 'P2002') {
      return false;
    }
    const target = error.meta?.target;
    return Array.isArray(target)
      ? target.includes('code')
      : String(target ?? '').includes('code');
  }

  private handlePersistenceError(error: unknown, operation: string): never {
    if (error instanceof HttpException) {
      throw error;
    }

    if (
      error instanceof Prisma.PrismaClientInitializationError ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        PRISMA_CONNECTION_ERROR_CODES.has(error.code))
    ) {
      this.logger.error(`Base de datos no disponible al ${operation}`);
      throw new ServiceUnavailableException(
        'Servicio de base de datos no disponible temporalmente',
      );
    }

    const message = error instanceof Error ? error.message : 'Error desconocido';
    this.logger.error(`Error de persistencia al ${operation}: ${message}`);
    throw new InternalServerErrorException(
      'Error interno al procesar la operación de tickets',
    );
  }
}
