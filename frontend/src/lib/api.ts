import {
  AutomationConfigData,
  JobLogItem,
  SlaPolicyItem,
  TicketCategory,
  TicketItem,
  TicketPriority,
  TicketStatus,
  WebhookIngestResponse,
} from '@/types/ops';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

const WEBHOOK_SECRET =
  process.env.NEXT_PUBLIC_WEBHOOK_SECRET || 'rappiops_webhook_secret_dev_2026';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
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
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export const opsApi = {
  checkHealth: () =>
    requestJson<{ status: string; database: string }>('/health'),

  getTickets: () => requestJson<TicketItem[]>('/tickets'),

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

  triggerWebhookTicket: (payload: Record<string, unknown>) =>
    requestJson<{
      response: WebhookIngestResponse;
      ticket: TicketItem;
      jobLog: JobLogItem;
    }>('/webhooks/tickets', {
      method: 'POST',
      headers: {
        'x-webhook-secret': WEBHOOK_SECRET,
      },
      body: JSON.stringify(payload),
    }),

  updateTicketStatus: (
    ticketId: string,
    payload: { status?: TicketStatus; priority?: TicketPriority },
  ) =>
    requestJson<TicketItem>(`/tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  addTicketReply: (
    ticketId: string,
    payload: { senderName: string; body: string; closeTicket?: boolean },
  ) =>
    requestJson<TicketItem>(`/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAutomations: () =>
    requestJson<{
      config: AutomationConfigData;
      slaPolicies: SlaPolicyItem[];
    }>('/automations'),

  saveAutomations: (payload: {
    config: AutomationConfigData;
    slaPolicies: SlaPolicyItem[];
  }) =>
    requestJson<{
      config: AutomationConfigData;
      slaPolicies: SlaPolicyItem[];
    }>('/automations', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getLogs: () => requestJson<JobLogItem[]>('/logs'),

  retryJob: (jobId: string) =>
    requestJson<JobLogItem>(`/logs/${jobId}/retry`, {
      method: 'POST',
    }),

  retryAllFailedJobs: () =>
    requestJson<JobLogItem[]>('/logs/retry-failed', {
      method: 'POST',
    }),
};
