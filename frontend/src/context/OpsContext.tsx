'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AppMode,
  AutomationConfigData,
  JobLogItem,
  SlaPolicyItem,
  SystemConnectionState,
  TicketCategory,
  TicketItem,
  TicketPriority,
  TicketStatus,
  UserRole,
  WebhookIngestResponse,
} from '@/types/ops';
import {
  createInitialDemoTickets,
  INITIAL_AUTOMATION_CONFIG,
  INITIAL_JOB_LOGS,
  INITIAL_SLA_POLICIES,
} from '@/lib/mockData';
import { ApiError, opsApi } from '@/lib/api';
import {
  applyRemoteTicketsIfFresh,
  connectionStateFromHealthResponse,
  connectionStateFromNetworkError,
} from '@/lib/opsState';

interface CreateWebTicketInput {
  merchantName: string;
  merchantEmail?: string;
  title: string;
  description: string;
  category?: TicketCategory;
  priority?: TicketPriority;
}

interface OpsContextValue {
  appMode: AppMode;
  setAppMode: (mode: AppMode) => void;
  connection: SystemConnectionState;
  nowMs: number;
  tickets: TicketItem[];
  ticketsLoading: boolean;
  ticketsError: string | null;
  refreshTickets: () => Promise<void>;
  isCreatingTicket: boolean;
  isTicketPending: (ticketId: string) => boolean;
  automationConfig: AutomationConfigData;
  slaPolicies: SlaPolicyItem[];
  jobLogs: JobLogItem[];
  globalSearch: string;
  setGlobalSearch: (val: string) => void;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  createWebTicket: (input: CreateWebTicketInput) => Promise<TicketItem>;
  triggerWebhookEvent: (
    rawPayload: Record<string, unknown>,
  ) => Promise<WebhookIngestResponse>;
  replyToTicket: (
    ticketId: string,
    body: string,
    closeTicket?: boolean,
  ) => Promise<TicketItem>;
  changeTicketStatus: (
    ticketId: string,
    status: TicketStatus,
  ) => Promise<TicketItem>;
  saveAutomationSettings: (
    nextConfig: AutomationConfigData,
    nextPolicies: SlaPolicyItem[],
  ) => Promise<void>;
  retryJob: (jobId: string) => Promise<void>;
  retryAllFailedJobs: () => Promise<void>;
}

const DEFAULT_APP_MODE: AppMode =
  process.env.NEXT_PUBLIC_APP_MODE === 'demo' ? 'demo' : 'real';

const INITIAL_CONNECTION_STATE: SystemConnectionState = {
  checked: false,
  api: 'offline',
  database: 'unknown',
  workers: 'not_implemented',
  lastCheckedAt: null,
  errorMessage: null,
};

const ROLE_DISPLAY_NAMES: Record<UserRole, string> = {
  ADMIN: 'Carlos Méndez (Rol local)',
  SUPERVISOR: 'Laura Pineda (Rol local)',
  AGENT: 'Valeria Rojas (Rol local)',
};

const OpsContext = createContext<OpsContextValue | null>(null);

function inferDemoClassification(text: string): {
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
  const [appMode, setAppModeState] = useState<AppMode>(DEFAULT_APP_MODE);

  // Estado exclusivo de Modo Real (nunca contiene datos ficticios)
  const [realTickets, setRealTickets] = useState<TicketItem[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState<boolean>(
    DEFAULT_APP_MODE === 'real',
  );
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [connection, setConnection] = useState<SystemConnectionState>(
    INITIAL_CONNECTION_STATE,
  );

  // Estado exclusivo de Modo Demo
  const [demoTickets, setDemoTickets] = useState<TicketItem[]>(() =>
    createInitialDemoTickets(),
  );
  const [demoAutomationConfig, setDemoAutomationConfig] =
    useState<AutomationConfigData>(INITIAL_AUTOMATION_CONFIG);
  const [demoSlaPolicies, setDemoSlaPolicies] =
    useState<SlaPolicyItem[]>(INITIAL_SLA_POLICIES);
  const [demoJobLogs, setDemoJobLogs] =
    useState<JobLogItem[]>(INITIAL_JOB_LOGS);

  const [globalSearch, setGlobalSearch] = useState('');
  const [currentRole, setCurrentRole] = useState<UserRole>('ADMIN');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Control de operaciones pendientes y prevención síncrona de doble clic
  const [isCreatingTicket, setIsCreatingTicket] = useState(false);
  const [pendingByTicket, setPendingByTicket] = useState<
    Record<string, boolean>
  >({});

  const creatingLockRef = useRef(false);
  const pendingLockRef = useRef<Set<string>>(new Set());
  const syncEpochRef = useRef(0);
  const activeSyncAbortRef = useRef<AbortController | null>(null);

  const invalidateInFlightSync = useCallback(() => {
    syncEpochRef.current += 1;
    if (activeSyncAbortRef.current) {
      activeSyncAbortRef.current.abort();
      activeSyncAbortRef.current = null;
    }
    return syncEpochRef.current;
  }, []);

  const syncRealBackend = useCallback(async (showLoading = false) => {
    const requestEpoch = ++syncEpochRef.current;
    if (activeSyncAbortRef.current) {
      activeSyncAbortRef.current.abort();
    }
    const abortController = new AbortController();
    activeSyncAbortRef.current = abortController;

    if (showLoading) {
      setTicketsLoading(true);
    }

    try {
      const healthResult = await opsApi.checkHealth(abortController.signal);
      if (requestEpoch !== syncEpochRef.current) return;

      const nextConn = connectionStateFromHealthResponse(healthResult.data);
      setConnection(nextConn);

      if (healthResult.httpStatus === 503 || nextConn.database !== 'online') {
        setTicketsError(
          'PostgreSQL no está disponible (HTTP 503). Verifica que el contenedor de base de datos esté encendido.',
        );
        return;
      }

      const remoteTickets = await opsApi.getTickets(abortController.signal);
      setRealTickets((prev) => {
        const result = applyRemoteTicketsIfFresh({
          currentTickets: prev,
          incomingTickets: remoteTickets,
          requestEpoch,
          currentEpoch: syncEpochRef.current,
        });
        return result.tickets;
      });
      if (requestEpoch === syncEpochRef.current) {
        setTicketsError(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (requestEpoch !== syncEpochRef.current) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'No fue posible sincronizar con el backend.';

      if (err instanceof ApiError && err.status !== null) {
        setConnection((prev) => ({
          ...prev,
          checked: true,
          api: 'online',
          database: err.status === 503 ? 'offline' : prev.database,
          lastCheckedAt: new Date().toISOString(),
          errorMessage: message,
        }));
      } else {
        setConnection(connectionStateFromNetworkError(message));
      }
      setTicketsError(message);
    } finally {
      if (requestEpoch === syncEpochRef.current) {
        setTicketsLoading(false);
      }
    }
  }, []);

  const setAppMode = useCallback(
    (nextMode: AppMode) => {
      invalidateInFlightSync();
      setTicketsError(null);
      setAppModeState(nextMode);
    },
    [invalidateInFlightSync],
  );

  // Sincronización periódica únicamente en Modo Real
  useEffect(() => {
    if (appMode !== 'real') {
      setTicketsLoading(false);
      return;
    }

    syncRealBackend(true);
    const poll = setInterval(() => {
      syncRealBackend(false);
    }, 15000);

    return () => {
      clearInterval(poll);
      if (activeSyncAbortRef.current) {
        activeSyncAbortRef.current.abort();
      }
    };
  }, [appMode, syncRealBackend]);

  // Reloj visual cada segundo (sin mutar tickets ni declarar slaBreached en el cliente)
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshTickets = useCallback(async () => {
    if (appMode === 'real') {
      await syncRealBackend(true);
    }
  }, [appMode, syncRealBackend]);

  const setTicketPendingFlag = useCallback(
    (ticketId: string, pending: boolean) => {
      if (pending) {
        pendingLockRef.current.add(ticketId);
      } else {
        pendingLockRef.current.delete(ticketId);
      }
      setPendingByTicket((prev) => {
        if (pending) {
          return { ...prev, [ticketId]: true };
        }
        const next = { ...prev };
        delete next[ticketId];
        return next;
      });
    },
    [],
  );

  const isTicketPending = useCallback(
    (ticketId: string) => Boolean(pendingByTicket[ticketId]),
    [pendingByTicket],
  );

  const createWebTicket = useCallback(
    async (input: CreateWebTicketInput): Promise<TicketItem> => {
      if (creatingLockRef.current) {
        throw new Error('Ya hay una solicitud de creación en curso.');
      }

      creatingLockRef.current = true;
      setIsCreatingTicket(true);

      try {
        if (appMode === 'real') {
          invalidateInFlightSync();
          const cleanedEmail = input.merchantEmail?.trim();
          const created = await opsApi.createWebTicket({
            merchantName: input.merchantName,
            ...(cleanedEmail ? { merchantEmail: cleanedEmail } : {}),
            title: input.title,
            description: input.description,
            ...(input.category ? { category: input.category } : {}),
            ...(input.priority ? { priority: input.priority } : {}),
          });

          invalidateInFlightSync();
          setRealTickets((prev) => [
            created,
            ...prev.filter((t) => t.id !== created.id),
          ]);
          setTicketsError(null);
          return created;
        }

        // Modo Demo explícito
        const ai = inferDemoClassification(
          `${input.title} ${input.description}`,
        );
        const now = Date.now();
        const code = `TK-D${String(now).slice(-5)}`;
        const jobCode = `JOB-D${String(now).slice(-5)}`;
        const nowTime = new Date(now).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        const newTicket: TicketItem = {
          id: `demo-${now}`,
          code,
          title: input.title.trim(),
          description: input.description.trim(),
          merchantName: input.merchantName.trim(),
          merchantEmail: input.merchantEmail?.trim() || null,
          source: 'WEB_FORM',
          status: demoAutomationConfig.leastLoadedRouting ? 'ASSIGNED' : 'NEW',
          priority: input.priority ?? ai.priority,
          category: input.category ?? ai.category,
          aiClassified: demoAutomationConfig.aiClassificationEnabled,
          aiConfidence: demoAutomationConfig.aiClassificationEnabled
            ? ai.confidence
            : null,
          aiSuggestedReply: demoAutomationConfig.aiClassificationEnabled
            ? ai.draft
            : null,
          slaStatus: 'RUNNING',
          slaSecondsLeft: ai.slaMins * 60,
          slaBreached: false,
          slaDeadline: new Date(now + ai.slaMins * 60_000).toISOString(),
          firstRespondedAt: null,
          resolvedAt: null,
          assignedAgentName: demoAutomationConfig.leastLoadedRouting
            ? ai.agentName
            : null,
          assignedAgentInitials: demoAutomationConfig.leastLoadedRouting
            ? ai.agentInitials
            : null,
          assignedAgentTier: demoAutomationConfig.leastLoadedRouting
            ? 'Tier 2 (Demo)'
            : null,
          accountManager: 'Demo Account Manager',
          createdAtLabel: 'Just now',
          createdAt: new Date(now).toISOString(),
          messages: [
            {
              id: `msg-${now}`,
              senderName: input.merchantName.trim(),
              senderRoleLabel: `${input.merchantName.trim()} • Demo Web Form`,
              senderType: 'MERCHANT',
              body: input.description.trim(),
              createdAt: 'Just now',
            },
          ],
          timelineEvents: [
            {
              id: `ev-${now}-1`,
              eventType: 'INGESTED',
              title: 'Submitted via Merchant Web Form (Demo)',
              subtitle: `${nowTime} • Demo Simulator`,
              colorTone: 'tertiary',
              createdAt: nowTime,
            },
            {
              id: `ev-${now}-2`,
              eventType: 'AI_CLASSIFIED',
              title: `Demo AI Classified: ${ai.category} (${(ai.confidence * 100).toFixed(1)}%)`,
              subtitle: `${nowTime} • Demo Classifier`,
              colorTone: 'primary',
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
          triggeredBy: 'Demo: merchant.web_form',
          workerHost: 'demo-simulator',
          payload: {
            ticket_id: code,
            merchant: input.merchantName,
            category: newTicket.category,
            priority: newTicket.priority,
          },
          createdAtLabel: 'Just now',
          createdAt: new Date(now).toISOString(),
        };

        setDemoTickets((prev) => [newTicket, ...prev]);
        setDemoJobLogs((prev) => [newJob, ...prev]);
        return newTicket;
      } finally {
        creatingLockRef.current = false;
        setIsCreatingTicket(false);
      }
    },
    [appMode, demoAutomationConfig, invalidateInFlightSync],
  );

  const triggerWebhookEvent = useCallback(
    async (
      rawPayload: Record<string, unknown>,
    ): Promise<WebhookIngestResponse> => {
      if (appMode === 'real') {
        throw new Error(
          'El endpoint real de webhooks aún no está implementado y el navegador no almacena secretos de firma. Cambia a Modo Demo si deseas usar el simulador.',
        );
      }

      const started = performance.now();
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

      const duplicate = demoTickets.find(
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
          aiConfidencePct: Number(
            ((duplicate.aiConfidence ?? 0) * 100).toFixed(1),
          ),
          assignedRoute: `${duplicate.assignedAgentTier ?? 'Unassigned'} - ${duplicate.assignedAgentName ?? 'Sin asignar'}`,
          slaMinutes: Math.ceil((duplicate.slaSecondsLeft ?? 0) / 60),
          rawBody: {
            mode: 'demo_simulation',
            status: 'accepted_idempotent',
            deduplicated: true,
            ticket_id: duplicate.code,
            external_event_id: externalId,
          },
        };
      }

      const now = Date.now();
      const ai = inferDemoClassification(JSON.stringify(rawPayload));
      const ticketCode = `TK-W${String(now).slice(-5)}`;
      const jobCode = `JOB-W${String(now).slice(-5)}`;
      const nowTime = new Date(now).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const title = `${eventName} — ${merchantName}`;
      const description = `Demo webhook (${eventName}) ingested with payload keys: ${Object.keys(rawPayload).join(', ')}.`;

      const newTicket: TicketItem = {
        id: `demo-wh-${now}`,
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
        slaStatus: 'RUNNING',
        slaSecondsLeft: ai.slaMins * 60,
        slaBreached: false,
        slaDeadline: new Date(now + ai.slaMins * 60_000).toISOString(),
        firstRespondedAt: null,
        resolvedAt: null,
        assignedAgentName: ai.agentName,
        assignedAgentInitials: ai.agentInitials,
        assignedAgentTier: 'Tier 2 (Demo)',
        accountManager: 'Demo Account Manager',
        webhookEndpoint: 'demo://webhook-simulator/local',
        createdAtLabel: 'Just now',
        createdAt: new Date(now).toISOString(),
        messages: [
          {
            id: `msg-${now}`,
            senderName: `${merchantName} (Demo Webhook)`,
            senderRoleLabel: `${merchantName} • Demo Simulator`,
            senderType: 'MERCHANT',
            body: description,
            payloadSnapshot: rawPayload,
            createdAt: 'Just now',
          },
        ],
        timelineEvents: [
          {
            id: `ev-${now}-1`,
            eventType: 'INGESTED',
            title: 'Simulated via Demo Webhook',
            subtitle: `${nowTime} • Demo Simulator`,
            colorTone: 'tertiary',
            createdAt: nowTime,
          },
          {
            id: `ev-${now}-2`,
            eventType: 'AI_CLASSIFIED',
            title: `Demo AI Classified: ${ai.category} (${(ai.confidence * 100).toFixed(1)}%)`,
            subtitle: `${nowTime} • Demo Classifier`,
            colorTone: 'primary',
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
        triggeredBy: `Demo Webhook: ${eventName}`,
        workerHost: 'demo-simulator',
        payload: {
          job_id: `${jobCode.toLowerCase()}_demo`,
          ticket_id: ticketCode,
          event: eventName,
          routed_to: ai.agentName,
        },
        createdAtLabel: 'Just now',
        createdAt: new Date(now).toISOString(),
      };

      setDemoTickets((prev) => [newTicket, ...prev]);
      setDemoJobLogs((prev) => [newJob, ...prev]);

      const latencyMs = Math.max(48, Math.round(performance.now() - started));
      return {
        status: 'accepted',
        httpCode: 202,
        latencyMs,
        ingestedAtUtc: new Date(now).toISOString().slice(11, 19) + ' UTC',
        jobCode,
        ticketCode,
        queueTarget:
          ai.priority === 'CRITICAL'
            ? 'urgent-notifications-queue (demo)'
            : 'standard-triage-queue (demo)',
        aiCategoryLabel: ai.category,
        aiConfidencePct: Number((ai.confidence * 100).toFixed(1)),
        assignedRoute: ai.routeLabel,
        slaMinutes: ai.slaMins,
        rawBody: {
          mode: 'demo_simulation',
          status: 'accepted',
          job_id: `${jobCode.toLowerCase()}_demo`,
          ticket_id: ticketCode,
          sla_timer_started: `${ai.slaMins}m`,
        },
      };
    },
    [appMode, demoTickets],
  );

  const replyToTicket = useCallback(
    async (
      ticketId: string,
      body: string,
      closeTicket = false,
    ): Promise<TicketItem> => {
      const trimmedBody = body.trim();
      if (!trimmedBody) {
        throw new Error('El mensaje de respuesta no puede estar vacío.');
      }
      if (pendingLockRef.current.has(ticketId)) {
        throw new Error('Ya hay una operación en curso sobre este ticket.');
      }

      setTicketPendingFlag(ticketId, true);
      const senderName = ROLE_DISPLAY_NAMES[currentRole];

      try {
        if (appMode === 'real') {
          invalidateInFlightSync();
          const updated = await opsApi.addTicketReply(ticketId, {
            senderName,
            senderType: 'AGENT',
            body: trimmedBody,
            closeTicket,
          });
          invalidateInFlightSync();
          setRealTickets((prev) =>
            prev.map((tk) => (tk.id === ticketId ? updated : tk)),
          );
          return updated;
        }

        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const nowTime = new Date(now).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        let updatedDemo: TicketItem | null = null;
        setDemoTickets((prev) =>
          prev.map((tk) => {
            if (tk.id !== ticketId) return tk;
            if (tk.status === 'RESOLVED') {
              throw new Error(
                'El ticket ya está resuelto y no admite nuevos mensajes.',
              );
            }
            const firstResp = tk.firstRespondedAt ?? nowIso;
            const nextStatus: TicketStatus = closeTicket
              ? 'RESOLVED'
              : tk.status;
            const nextTicket: TicketItem = {
              ...tk,
              status: nextStatus,
              firstRespondedAt: firstResp,
              resolvedAt: closeTicket ? (tk.resolvedAt ?? nowIso) : tk.resolvedAt,
              slaStatus: closeTicket ? 'RESOLVED' : 'RESPONDED',
              slaSecondsLeft: null,
              messages: [
                ...tk.messages,
                {
                  id: `msg-${now}`,
                  senderName,
                  senderRoleLabel: 'Demo Agent Response',
                  senderType: 'AGENT',
                  body: trimmedBody,
                  createdAt: 'Just now',
                },
              ],
              timelineEvents: [
                ...tk.timelineEvents,
                {
                  id: `ev-${now}`,
                  eventType: closeTicket ? 'STATUS_CHANGED' : 'AGENT_REPLIED',
                  title: closeTicket
                    ? 'Agent Replied & Resolved Ticket (Demo)'
                    : tk.firstRespondedAt
                      ? 'Follow-up Response Sent (Demo)'
                      : 'First Response Sent (Demo)',
                  subtitle: `${nowTime} • ${senderName}`,
                  colorTone: 'tertiary',
                  createdAt: nowTime,
                },
              ],
            };
            updatedDemo = nextTicket;
            return nextTicket;
          }),
        );

        if (!updatedDemo) {
          throw new Error('Ticket no encontrado en modo demo.');
        }
        return updatedDemo;
      } finally {
        setTicketPendingFlag(ticketId, false);
      }
    },
    [appMode, currentRole, invalidateInFlightSync, setTicketPendingFlag],
  );

  const changeTicketStatus = useCallback(
    async (ticketId: string, status: TicketStatus): Promise<TicketItem> => {
      if (pendingLockRef.current.has(ticketId)) {
        throw new Error('Ya hay una operación en curso sobre este ticket.');
      }

      setTicketPendingFlag(ticketId, true);

      try {
        if (appMode === 'real') {
          invalidateInFlightSync();
          const updated = await opsApi.updateTicketStatus(ticketId, { status });
          invalidateInFlightSync();
          setRealTickets((prev) =>
            prev.map((tk) => (tk.id === ticketId ? updated : tk)),
          );
          return updated;
        }

        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const nowTime = new Date(now).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        let updatedDemo: TicketItem | null = null;
        setDemoTickets((prev) =>
          prev.map((tk) => {
            if (tk.id !== ticketId) return tk;
            const nextTicket: TicketItem = {
              ...tk,
              status,
              resolvedAt:
                status === 'RESOLVED' ? (tk.resolvedAt ?? nowIso) : tk.resolvedAt,
              slaStatus: status === 'RESOLVED' ? 'RESOLVED' : tk.slaStatus,
              slaSecondsLeft: status === 'RESOLVED' ? null : tk.slaSecondsLeft,
              timelineEvents: [
                ...tk.timelineEvents,
                {
                  id: `ev-${now}`,
                  eventType: 'STATUS_CHANGED',
                  title:
                    status === 'ESCALATED'
                      ? 'Escalated to Supervisor Queue (Demo)'
                      : `Status changed to ${status} (Demo)`,
                  subtitle: `${nowTime} • Manual Demo Action`,
                  colorTone: status === 'ESCALATED' ? 'error' : 'tertiary',
                  createdAt: nowTime,
                },
              ],
            };
            updatedDemo = nextTicket;
            return nextTicket;
          }),
        );

        if (!updatedDemo) {
          throw new Error('Ticket no encontrado en modo demo.');
        }
        return updatedDemo;
      } finally {
        setTicketPendingFlag(ticketId, false);
      }
    },
    [appMode, invalidateInFlightSync, setTicketPendingFlag],
  );

  const saveAutomationSettings = useCallback(
    async (
      nextConfig: AutomationConfigData,
      nextPolicies: SlaPolicyItem[],
    ): Promise<void> => {
      if (appMode === 'real') {
        throw new Error(
          'Los endpoints de configuración de automatizaciones y SLA aún no están implementados en el backend. No se simuló ningún guardado.',
        );
      }
      setDemoAutomationConfig(nextConfig);
      setDemoSlaPolicies(nextPolicies);
    },
    [appMode],
  );

  const retryJob = useCallback(
    async (jobId: string): Promise<void> => {
      if (appMode === 'real') {
        throw new Error(
          'La cola BullMQ y el reintento de jobs aún no están implementados en el backend.',
        );
      }
      setDemoJobLogs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'SUCCESS',
                durationMs: 118,
                errorCode: undefined,
                errorMessage: undefined,
                createdAtLabel: 'Retried in demo',
              }
            : j,
        ),
      );
    },
    [appMode],
  );

  const retryAllFailedJobs = useCallback(async (): Promise<void> => {
    if (appMode === 'real') {
      throw new Error(
        'La cola BullMQ y el reintento masivo de jobs aún no están implementados en el backend.',
      );
    }
    setDemoJobLogs((prev) =>
      prev.map((j) =>
        j.status === 'FAILED'
          ? {
              ...j,
              status: 'SUCCESS',
              durationMs: 112,
              errorCode: undefined,
              errorMessage: undefined,
              createdAtLabel: 'Retried in demo',
            }
          : j,
      ),
    );
  }, [appMode]);

  const tickets = appMode === 'real' ? realTickets : demoTickets;
  const jobLogs = appMode === 'real' ? [] : demoJobLogs;

  const value = useMemo<OpsContextValue>(
    () => ({
      appMode,
      setAppMode,
      connection,
      nowMs,
      tickets,
      ticketsLoading,
      ticketsError,
      refreshTickets,
      isCreatingTicket,
      isTicketPending,
      automationConfig: demoAutomationConfig,
      slaPolicies: demoSlaPolicies,
      jobLogs,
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
      appMode,
      setAppMode,
      connection,
      nowMs,
      tickets,
      ticketsLoading,
      ticketsError,
      refreshTickets,
      isCreatingTicket,
      isTicketPending,
      demoAutomationConfig,
      demoSlaPolicies,
      jobLogs,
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
