import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { TicketsModule } from './tickets/tickets.module';

/**
 * MÓDULO RAÍZ (AppModule)
 * Piensa en NestJS como piezas de LEGO llamadas "Módulos" (@Module).
 * En vez de meter todo en un solo archivo gigante, cada funcionalidad
 * (Tickets, Webhooks, Automatizaciones, Usuarios) tendrá su propio Módulo
 * y se conectará aquí en el arreglo `imports`.
 */
@Module({
  imports: [
    // Carga automáticamente las variables del archivo .env en todo el proyecto
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // Conexión global a PostgreSQL mediante Prisma ORM
    PrismaModule,
    // Módulo de prueba y monitoreo de estado del servidor
    HealthModule,
    // Módulo de gestión de tickets y mensajes
    TicketsModule,
  ],
})
export class AppModule {}
