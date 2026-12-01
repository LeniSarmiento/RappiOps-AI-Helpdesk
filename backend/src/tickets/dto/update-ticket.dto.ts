import { IsEnum } from 'class-validator';
import { TicketCategory, TicketPriority, TicketStatus } from '@prisma/client';
import { IsOptionalNonNullable } from './validation-helpers';

export class UpdateTicketDto {
  @IsOptionalNonNullable()
  @IsEnum(TicketStatus, {
    message: `status no puede ser null y debe ser uno de: ${Object.values(TicketStatus).join(', ')}`,
  })
  status?: TicketStatus;

  @IsOptionalNonNullable()
  @IsEnum(TicketPriority, {
    message: `priority no puede ser null y debe ser uno de: ${Object.values(TicketPriority).join(', ')}`,
  })
  priority?: TicketPriority;

  @IsOptionalNonNullable()
  @IsEnum(TicketCategory, {
    message: `category no puede ser null y debe ser uno de: ${Object.values(TicketCategory).join(', ')}`,
  })
  category?: TicketCategory;
}
