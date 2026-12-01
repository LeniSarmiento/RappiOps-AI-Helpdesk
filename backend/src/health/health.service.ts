import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface LivenessResponse {
  service: string;
  status: 'ok';
  check: 'liveness';
  api: 'online';
  timestamp: string;
}

export interface ReadinessResponse {
  service: string;
  status: 'ok' | 'degraded';
  check: 'readiness';
  api: 'online';
  database: 'online' | 'offline';
  workers: 'not_implemented';
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  getLiveness(): LivenessResponse {
    return {
      service: 'RappiOps AI Helpdesk API',
      status: 'ok',
      check: 'liveness',
      api: 'online',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness(): Promise<ReadinessResponse> {
    const timestamp = new Date().toISOString();

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        service: 'RappiOps AI Helpdesk API',
        status: 'ok',
        check: 'readiness',
        api: 'online',
        database: 'online',
        workers: 'not_implemented',
        timestamp,
      };
    } catch {
      const degradedBody: ReadinessResponse = {
        service: 'RappiOps AI Helpdesk API',
        status: 'degraded',
        check: 'readiness',
        api: 'online',
        database: 'offline',
        workers: 'not_implemented',
        timestamp,
      };
      throw new ServiceUnavailableException(degradedBody);
    }
  }
}
