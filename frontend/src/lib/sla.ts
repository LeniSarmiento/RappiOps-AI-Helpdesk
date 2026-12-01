import { TicketItem, TicketSlaStatus } from '../types/ops';

export interface TicketSlaView {
  status: TicketSlaStatus;
  secondsLeft: number | null;
  label: string;
  badgeTone:
    | 'neutral'
    | 'running'
    | 'responded'
    | 'urgent'
    | 'overdue'
    | 'resolved';
  isUrgent: boolean;
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} left`;
}

/**
 * Calcula la vista visual del SLA a partir de la fecha límite absoluta (slaDeadline)
 * y de las marcas persistidas por el servidor, sin restar segundos acumulativamente
 * ni mutar slaBreached o status en el cliente.
 */
export function computeTicketSlaView(
  ticket: Pick<
    TicketItem,
    'status' | 'slaDeadline' | 'firstRespondedAt' | 'slaBreached'
  >,
  nowMs: number = Date.now(),
): TicketSlaView {
  if (ticket.status === 'RESOLVED') {
    return {
      status: 'RESOLVED',
      secondsLeft: null,
      label: 'Resuelto',
      badgeTone: 'resolved',
      isUrgent: false,
    };
  }

  if (ticket.firstRespondedAt) {
    return {
      status: 'RESPONDED',
      secondsLeft: null,
      label: ticket.slaBreached ? 'Atendido (fuera de SLA)' : 'Atendido',
      badgeTone: ticket.slaBreached ? 'overdue' : 'responded',
      isUrgent: false,
    };
  }

  if (!ticket.slaDeadline) {
    if (ticket.slaBreached) {
      return {
        status: 'OVERDUE',
        secondsLeft: 0,
        label: 'SLA vencido',
        badgeTone: 'overdue',
        isUrgent: true,
      };
    }

    return {
      status: 'UNCONFIGURED',
      secondsLeft: null,
      label: 'Sin SLA',
      badgeTone: 'neutral',
      isUrgent: false,
    };
  }

  const deadlineMs = Date.parse(ticket.slaDeadline);
  if (Number.isNaN(deadlineMs)) {
    return {
      status: 'UNCONFIGURED',
      secondsLeft: null,
      label: 'Sin SLA',
      badgeTone: 'neutral',
      isUrgent: false,
    };
  }

  const diffSeconds = Math.floor((deadlineMs - nowMs) / 1000);

  if (ticket.slaBreached || diffSeconds <= 0) {
    return {
      status: 'OVERDUE',
      secondsLeft: 0,
      label: ticket.slaBreached ? 'SLA vencido' : 'Plazo vencido',
      badgeTone: 'overdue',
      isUrgent: true,
    };
  }

  const isUrgent = diffSeconds <= 1200;
  return {
    status: 'RUNNING',
    secondsLeft: diffSeconds,
    label: formatDurationSeconds(diffSeconds),
    badgeTone: isUrgent ? 'urgent' : 'running',
    isUrgent,
  };
}
