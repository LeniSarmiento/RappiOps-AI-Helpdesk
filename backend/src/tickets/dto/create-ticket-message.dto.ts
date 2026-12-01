import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsOptionalNonNullable, trimString } from './validation-helpers';

export const CLIENT_SENDER_TYPES = ['AGENT', 'MERCHANT'] as const;
export type ClientSenderType = (typeof CLIENT_SENDER_TYPES)[number];

export class CreateTicketMessageDto {
  @Transform(trimString)
  @IsString({ message: 'senderName debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'senderName es obligatorio' })
  @MinLength(2, { message: 'senderName debe tener al menos 2 caracteres' })
  @MaxLength(120, { message: 'senderName no puede superar 120 caracteres' })
  senderName: string;

  @IsOptionalNonNullable()
  @IsIn(CLIENT_SENDER_TYPES, {
    message: `senderType no puede ser null y debe ser uno de: ${CLIENT_SENDER_TYPES.join(', ')}`,
  })
  senderType?: ClientSenderType;

  @Transform(trimString)
  @IsString({ message: 'body debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'body es obligatorio' })
  @MinLength(1, { message: 'body no puede estar vacío' })
  @MaxLength(4000, { message: 'body no puede superar 4000 caracteres' })
  body: string;

  @IsOptionalNonNullable()
  @IsBoolean({ message: 'closeTicket debe ser un valor booleano (true o false), no null' })
  closeTicket?: boolean;
}
