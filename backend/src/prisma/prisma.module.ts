import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/**
 * @Global() hace que PrismaService esté disponible en TODOS los demás módulos
 * (Tickets, Webhooks, Logs, etc.) sin tener que importarlo una y otra vez.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
