export type UserRole = 'ADMIN' | 'SUPERVISOR' | 'AGENT';
export type TicketStatus = 'NEW' | 'ASSIGNED' | 'ESCALATED' | 'RESOLVED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TicketCategory = 'PAYMENTS' | 'LOGISTICS' | 'APP_BUG' | 'FRAUD' | 'GENERAL';
export type TicketSource = 'WEB_FORM' | 'WEBHOOK';
export type JobStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'RETRYING';

export interface TicketMessageItem {
  id: string;
  senderName: string;
  senderRoleLabel?: string;
  senderType: 'MERCHANT' | 'AGENT' | 'SYSTEM';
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
  code: string; // Ej: "TK-2041"
  externalEventId?: string | null;
  title: string;
  description: string;
  merchantName: string;
  merchantEmail?: string;
  source: TicketSource;
  status: TicketStatus;
  priority: TicketPriority;
  category: TicketCategory;
  aiClassified: boolean;
  aiConfidence: number; // 0 a 1 (ej: 0.98)
  aiSuggestedReply: string;
  slaSecondsLeft: number;
  slaBreached: boolean;
  assignedAgentName: string;
  assignedAgentInitials: string;
  assignedAgentTier: string;
  accountManager: string;
  webhookEndpoint?: string;
  createdAtLabel: string;
  createdAt: string;
  messages: TicketMessageItem[];
  timelineEvents: TicketTimelineEvent[];
}

export interface AutomationConfigData {
  aiClassificationEnabled: boolean;
  aiConfidenceThreshold: number;
  leastLoadedRouting: boolean;
  autoEscalateSla: boolean;
  outboundWebhookUrl: string;
  webhookSecret: string;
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
  jobCode: string; // Ej: "JOB-88412"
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
