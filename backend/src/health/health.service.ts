import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * SERVICIO (HealthService)
 * Aquí vive la lógica real. Consulta si PostgreSQL responde y devuelve el estado.
 * Observa cómo en tu pantalla de Stitch tienes el indicador "Workers: Online":
 * este endpoint alimentará ese estado en el Header.
 */
@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async getSystemHealth() {
    let databaseStatus: 'online' | 'offline' = 'offline';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      databaseStatus = 'online';
    } catch {
      databaseStatus = 'offline';
    }

    return {
      service: 'RappiOps AI Helpdesk API',
      status: 'ok',
      database: databaseStatus,
      timestamp: new Date().toISOString(),
    };
  }
}
