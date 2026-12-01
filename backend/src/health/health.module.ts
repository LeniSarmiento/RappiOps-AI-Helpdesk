import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

/**
 * Anatomía estándar de un Módulo en NestJS:
 * - controllers: reciben las peticiones HTTP (rutas GET, POST, PATCH...)
 * - providers: contienen la lógica de negocio (servicios)
 */
@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
