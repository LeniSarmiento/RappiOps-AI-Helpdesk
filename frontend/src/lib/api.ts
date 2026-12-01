import {
  SystemHealthResponse,
  TicketCategory,
  TicketItem,
  TicketPriority,
  TicketStatus,
} from '../types/ops';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

const REQUEST_TIMEOUT_MS = 6000;

export class ApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      message?: string | string[];
      error?: string;
    };
    if (Array.isArray(body.message) && body.message.length > 0) {
      return body.message.join('. ');
    }
    if (typeof body.message === 'string' && body.message.trim().length > 0) {
      return body.message;
    }
  } catch {
    // Cuerpo no JSON; usar mensaje por código HTTP
  }

  if (res.status === 404) {
    return 'El recurso solicitado no existe (HTTP 404).';
  }
  if (res.status === 503) {
    return 'Servicio de base de datos no disponible temporalmente (HTTP 503).';
  }
  return `Error del servidor (HTTP ${res.status}).`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const externalSignal = init?.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      const msg = await extractErrorMessage(res);
      throw new ApiError(msg, res.status);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (timedOut) {
      throw new ApiError(
        'Tiempo de espera agotado al contactar el backend API.',
        null,
      );
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'No fue posible conectar con el backend API. Verifica que NestJS esté ejecutándose.',
      null,
    );
  } finally {
    clearTimeout(timeout);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export const opsApi = {
  checkHealth: async (
    signal?: AbortSignal,
  ): Promise<{ httpStatus: number; data: SystemHealthResponse }> => {
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        controller.abort();
      } else {
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(`${API_BASE_URL}/health`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (res.status === 200 || res.status === 503) {
        const data = (await res.json()) as SystemHealthResponse;
        return { httpStatus: res.status, data };
      }

      throw new ApiError(
        `Respuesta inesperada de /health (HTTP ${res.status})`,
        res.status,
      );
    } catch (err) {
      if (err instanceof ApiError) {
        throw err;
      }
      throw new ApiError('No se pudo conectar con /api/health', null);
    } finally {
      clearTimeout(timeout);
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }
  },

  getTickets: (signal?: AbortSignal) =>
    requestJson<TicketItem[]>('/tickets', { signal }),

  getTicketById: (ticketId: string) =>
    requestJson<TicketItem>(`/tickets/${encodeURIComponent(ticketId)}`),

  createWebTicket: (payload: {
    merchantName: string;
    merchantEmail?: string;
    title: string;
    description: string;
    category?: TicketCategory;
    priority?: TicketPriority;
  }) =>
    requestJson<TicketItem>('/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTicketStatus: (
    ticketId: string,
    payload: {
      status?: TicketStatus;
      priority?: TicketPriority;
      category?: TicketCategory;
    },
  ) =>
    requestJson<TicketItem>(`/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  addTicketReply: (
    ticketId: string,
    payload: {
      senderName: string;
      senderType?: 'AGENT' | 'MERCHANT';
      body: string;
      closeTicket?: boolean;
    },
  ) =>
    requestJson<TicketItem>(
      `/tickets/${encodeURIComponent(ticketId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
};
