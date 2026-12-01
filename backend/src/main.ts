import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

/**
 * PUNTO DE ENTRADA (main.ts)
 * En NestJS, todo empieza aquí. NestFactory crea la aplicación a partir
 * del módulo raíz (AppModule) y configura middlewares globales.
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 1. Prefijo global: todas nuestras rutas empezarán con /api (ej: /api/health, /api/tickets)
  app.setGlobalPrefix('api');

  // 2. CORS: permite que nuestro Frontend en Next.js (puerto 3000) hable con este Backend (puerto 4000)
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  });

  // 3. ValidationPipe: valida automáticamente los datos que envía el cliente (DTOs)
  // - whitelist: elimina campos extra que el cliente envíe por error o malicia
  // - transform: convierte tipos automáticamente (ej. "123" a número si el DTO lo pide)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`🚀 RappiOps Backend corriendo en: http://localhost:${port}/api/health`);
}

bootstrap();
