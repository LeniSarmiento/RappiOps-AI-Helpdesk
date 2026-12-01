import { ValidateIf, ValidationOptions } from 'class-validator';

/**
 * A diferencia de @IsOptional() (que ignora tanto undefined como null),
 * este decorador solo omite las validaciones cuando la propiedad no fue enviada (undefined).
 * Si el cliente envía explícitamente null, las validaciones siguientes se ejecutan y rechazan el valor con 400.
 */
export function IsOptionalNonNullable(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return ValidateIf(
    (_object: unknown, value: unknown) => value !== undefined,
    validationOptions,
  );
}

export function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/**
 * Convierte cadenas vacías o de solo espacios en undefined para campos de texto opcionales,
 * preservando null u otros tipos para que los validadores los rechacen si no son válidos.
 */
export function trimEmptyToUndefined({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}
