import { Controller, Get } from '@nestjs/common';
import {
  HealthService,
  LivenessResponse,
  ReadinessResponse,
} from './health.service';

/**
 * Endpoints de estado del backend:
 * - GET /api/health/live: comprobación de actividad del proceso HTTP (liveness).
 * - GET /api/health y GET /api/health/ready: disponibilidad operativa real (readiness),
 *   verificando conectividad con PostgreSQL (devuelve 503 si la base de datos falla)
 *   e informando explícitamente que los workers aún no están implementados.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  checkReadiness(): Promise<ReadinessResponse> {
    return this.healthService.getReadiness();
  }

  @Get('live')
  checkLiveness(): LivenessResponse {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  checkReady(): Promise<ReadinessResponse> {
    return this.healthService.getReadiness();
  }
}
