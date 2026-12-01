import {
  Prisma,
  TicketCategory,
  TicketPriority,
  TicketSource,
  TicketStatus,
  UserRole,
} from '@prisma/client';

export type TicketWithRelations = Prisma.TicketGetPayload<{
  include: {
    assignedTo: true;
    messages: true;
    timelineEvents: true;
  };
}>;

export type TicketSlaStatus =
  | 'UNCONFIGURED'
  | 'RUNNING'
  | 'RESPONDED'
  | 'OVERDUE'
  | 'RESOLVED';

export interface TicketMessageResponse {
  id: string;
  senderName: string;
  senderRoleLabel: string;
  senderType: 'MERCHANT' | 'AGENT' | 'SYSTEM';
  authenticated: boolean;
  body: string;
  createdAt: string;
}

export interface TicketTimelineEventResponse {
  id: string;
  eventType: string;
  title: string;
  subtitle: string;
  colorTone: 'tertiary' | 'primary' | 'error' | 'secondary';
  createdAt: string;
}

export interface TicketResponse {
  id: string;
  code: string;
  externalEventId: string | null;
  title: string;
  description: string;
  merchantName: string;
  merchantEmail: string | null;
  source: TicketSource;
  status: TicketStatus;
  priority: TicketPriority;
  category: TicketCategory;
  aiClassified: boolean;
  aiConfidence: number | null;
  aiSuggestedReply: string | null;
  slaStatus: TicketSlaStatus;
  slaSecondsLeft: number | null;
  slaBreached: boolean;
  slaDeadline: string | null;
  firstRespondedAt: string | null;
  resolvedAt: string | null;
  assignedAgentName: string | null;
  assignedAgentInitials: string | null;
  assignedAgentTier: string | null;
  accountManager: string | null;
  createdAtLabel: string;
  createdAt: string;
  updatedAt: string;
  messages: TicketMessageResponse[];
  timelineEvents: TicketTimelineEventResponse[];
}

function extractInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '--';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case UserRole.ADMIN:
      return 'Admin';
    case UserRole.SUPERVISOR:
      return 'Supervisor';
    case UserRole.AGENT:
      return 'Agent';
  }
}

function formatRelativeCreatedAt(createdAt: Date, now: Date): string {
  const diffSeconds = Math.max(
    0,
    Math.floor((now.getTime() - createdAt.getTime()) / 1000),
  );

  if (diffSeconds < 60) {
    return 'Just now';
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function normalizeSenderType(
  senderType: string,
): 'MERCHANT' | 'AGENT' | 'SYSTEM' {
  if (
    senderType === 'MERCHANT' ||
    senderType === 'AGENT' ||
    senderType === 'SYSTEM'
  ) {
    return senderType;
  }
  return 'SYSTEM';
}

function formatSenderRoleLabel(
  senderType: 'MERCHANT' | 'AGENT' | 'SYSTEM',
  authenticated: boolean,
): string {
  if (senderType === 'SYSTEM') {
    return 'Sistema';
  }
  if (authenticated) {
    return senderType === 'AGENT' ? 'Agente verificado' : 'Comercio verificado';
  }
  return senderType === 'AGENT'
    ? 'Rol declarado: Agente (sin autenticar)'
    : 'Rol declarado: Comercio (sin autenticar)';
}

function resolveEventTone(
  eventType: string,
  metadata: Prisma.JsonValue | null,
): 'tertiary' | 'primary' | 'error' | 'secondary' {
  if (eventType === 'SLA_ESCALATED') {
    return 'error';
  }
  if (eventType === 'STATUS_CHANGED') {
    if (
      metadata &&
      typeof metadata === 'object' &&
      !Array.isArray(metadata) &&
      (metadata as Record<string, unknown>).to === TicketStatus.ESCALATED
    ) {
      return 'error';
    }
    return 'tertiary';
  }
  if (eventType === 'AGENT_REPLIED' || eventType === 'AI_CLASSIFIED') {
    return 'primary';
  }
  if (eventType === 'INGESTED') {
    return 'tertiary';
  }
  return 'secondary';
}

function formatEventSubtitle(
  eventType: string,
  createdAt: Date,
  metadata: Prisma.JsonValue | null,
): string {
  const timeUtc = `${createdAt.toISOString().slice(11, 19)} UTC`;
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const meta = metadata as Record<string, unknown>;
    if (typeof meta.source === 'string') {
      return `${timeUtc} • ${meta.source}`;
    }
    if (typeof meta.declaredSenderName === 'string') {
      const authSuffix =
        meta.authenticated === true ? 'verificado' : 'no autenticado';
      return `${timeUtc} • ${meta.declaredSenderName} (${authSuffix})`;
    }
  }
  return `${timeUtc} • ${eventType}`;
}

function computeSlaState(
  ticket: TicketWithRelations,
  now: Date,
): { slaStatus: TicketSlaStatus; slaSecondsLeft: number | null } {
  if (ticket.status === TicketStatus.RESOLVED) {
    return { slaStatus: 'RESOLVED', slaSecondsLeft: null };
  }

  if (ticket.firstRespondedAt !== null) {
    return { slaStatus: 'RESPONDED', slaSecondsLeft: null };
  }

  if (!ticket.slaDeadline) {
    if (ticket.slaBreached) {
      return { slaStatus: 'OVERDUE', slaSecondsLeft: 0 };
    }
    return { slaStatus: 'UNCONFIGURED', slaSecondsLeft: null };
  }

  const remainingSeconds = Math.floor(
    (ticket.slaDeadline.getTime() - now.getTime()) / 1000,
  );

  if (ticket.slaBreached || remainingSeconds <= 0) {
    return { slaStatus: 'OVERDUE', slaSecondsLeft: 0 };
  }

  return { slaStatus: 'RUNNING', slaSecondsLeft: remainingSeconds };
}

export function mapTicketToResponse(
  ticket: TicketWithRelations,
  now: Date = new Date(),
): TicketResponse {
  const { slaStatus, slaSecondsLeft } = computeSlaState(ticket, now);

  const sortedMessages = [...ticket.messages].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );

  const sortedEvents = [...ticket.timelineEvents].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );

  return {
    id: ticket.id,
    code: ticket.code,
    externalEventId: ticket.externalEventId,
    title: ticket.title,
    description: ticket.description,
    merchantName: ticket.merchantName,
    merchantEmail: ticket.merchantEmail,
    source: ticket.source,
    status: ticket.status,
    priority: ticket.priority,
    category: ticket.category,
    aiClassified: ticket.aiClassified,
    aiConfidence: ticket.aiClassified ? ticket.aiConfidence : null,
    aiSuggestedReply: ticket.aiSuggestedReply,
    slaStatus,
    slaSecondsLeft,
    slaBreached: ticket.slaBreached,
    slaDeadline: ticket.slaDeadline ? ticket.slaDeadline.toISOString() : null,
    firstRespondedAt: ticket.firstRespondedAt
      ? ticket.firstRespondedAt.toISOString()
      : null,
    resolvedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
    assignedAgentName: ticket.assignedTo ? ticket.assignedTo.name : null,
    assignedAgentInitials: ticket.assignedTo
      ? extractInitials(ticket.assignedTo.name)
      : null,
    assignedAgentTier: ticket.assignedTo
      ? formatRoleLabel(ticket.assignedTo.role)
      : null,
    accountManager: null,
    createdAtLabel: formatRelativeCreatedAt(ticket.createdAt, now),
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    messages: sortedMessages.map((msg) => {
      const senderType = normalizeSenderType(msg.senderType);
      const authenticated = msg.authorId !== null;
      return {
        id: msg.id,
        senderName: msg.senderName,
        senderRoleLabel: formatSenderRoleLabel(senderType, authenticated),
        senderType,
        authenticated,
        body: msg.body,
        createdAt: msg.createdAt.toISOString(),
      };
    }),
    timelineEvents: sortedEvents.map((ev) => ({
      id: ev.id,
      eventType: ev.eventType,
      title: ev.description,
      subtitle: formatEventSubtitle(ev.eventType, ev.createdAt, ev.metadata),
      colorTone: resolveEventTone(ev.eventType, ev.metadata),
      createdAt: ev.createdAt.toISOString(),
    })),
  };
}
