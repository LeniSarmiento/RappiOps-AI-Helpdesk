import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * SERVICIO DE BASE DE DATOS (PrismaService)
 * @Injectable() le dice a NestJS: "Esta clase puede inyectarse en cualquier otro servicio".
 * Extiende PrismaClient para darnos acceso tipado a todas las tablas (ej: this.prisma.ticket.findMany()).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
      this.logger.log('Conectado exitosamente a PostgreSQL');
    } catch (error) {
      // No detenemos el servidor en desarrollo si Docker aún no está encendido
      this.logger.warn(
        'PostgreSQL aún no está disponible. Asegúrate de levantar Docker (`docker compose up -d`).',
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
