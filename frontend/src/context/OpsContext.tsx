'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AutomationConfigData,
  JobLogItem,
  SlaPolicyItem,
  TicketCategory,
  TicketItem,
  TicketPriority,
  TicketStatus,
  UserRole,
  WebhookIngestResponse,
} from '@/types/ops';
import {
  INITIAL_AUTOMATION_CONFIG,
  INITIAL_JOB_LOGS,
  INITIAL_SLA_POLICIES,
  INITIAL_TICKETS,
} from '@/lib/mockData';
import { opsApi } from '@/lib/api';

interface OpsContextValue {
  tickets: TicketItem[];
  automationConfig: AutomationConfigData;
  slaPolicies: SlaPolicyItem[];
  jobLogs: JobLogItem[];
  backendConnected: boolean;
  globalSearch: string;
  setGlobalSearch: (val: string) => void;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  createWebTicket: (input: {
    merchantName: string;
    merchantEmail?: string;
    title: string;
    description: string;
  }) => Promise<TicketItem>;
  triggerWebhookEvent: (
    rawPayload: Record<string, unknown>,
  ) => Promise<WebhookIngestResponse>;
  replyToTicket: (
    ticketId: string,
    body: string,
    closeTicket?: boolean,
  ) => Promise<void>;
  changeTicketStatus: (ticketId: string, status: TicketStatus) => Promise<void>;
  saveAutomationSettings: (
    nextConfig: AutomationConfigData,
    nextPolicies: SlaPolicyItem[],
  ) => Promise<void>;
  retryJob: (jobId: string) => Promise<void>;
  retryAllFailedJobs: () => Promise<void>;
}

const OpsContext = createContext<OpsContextValue | null>(null);

function inferAiClassification(text: string): {
  category: TicketCategory;
  priority: TicketPriority;
  confidence: number;
  agentName: string;
  agentInitials: string;
  routeLabel: string;
  slaMins: number;
  draft: string;
} {
  const lower = text.toLowerCase();
  if (
    lower.includes('payment') ||
    lower.includes('spei') ||
    lower.includes('payout') ||
    lower.includes('pago') ||
    lower.includes('liquidaci')
  ) {
    return {
      category: 'PAYMENTS',
      priority: 'CRITICAL',
      confidence: 0.991,
      agentName: 'Valeria Rojas',
      agentInitials: 'VR',
      routeLabel: 'Tier 2 - Payments On-Call',
      slaMins: 30,
      draft:
        'Hola equipo aliado, verificamos la transacción en el puente bancario SPEI. Ya re-encolamos la instrucción de dispersión prioritaria y verán reflejado el abono en los próximos 15 minutos.',
    };
  }
  if (
    lower.includes('courier') ||
    lower.includes('repartidor') ||
    lower.includes('kitchen') ||
    lower.includes('dispatch') ||
    lower.includes('order') ||
    lower.includes('pedido')
  ) {
    return {
      category: 'LOGISTICS',
      priority: 'HIGH',
      confidence: 0.962,
      agentName: 'Diego Silva',
      agentInitials: 'DS',
      routeLabel: 'Tier 2 - Logistics Dispatch',
      slaMins: 120,
      draft:
        'Hola equipo operativo, detectamos la incidencia logística en la orden reportada. Reasignamos un repartidor prioritario cercano y estabilizamos el despacho en su zona.',
    };
  }
  if (
    lower.includes('crash') ||
    lower.includes('pos') ||
    lower.includes('timeout') ||
    lower.includes('504') ||
    lower.includes('bug')
  ) {
    return {
      category: 'APP_BUG',
      priority: 'HIGH',
      confidence: 0.948,
      agentName: 'Mateo Gómez',
      agentInitials: 'MG',
      routeLabel: 'Tier 2 - Integrations & POS',
      slaMins: 120,
      draft:
        'Hola equipo técnico, identificamos el timeout de sincronización en el conector POS. Hemos limpiado la cola bloqueada y ejecutado una resincronización incremental exitosa.',
    };
  }
  return {
    category: 'GENERAL',
    priority: 'MEDIUM',
    confidence: 0.91,
    agentName: 'Ana Lucía',
    agentInitials: 'AL',
    routeLabel: 'Tier 1 - Merchant Support',
    slaMins: 360,
    draft:
      'Hola aliado, hemos recibido tu reporte en RappiOps Helpdesk. Nuestro especialista asignado ya está revisando tu caso y te confirmará la solución dentro de nuestro SLA.',
  };
}

export function OpsProvider({ children }: { children: React.ReactNode }) {
  const [tickets, setTickets] = useState<TicketItem[]>(INITIAL_TICKETS);
  const [automationConfig, setAutomationConfig] =
    useState<AutomationConfigData>(INITIAL_AUTOMATION_CONFIG);
  const [slaPolicies, setSlaPolicies] =
    useState<SlaPolicyItem[]>(INITIAL_SLA_POLICIES);
  const [jobLogs, setJobLogs] = useState<JobLogItem[]>(INITIAL_JOB_LOGS);
  const [backendConnected, setBackendConnected] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [currentRole, setCurrentRole] = useState<UserRole>('ADMIN');

  // Intentar sincronizar con el Backend NestJS (puerto 4000) si está encendido
  useEffect(() => {
    let mounted = true;
    async function syncBackend() {
      try {
        await opsApi.checkHealth();
        if (!mounted) return;
        setBackendConnected(true);

        const [remoteTickets, remoteAuto, remoteLogs] = await Promise.allSettled([
          opsApi.getTickets(),
          opsApi.getAutomations(),
          opsApi.getLogs(),
        ]);

        if (!mounted) return;
        if (remoteTickets.status === 'fulfilled' && remoteTickets.value.length > 0) {
          setTickets(remoteTickets.value);
        }
        if (remoteAuto.status === 'fulfilled' && remoteAuto.value?.config) {
          setAutomationConfig(remoteAuto.value.config);
          if (remoteAuto.value.slaPolicies?.length) {
            setSlaPolicies(remoteAuto.value.slaPolicies);
          }
        }
        if (remoteLogs.status === 'fulfilled' && remoteLogs.value.length > 0) {
          setJobLogs(remoteLogs.value);
        }
      } catch {
        if (mounted) setBackendConnected(false);
      }
    }

    syncBackend();
    const poll = setInterval(syncBackend, 15000);
    return () => {
      mounted = false;
      clearInterval(poll);
    };
  }, []);

  // Contador regresivo de SLA en tiempo real (1 segundo)
  useEffect(() => {
    const timer = setInterval(() => {
      setTickets((prev) =>
        prev.map((tk) => {
          if (tk.status === 'RESOLVED' || tk.slaSecondsLeft <= 0) return tk;
          const nextSecs = tk.slaSecondsLeft - 1;
          return {
            ...tk,
            slaSecondsLeft: nextSecs,
            slaBreached: nextSecs <= 0 ? true : tk.slaBreached,
          };
        }),
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const createWebTicket = useCallback(
    async (input: {
      merchantName: string;
      merchantEmail?: string;
      title: string;
      description: string;
    }): Promise<TicketItem> => {
      try {
        const created = await opsApi.createWebTicket(input);
        setTickets((prev) => [created, ...prev]);
        return created;
      } catch {
        const ai = inferAiClassification(`${input.title} ${input.description}`);
        const nextNum = 2042 + tickets.length;
        const code = `TK-${nextNum}`;
        const jobCode = `JOB-${88415 + jobLogs.length}`;
        const nowTime = new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        const newTicket: TicketItem = {
          id: code.toLowerCase(),
          code,
          title: input.title,
          description: input.description,
          merchantName: input.merchantName,
          merchantEmail: input.merchantEmail,
          source: 'WEB_FORM',
          status: automationConfig.leastLoadedRouting ? 'ASSIGNED' : 'NEW',
          priority: ai.priority,
          category: ai.category,
          aiClassified: automationConfig.aiClassificationEnabled,
          aiConfidence: ai.confidence,
          aiSuggestedReply: ai.draft,
          slaSecondsLeft: ai.slaMins * 60,
          slaBreached: false,
          assignedAgentName: ai.agentName,
          assignedAgentInitials: ai.agentInitials,
          assignedAgentTier: 'Tier 2',
          accountManager: 'Carlos Méndez',
          createdAtLabel: 'Just now',
          createdAt: new Date().toISOString(),
          messages: [
            {
              id: `msg-${Date.now()}`,
              senderName: input.merchantName,
              senderRoleLabel: `${input.merchantName} • Merchant Web Form`,
              senderType: 'MERCHANT',
              body: input.description,
              createdAt: 'Just now',
            },
          ],
          timelineEvents: [
            {
              id: `ev-${Date.now()}-1`,
              eventType: 'INGESTED',
              title: 'Submitted via Merchant Web Form',
              subtitle: `${nowTime} • Merchant Intake Portal`,
              colorTone: 'tertiary',
              createdAt: nowTime,
            },
            {
              id: `ev-${Date.now()}-2`,
              eventType: 'AI_CLASSIFIED',
              title: `AI Classified: ${ai.category} (${(ai.confidence * 100).toFixed(1)}%)`,
              subtitle: `${nowTime} • OpsClassifier Worker`,
              colorTone: 'primary',
              createdAt: nowTime,
            },
            {
              id: `ev-${Date.now()}-3`,
              eventType: 'AUTO_ASSIGNED',
              title: `Auto-assigned: ${ai.agentName}`,
              subtitle: `${nowTime} • ${ai.routeLabel}`,
              colorTone: 'secondary',
              createdAt: nowTime,
            },
          ],
        };

        const newJob: JobLogItem = {
          id: jobCode.toLowerCase(),
          jobCode,
          jobType: 'process-ticket',
          ticketCode: code,
          status: 'SUCCESS',
          durationMs: 82,
          attempts: 1,
          maxAttempts: 3,
          triggeredBy: 'Portal: merchant.web_form',
          workerHost: 'worker-core-01',
          payload: {
            ticket_id: code,
            merchant: input.merchantName,
            category: ai.category,
            priority: ai.priority,
          },
          createdAtLabel: 'Just now',
          createdAt: new Date().toISOString(),
        };

        setTickets((prev) => [newTicket, ...prev]);
        setJobLogs((prev) => [newJob, ...prev]);
        return newTicket;
      }
    },
    [automationConfig, jobLogs.length, tickets.length],
  );

  const triggerWebhookEvent = useCallback(
    async (
      rawPayload: Record<string, unknown>,
    ): Promise<WebhookIngestResponse> => {
      const started = performance.now();
      try {
        const res = await opsApi.triggerWebhookTicket(rawPayload);
        setTickets((prev) => {
          const exists = prev.some((t) => t.code === res.ticket.code);
          return exists ? prev : [res.ticket, ...prev];
        });
        setJobLogs((prev) => [res.jobLog, ...prev]);
        return res.response;
      } catch {
        const eventName = String(rawPayload.event || 'webhook.incident');
        const merchantName = String(
          rawPayload.merchant_name ||
            rawPayload.kitchen_id ||
            rawPayload.pos_provider ||
            `Courier ${rawPayload.courier_id || 'Fleet'}`,
        );
        const externalId = String(
          rawPayload.event_id ||
            rawPayload.order_id ||
            `${eventName}_${rawPayload.timestamp || Date.now()}`,
        );

        // Idempotencia local: si ya existe externalEventId, devolver el mismo ticket sin duplicar
        const duplicate = tickets.find(
          (t) => t.externalEventId && t.externalEventId === externalId,
        );
        if (duplicate) {
          return {
            status: 'accepted',
            httpCode: 202,
            latencyMs: Math.max(42, Math.round(performance.now() - started)),
            ingestedAtUtc: new Date().toISOString().slice(11, 19) + ' UTC',
            jobCode: 'IDEMPOTENT-SKIP',
            ticketCode: duplicate.code,
            queueTarget: 'duplicate-deduplicated',
            aiCategoryLabel: duplicate.category,
            aiConfidencePct: Number((duplicate.aiConfidence * 100).toFixed(1)),
            assignedRoute: `${duplicate.assignedAgentTier} - ${duplicate.assignedAgentName}`,
            slaMinutes: Math.ceil(duplicate.slaSecondsLeft / 60),
            rawBody: {
              status: 'accepted_idempotent',
              deduplicated: true,
              ticket_id: duplicate.code,
              external_event_id: externalId,
            },
          };
        }

        const ai = inferAiClassification(JSON.stringify(rawPayload));
        const nextNum = 2042 + tickets.length;
        const ticketCode = `TK-${nextNum}`;
        const jobCode = `JOB-${88415 + jobLogs.length}`;
        const nowTime = new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        const title = `${eventName} — ${merchantName}`;
        const description = `Automated telemetry webhook (${eventName}) ingested with payload keys: ${Object.keys(rawPayload).join(', ')}.`;

        const newTicket: TicketItem = {
          id: ticketCode.toLowerCase(),
          code: ticketCode,
          externalEventId: externalId,
          title,
          description,
          merchantName,
          source: 'WEBHOOK',
          status: 'NEW',
          priority: ai.priority,
          category: ai.category,
          aiClassified: true,
          aiConfidence: ai.confidence,
          aiSuggestedReply: ai.draft,
          slaSecondsLeft: ai.slaMins * 60,
          slaBreached: false,
          assignedAgentName: ai.agentName,
          assignedAgentInitials: ai.agentInitials,
          assignedAgentTier: 'Tier 2',
          accountManager: 'Carlos Méndez',
          webhookEndpoint: 'https://api.rappiops.internal/v1/webhooks/ingest',
          createdAtLabel: 'Just now',
          createdAt: new Date().toISOString(),
          messages: [
            {
              id: `msg-${Date.now()}`,
              senderName: `${merchantName} (Webhook)`,
              senderRoleLabel: `${merchantName} • Automated Webhook API`,
              senderType: 'MERCHANT',
              body: description,
              payloadSnapshot: rawPayload,
              createdAt: 'Just now',
            },
          ],
          timelineEvents: [
            {
              id: `ev-${Date.now()}-1`,
              eventType: 'INGESTED',
              title: 'Received via Webhook',
              subtitle: `${nowTime} • Webhook Ingestion API`,
              colorTone: 'tertiary',
              createdAt: nowTime,
            },
            {
              id: `ev-${Date.now()}-2`,
              eventType: 'AI_CLASSIFIED',
              title: `AI Classified: ${ai.category} (${(ai.confidence * 100).toFixed(1)}%)`,
              subtitle: `${nowTime} • OpsClassifier Worker`,
              colorTone: 'primary',
              createdAt: nowTime,
            },
            {
              id: `ev-${Date.now()}-3`,
              eventType: 'AUTO_ASSIGNED',
              title: `Auto-assigned: ${ai.agentName}`,
              subtitle: `${nowTime} • ${ai.routeLabel}`,
              colorTone: 'secondary',
              createdAt: nowTime,
            },
          ],
        };

        const newJob: JobLogItem = {
          id: jobCode.toLowerCase(),
          jobCode,
          jobType: 'process-ticket',
          ticketCode,
          status: 'SUCCESS',
          durationMs: 96,
          attempts: 1,
          maxAttempts: 3,
          triggeredBy: `Webhook: ${eventName}`,
          workerHost: 'worker-core-01',
          payload: {
            job_id: `${jobCode.toLowerCase()}_ingest`,
            ticket_id: ticketCode,
            event: eventName,
            routed_to: ai.agentName,
          },
          createdAtLabel: 'Just now',
          createdAt: new Date().toISOString(),
        };

        setTickets((prev) => [newTicket, ...prev]);
        setJobLogs((prev) => [newJob, ...prev]);

        const latencyMs = Math.max(78, Math.round(performance.now() - started));
        return {
          status: 'accepted',
          httpCode: 202,
          latencyMs,
          ingestedAtUtc: new Date().toISOString().slice(11, 19) + ' UTC',
          jobCode,
          ticketCode,
          queueTarget:
            ai.priority === 'CRITICAL'
              ? 'urgent-notifications-queue'
              : 'standard-triage-queue',
          aiCategoryLabel: ai.category,
          aiConfidencePct: Number((ai.confidence * 100).toFixed(1)),
          assignedRoute: ai.routeLabel,
          slaMinutes: ai.slaMins,
          rawBody: {
            status: 'accepted',
            job_id: `${jobCode.toLowerCase()}_ingest`,
            ticket_id: ticketCode,
            sla_timer_started: `${ai.slaMins}m`,
            pipeline: 'bullmq_async_worker',
          },
        };
      }
    },
    [jobLogs.length, tickets],
  );

  const replyToTicket = useCallback(
    async (ticketId: string, body: string, closeTicket = false) => {
      if (!body.trim()) return;
      try {
        const updated = await opsApi.addTicketReply(ticketId, {
          senderName: 'Carlos Méndez (Ops Admin)',
          body,
          closeTicket,
        });
        setTickets((prev) =>
          prev.map((tk) => (tk.id === ticketId ? updated : tk)),
        );
      } catch {
        const nowTime = new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setTickets((prev) =>
          prev.map((tk) => {
            if (tk.id !== ticketId) return tk;
            return {
              ...tk,
              status: closeTicket ? 'RESOLVED' : 'ASSIGNED',
              messages: [
                ...tk.messages,
                {
                  id: `msg-${Date.now()}`,
                  senderName: 'Carlos Méndez (Ops Admin)',
                  senderRoleLabel: 'RappiOps Internal Response',
                  senderType: 'AGENT',
                  body,
                  createdAt: 'Just now',
                },
              ],
              timelineEvents: [
                ...tk.timelineEvents,
                {
                  id: `ev-${Date.now()}`,
                  eventType: closeTicket ? 'STATUS_CHANGED' : 'AGENT_REPLIED',
                  title: closeTicket
                    ? 'Agent Replied & Resolved Ticket'
                    : 'First Response Sent to Merchant',
                  subtitle: `${nowTime} • Carlos Méndez`,
                  colorTone: 'tertiary',
                  createdAt: nowTime,
                },
              ],
            };
          }),
        );
      }
    },
    [],
  );

  const changeTicketStatus = useCallback(
    async (ticketId: string, status: TicketStatus) => {
      try {
        const updated = await opsApi.updateTicketStatus(ticketId, { status });
        setTickets((prev) =>
          prev.map((tk) => (tk.id === ticketId ? updated : tk)),
        );
      } catch {
        const nowTime = new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setTickets((prev) =>
          prev.map((tk) => {
            if (tk.id !== ticketId) return tk;
            return {
              ...tk,
              status,
              timelineEvents: [
                ...tk.timelineEvents,
                {
                  id: `ev-${Date.now()}`,
                  eventType: 'STATUS_CHANGED',
                  title:
                    status === 'ESCALATED'
                      ? 'Escalated to Supervisor Queue'
                      : `Status changed to ${status}`,
                  subtitle: `${nowTime} • Manual Action`,
                  colorTone: status === 'ESCALATED' ? 'error' : 'tertiary',
                  createdAt: nowTime,
                },
              ],
            };
          }),
        );
      }
    },
    [],
  );

  const saveAutomationSettings = useCallback(
    async (
      nextConfig: AutomationConfigData,
      nextPolicies: SlaPolicyItem[],
    ) => {
      setAutomationConfig(nextConfig);
      setSlaPolicies(nextPolicies);
      try {
        await opsApi.saveAutomations({
          config: nextConfig,
          slaPolicies: nextPolicies,
        });
      } catch {
        // Guardado en estado reactivo local mientras el backend no esté activo
      }
    },
    [],
  );

  const retryJob = useCallback(async (jobId: string) => {
    try {
      const updated = await opsApi.retryJob(jobId);
      setJobLogs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    } catch {
      setJobLogs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'SUCCESS',
                durationMs: 118,
                errorCode: undefined,
                errorMessage: undefined,
                createdAtLabel: 'Retried just now',
              }
            : j,
        ),
      );
    }
  }, []);

  const retryAllFailedJobs = useCallback(async () => {
    try {
      const updated = await opsApi.retryAllFailedJobs();
      setJobLogs(updated);
    } catch {
      setJobLogs((prev) =>
        prev.map((j) =>
          j.status === 'FAILED'
            ? {
                ...j,
                status: 'SUCCESS',
                durationMs: 112,
                errorCode: undefined,
                errorMessage: undefined,
                createdAtLabel: 'Retried just now',
              }
            : j,
        ),
      );
    }
  }, []);

  const value = useMemo<OpsContextValue>(
    () => ({
      tickets,
      automationConfig,
      slaPolicies,
      jobLogs,
      backendConnected,
      globalSearch,
      setGlobalSearch,
      currentRole,
      setCurrentRole,
      createWebTicket,
      triggerWebhookEvent,
      replyToTicket,
      changeTicketStatus,
      saveAutomationSettings,
      retryJob,
      retryAllFailedJobs,
    }),
    [
      tickets,
      automationConfig,
      slaPolicies,
      jobLogs,
      backendConnected,
      globalSearch,
      currentRole,
      createWebTicket,
      triggerWebhookEvent,
      replyToTicket,
      changeTicketStatus,
      saveAutomationSettings,
      retryJob,
      retryAllFailedJobs,
    ],
  );

  return <OpsContext.Provider value={value}>{children}</OpsContext.Provider>;
}

export function useOps() {
  const ctx = useContext(OpsContext);
  if (!ctx) {
    throw new Error('useOps debe usarse dentro de <OpsProvider>');
  }
  return ctx;
}

export function formatSlaTimer(seconds: number): string {
  if (seconds <= 0) return 'BREACHED';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} left`;
}
