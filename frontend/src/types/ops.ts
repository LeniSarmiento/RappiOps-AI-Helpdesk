export type AppMode = 'real' | 'demo';
export type UserRole = 'ADMIN' | 'SUPERVISOR' | 'AGENT';
export type TicketStatus = 'NEW' | 'ASSIGNED' | 'ESCALATED' | 'RESOLVED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TicketCategory =
  | 'PAYMENTS'
  | 'LOGISTICS'
  | 'APP_BUG'
  | 'FRAUD'
  | 'GENERAL';
export type TicketSource = 'WEB_FORM' | 'WEBHOOK';
export type JobStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'RETRYING';

export type TicketSlaStatus =
  | 'UNCONFIGURED'
  | 'RUNNING'
  | 'RESPONDED'
  | 'OVERDUE'
  | 'RESOLVED';

export interface SystemHealthResponse {
  service: string;
  status: 'ok' | 'degraded';
  check: 'readiness' | 'liveness';
  api: 'online';
  database?: 'online' | 'offline';
  workers?: 'not_implemented' | 'online' | 'offline';
  timestamp: string;
}

export interface SystemConnectionState {
  checked: boolean;
  api: 'online' | 'offline';
  database: 'online' | 'offline' | 'unknown';
  workers: 'not_implemented' | 'online' | 'offline';
  lastCheckedAt: string | null;
  errorMessage: string | null;
}

export interface TicketMessageItem {
  id: string;
  senderName: string;
  senderRoleLabel?: string;
  senderType: 'MERCHANT' | 'AGENT' | 'SYSTEM';
  authenticated?: boolean;
  body: string;
  payloadSnapshot?: Record<string, unknown>;
  createdAt: string;
}

export interface TicketTimelineEvent {
  id: string;
  eventType: string;
  title: string;
  subtitle: string;
  colorTone: 'tertiary' | 'primary' | 'error' | 'secondary';
  createdAt: string;
}

export interface TicketItem {
  id: string;
  code: string;
  externalEventId?: string | null;
  title: string;
  description: string;
  merchantName: string;
  merchantEmail?: string | null;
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
  webhookEndpoint?: string | null;
  createdAtLabel: string;
  createdAt: string;
  updatedAt?: string;
  messages: TicketMessageItem[];
  timelineEvents: TicketTimelineEvent[];
}

export interface AutomationConfigData {
  aiClassificationEnabled: boolean;
  aiConfidenceThreshold: number;
  leastLoadedRouting: boolean;
  autoEscalateSla: boolean;
  outboundWebhookUrl: string;
  events: {
    ticketCreated: boolean;
    ticketSlaWarning: boolean;
    ticketSlaBreached: boolean;
    ticketEscalated: boolean;
    ticketResolved: boolean;
  };
}

export interface SlaPolicyItem {
  priority: TicketPriority;
  label: string;
  firstResponseLabel: string;
  responseTimeMins: number;
  resolutionLabel: string;
  gracePeriodLabel: string;
  escalateToRoleLabel: string;
  active: boolean;
}

export interface JobLogItem {
  id: string;
  jobCode: string;
  jobType: 'process-ticket' | 'sla-check' | 'notify-slack' | 'ai-triage';
  ticketCode: string | null;
  status: JobStatus;
  durationMs: number;
  attempts: number;
  maxAttempts: number;
  triggeredBy: string;
  workerHost: string;
  errorCode?: string;
  errorMessage?: string;
  payload: Record<string, unknown>;
  createdAtLabel: string;
  createdAt: string;
}

export interface WebhookIngestResponse {
  status: 'accepted';
  httpCode: 202;
  latencyMs: number;
  ingestedAtUtc: string;
  jobCode: string;
  ticketCode: string;
  queueTarget: string;
  aiCategoryLabel: string;
  aiConfidencePct: number;
  assignedRoute: string;
  slaMinutes: number;
  rawBody: Record<string, unknown>;
}
