import { Transform } from 'class-transformer';
import { IsEnum, IsString, MaxLength } from 'class-validator';
import { TicketCategory, TicketPriority, TicketStatus } from '@prisma/client';
import { IsOptionalNonNullable, trimEmptyToUndefined } from './validation-helpers';

export class ListTicketsQueryDto {
  @IsOptionalNonNullable()
  @IsEnum(TicketStatus, {
    message: `status debe ser uno de: ${Object.values(TicketStatus).join(', ')}`,
  })
  status?: TicketStatus;

  @IsOptionalNonNullable()
  @IsEnum(TicketPriority, {
    message: `priority debe ser uno de: ${Object.values(TicketPriority).join(', ')}`,
  })
  priority?: TicketPriority;

  @IsOptionalNonNullable()
  @IsEnum(TicketCategory, {
    message: `category debe ser uno de: ${Object.values(TicketCategory).join(', ')}`,
  })
  category?: TicketCategory;

  @IsOptionalNonNullable()
  @Transform(trimEmptyToUndefined)
  @IsString({ message: 'search debe ser una cadena de texto' })
  @MaxLength(120, { message: 'search no puede superar 120 caracteres' })
  search?: string;
}
