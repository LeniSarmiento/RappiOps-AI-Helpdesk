import { TicketStatus } from '@prisma/client';

/**
 * Transiciones de estado permitidas para un ticket.
 * - RESOLVED es un estado terminal: no admite volver a estados previos ni agregar mensajes posteriores.
 * - ASSIGNED y ESCALATED no pueden regresar a NEW.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<
  TicketStatus,
  readonly TicketStatus[]
> = {
  [TicketStatus.NEW]: [
    TicketStatus.ASSIGNED,
    TicketStatus.ESCALATED,
    TicketStatus.RESOLVED,
  ],
  [TicketStatus.ASSIGNED]: [TicketStatus.ESCALATED, TicketStatus.RESOLVED],
  [TicketStatus.ESCALATED]: [TicketStatus.ASSIGNED, TicketStatus.RESOLVED],
  [TicketStatus.RESOLVED]: [],
};

export function isStatusTransitionAllowed(
  from: TicketStatus,
  to: TicketStatus,
): boolean {
  if (from === to) {
    return true;
  }
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}
