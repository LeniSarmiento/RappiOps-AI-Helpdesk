import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TicketCategory, TicketPriority } from '@prisma/client';
import {
  IsOptionalNonNullable,
  trimEmptyToUndefined,
  trimString,
} from './validation-helpers';

export class CreateTicketDto {
  @Transform(trimString)
  @IsString({ message: 'merchantName debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'merchantName es obligatorio' })
  @MinLength(2, { message: 'merchantName debe tener al menos 2 caracteres' })
  @MaxLength(120, { message: 'merchantName no puede superar 120 caracteres' })
  merchantName: string;

  @IsOptionalNonNullable()
  @Transform(trimEmptyToUndefined)
  @IsString({ message: 'merchantEmail debe ser una cadena de texto válida y no null' })
  @IsEmail({}, { message: 'merchantEmail debe ser un correo electrónico válido' })
  @MaxLength(160, { message: 'merchantEmail no puede superar 160 caracteres' })
  merchantEmail?: string;

  @Transform(trimString)
  @IsString({ message: 'title debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'title es obligatorio' })
  @MinLength(3, { message: 'title debe tener al menos 3 caracteres' })
  @MaxLength(180, { message: 'title no puede superar 180 caracteres' })
  title: string;

  @Transform(trimString)
  @IsString({ message: 'description debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'description es obligatorio' })
  @MinLength(5, { message: 'description debe tener al menos 5 caracteres' })
  @MaxLength(4000, { message: 'description no puede superar 4000 caracteres' })
  description: string;

  @IsOptionalNonNullable()
  @IsEnum(TicketCategory, {
    message: `category no puede ser null y debe ser uno de: ${Object.values(TicketCategory).join(', ')}`,
  })
  category?: TicketCategory;

  @IsOptionalNonNullable()
  @IsEnum(TicketPriority, {
    message: `priority no puede ser null y debe ser uno de: ${Object.values(TicketPriority).join(', ')}`,
  })
  priority?: TicketPriority;
}
