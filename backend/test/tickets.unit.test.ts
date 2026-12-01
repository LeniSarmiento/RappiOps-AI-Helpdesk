import 'reflect-metadata';
import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import {
  Prisma,
  TicketCategory,
  TicketPriority,
  TicketSource,
  TicketStatus,
  UserRole,
} from '@prisma/client';
import { CreateTicketDto } from '../src/tickets/dto/create-ticket.dto';
import { UpdateTicketDto } from '../src/tickets/dto/update-ticket.dto';
import { CreateTicketMessageDto } from '../src/tickets/dto/create-ticket-message.dto';
import { isStatusTransitionAllowed } from '../src/tickets/ticket-transitions';
import {
  mapTicketToResponse,
  TicketWithRelations,
} from '../src/tickets/ticket.mapper';
import { TicketsService } from '../src/tickets/tickets.service';
import { HealthService } from '../src/health/health.service';
import { PrismaService } from '../src/prisma/prisma.service';

const validationPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

function buildPrismaTicket(
  overrides: Partial<TicketWithRelations> = {},
): TicketWithRelations {
  const createdAt = new Date('2026-12-01T10:00:00.000Z');
  return {
    id: 'ticket-1',
    code: 'TK-8K2M4P',
    externalEventId: null,
    title: 'Retraso en liquidación SPEI',
    description: 'No se reflejó el pago semanal del comercio.',
    merchantName: 'Papa Johns Chapinero',
    merchantEmail: 'soporte@papajohns.co',
    source: TicketSource.WEB_FORM,
    status: TicketStatus.NEW,
    priority: TicketPriority.MEDIUM,
    category: TicketCategory.GENERAL,
    aiClassified: false,
    aiConfidence: null,
    aiSuggestedReply: null,
    slaDeadline: null,
    slaBreached: false,
    firstRespondedAt: null,
    resolvedAt: null,
    assignedToId: null,
    assignedTo: null,
    createdAt,
    updatedAt: createdAt,
    messages: [],
    timelineEvents: [],
    ...overrides,
  };
}

/**
 * Crea un doble de Prisma en memoria que simula el comportamiento atómico de
 * updateMany condicional para probar carreras de concurrencia determinísticamente.
 */
function createInMemoryTicketStore(initial: TicketWithRelations) {
  let current: TicketWithRelations = {
    ...initial,
    messages: [...initial.messages],
    timelineEvents: [...initial.timelineEvents],
  };
  let seq = 1;

  const mockPrisma = {
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      // Snapshot de trabajo para atomicidad: solo se aplica si la transacción completa sin error
      let draft: TicketWithRelations | null = null;
      const pendingMessages: TicketWithRelations['messages'] = [];
      const pendingEvents: TicketWithRelations['timelineEvents'] = [];

      const tx = {
        ticket: {
          findUnique: async ({ where }: { where: { id: string } }) => {
            await Promise.resolve();
            if (where.id !== current.id) return null;
            return { ...current };
          },
          updateMany: async ({
            where,
            data,
          }: {
            where: {
              id: string;
              status?: TicketStatus;
              firstRespondedAt?: Date | null;
            };
            data: Partial<TicketWithRelations>;
          }) => {
            await Promise.resolve();
            if (where.id !== current.id) {
              return { count: 0 };
            }
            if (where.status !== undefined && current.status !== where.status) {
              return { count: 0 };
            }
            if ('firstRespondedAt' in where) {
              const currTime = current.firstRespondedAt?.getTime() ?? null;
              const expTime = where.firstRespondedAt?.getTime() ?? null;
              if (currTime !== expTime) {
                return { count: 0 };
              }
            }

            draft = {
              ...current,
              ...data,
            };
            // Aplicamos inmediatamente la fila actualizada (simulando el commit de la fila bloqueada)
            current = draft;
            return { count: 1 };
          },
          findUniqueOrThrow: async () => ({
            ...current,
            messages: [...current.messages, ...pendingMessages],
            timelineEvents: [...current.timelineEvents, ...pendingEvents],
          }),
        },
        ticketMessage: {
          create: async ({
            data,
          }: {
            data: {
              ticketId: string;
              authorId: string | null;
              senderName: string;
              senderType: string;
              body: string;
            };
          }) => {
            const msg = {
              id: `msg-${seq++}`,
              ...data,
              createdAt: new Date(),
            };
            pendingMessages.push(msg);
            return msg;
          },
        },
        ticketEvent: {
          create: async ({
            data,
          }: {
            data: {
              ticketId: string;
              eventType: string;
              description: string;
              metadata: Prisma.JsonValue;
            };
          }) => {
            const ev = {
              id: `ev-${seq++}`,
              ...data,
              createdAt: new Date(),
            };
            pendingEvents.push(ev);
            return ev;
          },
        },
      };

      const result = await fn(tx);
      current = {
        ...current,
        messages: [...current.messages, ...pendingMessages],
        timelineEvents: [...current.timelineEvents, ...pendingEvents],
      };
      return result;
    },
  } as unknown as PrismaService;

  return {
    mockPrisma,
    getState: () => current,
  };
}

describe('DTO validation (incluyendo rechazo estricto de null)', () => {
  it('acepta un CreateTicketDto válido y convierte correo vacío en undefined', async () => {
    const result = await validationPipe.transform(
      {
        merchantName: '  Burger King Norte  ',
        merchantEmail: '   ',
        title: '  Fallo en POS  ',
        description: 'El conector POS devuelve timeout 504.',
      },
      { type: 'body', metatype: CreateTicketDto },
    );

    assert.equal(result.merchantName, 'Burger King Norte');
    assert.equal(result.merchantEmail, undefined);
    assert.equal(result.title, 'Fallo en POS');
  });

  it('rechaza null en priority, status y category dentro de UpdateTicketDto', async () => {
    for (const payload of [
      { priority: null },
      { status: null },
      { category: null },
    ]) {
      await assert.rejects(
        () =>
          validationPipe.transform(payload, {
            type: 'body',
            metatype: UpdateTicketDto,
          }),
        BadRequestException,
      );
    }
  });

  it('rechaza null en campos opcionales de CreateTicketDto y CreateTicketMessageDto', async () => {
    for (const payload of [
      {
        merchantName: 'Comercio Demo',
        merchantEmail: null,
        title: 'Asunto válido',
        description: 'Descripción válida del incidente.',
      },
      {
        merchantName: 'Comercio Demo',
        title: 'Asunto válido',
        description: 'Descripción válida del incidente.',
        priority: null,
      },
      {
        merchantName: 'Comercio Demo',
        title: 'Asunto válido',
        description: 'Descripción válida del incidente.',
        category: null,
      },
    ]) {
      await assert.rejects(
        () =>
          validationPipe.transform(payload, {
            type: 'body',
            metatype: CreateTicketDto,
          }),
        BadRequestException,
      );
    }

    for (const msgPayload of [
      { senderName: 'Agente', body: 'Respuesta', closeTicket: null },
      { senderName: 'Agente', body: 'Respuesta', senderType: null },
      { senderName: 'Agente', body: 'Respuesta', closeTicket: 'true' },
      { senderName: 'Agente', body: 'Respuesta', senderType: 'SYSTEM' },
    ]) {
      await assert.rejects(
        () =>
          validationPipe.transform(msgPayload, {
            type: 'body',
            metatype: CreateTicketMessageDto,
          }),
        BadRequestException,
      );
    }
  });

  it('rechaza campos internos, correos inválidos y enums desconocidos', async () => {
    await assert.rejects(
      () =>
        validationPipe.transform(
          {
            merchantName: 'Burger King Norte',
            title: 'Fallo en POS',
            description: 'El conector POS devuelve timeout 504.',
            status: 'RESOLVED',
            aiClassified: true,
          },
          { type: 'body', metatype: CreateTicketDto },
        ),
      BadRequestException,
    );

    await assert.rejects(
      () =>
        validationPipe.transform(
          {
            merchantName: 'Burger King Norte',
            merchantEmail: 'correo-invalido',
            title: 'Fallo en POS',
            description: 'El conector POS devuelve timeout 504.',
            category: 'OTRA',
          },
          { type: 'body', metatype: CreateTicketDto },
        ),
      BadRequestException,
    );

    await assert.rejects(
      () =>
        validationPipe.transform(
          {
            status: TicketStatus.RESOLVED,
            resolvedAt: '2026-12-01T10:00:00.000Z',
          },
          { type: 'body', metatype: UpdateTicketDto },
        ),
      BadRequestException,
    );
  });
});

describe('Transiciones de estado', () => {
  it('permite transiciones válidas y bloquea regresiones desde RESOLVED o hacia NEW', () => {
    assert.equal(
      isStatusTransitionAllowed(TicketStatus.NEW, TicketStatus.ESCALATED),
      true,
    );
    assert.equal(
      isStatusTransitionAllowed(TicketStatus.NEW, TicketStatus.RESOLVED),
      true,
    );
    assert.equal(
      isStatusTransitionAllowed(TicketStatus.ASSIGNED, TicketStatus.RESOLVED),
      true,
    );
    assert.equal(
      isStatusTransitionAllowed(TicketStatus.ESCALATED, TicketStatus.ASSIGNED),
      true,
    );
    assert.equal(
      isStatusTransitionAllowed(TicketStatus.RESOLVED, TicketStatus.NEW),
      false,
    );
    assert.equal(
      isStatusTransitionAllowed(TicketStatus.RESOLVED, TicketStatus.ASSIGNED),
      false,
    );
    assert.equal(
      isStatusTransitionAllowed(TicketStatus.ASSIGNED, TicketStatus.NEW),
      false,
    );
  });
});

describe('TicketMapper y semántica de SLA', () => {
  it('representa tickets sin SLA como UNCONFIGURED con slaSecondsLeft null (no cero ni vencido)', () => {
    const now = new Date('2026-12-01T10:05:00.000Z');
    const mapped = mapTicketToResponse(buildPrismaTicket(), now);

    assert.equal(mapped.slaStatus, 'UNCONFIGURED');
    assert.equal(mapped.slaSecondsLeft, null);
    assert.equal(mapped.slaBreached, false);
    assert.equal(mapped.aiClassified, false);
    assert.equal(mapped.aiConfidence, null);
    assert.equal(mapped.aiSuggestedReply, null);
    assert.equal(mapped.assignedAgentName, null);
  });

  it('distingue RUNNING, RESPONDED, OVERDUE y RESOLVED correctamente', () => {
    const now = new Date('2026-12-01T10:05:00.000Z');

    const running = mapTicketToResponse(
      buildPrismaTicket({
        slaDeadline: new Date('2026-12-01T10:15:00.000Z'),
        assignedToId: 'u1',
        assignedTo: {
          id: 'u1',
          name: 'Valeria Rojas',
          email: 'valeria@rappiops.local',
          role: UserRole.SUPERVISOR,
          specialty: TicketCategory.PAYMENTS,
          isAvailable: true,
          avatarUrl: null,
          createdAt: now,
          updatedAt: now,
        },
      }),
      now,
    );
    assert.equal(running.slaStatus, 'RUNNING');
    assert.equal(running.slaSecondsLeft, 600);
    assert.equal(running.assignedAgentInitials, 'VR');

    const responded = mapTicketToResponse(
      buildPrismaTicket({
        slaDeadline: new Date('2026-12-01T10:15:00.000Z'),
        firstRespondedAt: new Date('2026-12-01T10:03:00.000Z'),
      }),
      now,
    );
    assert.equal(responded.slaStatus, 'RESPONDED');
    assert.equal(responded.slaSecondsLeft, null);

    const overdue = mapTicketToResponse(
      buildPrismaTicket({
        slaDeadline: new Date('2026-12-01T10:01:00.000Z'),
        firstRespondedAt: null,
        slaBreached: false,
      }),
      now,
    );
    assert.equal(overdue.slaStatus, 'OVERDUE');
    assert.equal(overdue.slaSecondsLeft, 0);
    // El mapper no falsifica slaBreached persistido en base de datos
    assert.equal(overdue.slaBreached, false);

    const resolved = mapTicketToResponse(
      buildPrismaTicket({
        status: TicketStatus.RESOLVED,
        slaDeadline: new Date('2026-12-01T10:15:00.000Z'),
        resolvedAt: new Date('2026-12-01T10:04:00.000Z'),
      }),
      now,
    );
    assert.equal(resolved.slaStatus, 'RESOLVED');
    assert.equal(resolved.slaSecondsLeft, null);
  });

  it('marca explícitamente mensajes sin authorId como no autenticados', () => {
    const mapped = mapTicketToResponse(
      buildPrismaTicket({
        messages: [
          {
            id: 'm1',
            ticketId: 'ticket-1',
            authorId: null,
            senderName: 'Operador Declarado',
            senderType: 'AGENT',
            body: 'Hola',
            createdAt: new Date('2026-12-01T10:01:00.000Z'),
          },
        ],
      }),
    );

    assert.equal(mapped.messages[0].authenticated, false);
    assert.match(mapped.messages[0].senderRoleLabel, /sin autenticar/i);
  });
});

describe('TicketsService concurrencia, reglas de negocio y errores', () => {
  it('rechaza actualizaciones vacías con 400 BadRequestException', async () => {
    const service = new TicketsService({} as PrismaService);
    await assert.rejects(
      () => service.update('ticket-1', {}),
      BadRequestException,
    );
  });

  it('devuelve lista vacía [] cuando no existen tickets en la base de datos', async () => {
    const mockPrisma = {
      ticket: {
        findMany: async () => [],
      },
    } as unknown as PrismaService;
    const service = new TicketsService(mockPrisma);

    const result = await service.findAll({});
    assert.deepEqual(result, []);
  });

  it('impide que dos respuestas simultáneas sobrescriban firstRespondedAt o dupliquen el evento de primera respuesta', async () => {
    const { mockPrisma, getState } = createInMemoryTicketStore(
      buildPrismaTicket({ firstRespondedAt: null }),
    );
    const service = new TicketsService(mockPrisma);

    const [resA, resB] = await Promise.all([
      service.addMessage('ticket-1', {
        senderName: 'Agente A',
        senderType: 'AGENT',
        body: 'Respuesta concurrente A',
      }),
      service.addMessage('ticket-1', {
        senderName: 'Agente B',
        senderType: 'AGENT',
        body: 'Respuesta concurrente B',
      }),
    ]);

    assert.ok(resA.firstRespondedAt);
    assert.equal(resA.firstRespondedAt, resB.firstRespondedAt);

    const finalState = getState();
    assert.equal(finalState.messages.length, 2);

    const firstResponseEvents = finalState.timelineEvents.filter((ev) => {
      const meta = ev.metadata as Record<string, unknown> | null;
      return meta?.isFirstResponse === true;
    });
    assert.equal(firstResponseEvents.length, 1);
  });

  it('protege el estado terminal RESOLVED frente a actualizaciones concurrentes', async () => {
    const { mockPrisma, getState } = createInMemoryTicketStore(
      buildPrismaTicket({ status: TicketStatus.NEW }),
    );
    const service = new TicketsService(mockPrisma);

    const results = await Promise.allSettled([
      service.update('ticket-1', { status: TicketStatus.RESOLVED }),
      service.update('ticket-1', { status: TicketStatus.ASSIGNED }),
    ]);

    // Si RESOLVED se aplicó primero, ASSIGNED debe fallar con BadRequestException;
    // si ASSIGNED se aplicó primero, RESOLVED pasa después y el estado final sigue siendo RESOLVED.
    assert.equal(getState().status, TicketStatus.RESOLVED);
    const rejected = results.filter((r) => r.status === 'rejected');
    for (const r of rejected) {
      if (r.status === 'rejected') {
        assert.ok(r.reason instanceof BadRequestException);
      }
    }
  });

  it('impide que un mensaje MERCHANT cierre el ticket o registre firstRespondedAt', async () => {
    const { mockPrisma, getState } = createInMemoryTicketStore(
      buildPrismaTicket({ status: TicketStatus.NEW, firstRespondedAt: null }),
    );
    const service = new TicketsService(mockPrisma);

    await assert.rejects(
      () =>
        service.addMessage('ticket-1', {
          senderName: 'Comercio Aliado',
          senderType: 'MERCHANT',
          body: 'Intento de cerrar el ticket',
          closeTicket: true,
        }),
      BadRequestException,
    );

    const afterMerchantMsg = await service.addMessage('ticket-1', {
      senderName: 'Comercio Aliado',
      senderType: 'MERCHANT',
      body: 'Información adicional del comercio',
      closeTicket: false,
    });

    assert.equal(afterMerchantMsg.status, TicketStatus.NEW);
    assert.equal(afterMerchantMsg.firstRespondedAt, null);
    assert.equal(getState().firstRespondedAt, null);
  });

  it('rechaza nuevos mensajes cuando el ticket ya está en estado RESOLVED', async () => {
    const { mockPrisma } = createInMemoryTicketStore(
      buildPrismaTicket({
        status: TicketStatus.RESOLVED,
        resolvedAt: new Date('2026-12-01T10:10:00.000Z'),
      }),
    );
    const service = new TicketsService(mockPrisma);

    await assert.rejects(
      () =>
        service.addMessage('ticket-1', {
          senderName: 'Agente',
          senderType: 'AGENT',
          body: 'Mensaje posterior al cierre',
        }),
      BadRequestException,
    );
  });

  it('devuelve 404 para tickets inexistentes y 503/500 sin filtrar secretos cuando PostgreSQL falla', async () => {
    const notFoundPrisma = {
      ticket: { findUnique: async () => null },
    } as unknown as PrismaService;
    await assert.rejects(
      () => new TicketsService(notFoundPrisma).findOne('inexistente'),
      NotFoundException,
    );

    const dbDownError = new Prisma.PrismaClientInitializationError(
      "Can't reach database server at postgres://rappiops:secret_password@localhost:5432",
      '6.5.0',
    );
    const offlinePrisma = {
      ticket: {
        findMany: async () => {
          throw dbDownError;
        },
      },
    } as unknown as PrismaService;

    await assert.rejects(
      () => new TicketsService(offlinePrisma).findAll({}),
      (err: unknown) => {
        assert.ok(err instanceof ServiceUnavailableException);
        const body = JSON.stringify(err.getResponse());
        assert.ok(!body.includes('secret_password'));
        return true;
      },
    );

    const unexpectedPrisma = {
      ticket: {
        findUnique: async () => {
          throw new Error('pg_hba.conf rejected connection for user rappiops');
        },
      },
    } as unknown as PrismaService;

    await assert.rejects(
      () => new TicketsService(unexpectedPrisma).findOne('ticket-1'),
      InternalServerErrorException,
    );
  });
});

describe('HealthService liveness y readiness', () => {
  it('separa actividad de API, estado de PostgreSQL y workers no implementados', async () => {
    const healthyPrisma = {
      $queryRaw: async () => [{ '?column?': 1 }],
    } as unknown as PrismaService;
    const healthyService = new HealthService(healthyPrisma);

    const live = healthyService.getLiveness();
    assert.equal(live.status, 'ok');
    assert.equal(live.check, 'liveness');

    const ready = await healthyService.getReadiness();
    assert.equal(ready.status, 'ok');
    assert.equal(ready.database, 'online');
    assert.equal(ready.workers, 'not_implemented');

    const brokenPrisma = {
      $queryRaw: async () => {
        throw new Error('Connection refused');
      },
    } as unknown as PrismaService;
    const brokenService = new HealthService(brokenPrisma);

    await assert.rejects(
      () => brokenService.getReadiness(),
      (err: unknown) => {
        assert.ok(err instanceof ServiceUnavailableException);
        const response = err.getResponse() as Record<string, unknown>;
        assert.equal(response.status, 'degraded');
        assert.equal(response.database, 'offline');
        assert.equal(response.workers, 'not_implemented');
        return true;
      },
    );
  });
});
