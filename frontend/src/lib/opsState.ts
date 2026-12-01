import {
  SystemConnectionState,
  SystemHealthResponse,
  TicketItem,
} from '../types/ops';

export function applyRemoteTicketsIfFresh(params: {
  currentTickets: TicketItem[];
  incomingTickets: TicketItem[];
  requestEpoch: number;
  currentEpoch: number;
}): { applied: boolean; tickets: TicketItem[] } {
  if (params.requestEpoch !== params.currentEpoch) {
    return { applied: false, tickets: params.currentTickets };
  }

  // Incluso si incomingTickets es [], reemplaza los datos anteriores sin mezclar datos demo.
  return { applied: true, tickets: params.incomingTickets };
}

export function connectionStateFromHealthResponse(
  health: SystemHealthResponse,
  checkedAtIso: string = new Date().toISOString(),
): SystemConnectionState {
  const dbStatus = health.database ?? 'unknown';
  const workersStatus = health.workers ?? 'not_implemented';
  const isHealthy = health.status === 'ok' && dbStatus === 'online';

  return {
    checked: true,
    api: 'online',
    database: dbStatus,
    workers: workersStatus,
    lastCheckedAt: checkedAtIso,
    errorMessage: isHealthy
      ? null
      : 'La API está activa, pero PostgreSQL no está disponible.',
  };
}

export function connectionStateFromNetworkError(
  message: string,
  checkedAtIso: string = new Date().toISOString(),
): SystemConnectionState {
  return {
    checked: true,
    api: 'offline',
    database: 'unknown',
    workers: 'not_implemented',
    lastCheckedAt: checkedAtIso,
    errorMessage: message,
  };
}
