import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';

/**
 * CONTROLADOR (HealthController)
 * Un Controlador SOLO recibe la petición HTTP y devuelve la respuesta.
 * Nunca ponemos consultas SQL ni reglas pesadas aquí: para eso delega al Servicio.
 *
 * @Controller('health') + prefijo global 'api' => Ruta final: GET /api/health
 */
@Controller('health')
export class HealthController {
  // Inyección de Dependencias: NestJS crea HealthService automáticamente y nos lo pasa aquí
  constructor(private readonly healthService: HealthService) {}

  @Get()
  checkStatus() {
    return this.healthService.getSystemHealth();
  }
}
