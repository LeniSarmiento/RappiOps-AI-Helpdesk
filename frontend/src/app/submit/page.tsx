'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useOps } from '@/context/OpsContext';
import {
  TicketCategory,
  TicketPriority,
  WebhookIngestResponse,
} from '@/types/ops';
import { API_BASE_URL } from '@/lib/api';

const PRESET_SCENARIOS: Record<
  string,
  {
    label: string;
    badge: string;
    badgeClass: string;
    icon: string;
    payload: Record<string, unknown>;
  }
> = {
  payment: {
    label: 'Payment Gateway Error',
    badge: 'P0 Critical',
    badgeClass: 'bg-error-container text-on-error-container',
    icon: 'credit_card_off',
    payload: {
      event: 'merchant.payment_failed',
      event_id: 'evt_pay_849201',
      timestamp: new Date().toISOString(),
      merchant_id: 'MKT-84920',
      merchant_name: 'Farmacias del Ahorro - Flagship',
      order_id: 'ORD-9938210',
      error_code: 'SPEI_GATEWAY_TIMEOUT_504',
      amount: 1420.5,
      currency: 'MXN',
      payment_gateway: 'BBVA_SPEI_DIRECT',
      metadata: {
        retry_count: 3,
        pos_terminal: 'TERM-04',
        courier_dispatched: true,
      },
    },
  },
  courier: {
    label: 'Courier App Crash',
    badge: 'P1 High',
    badgeClass: 'bg-secondary-container text-on-secondary-fixed',
    icon: 'two_wheeler',
    payload: {
      event: 'courier.telemetry_crash',
      event_id: 'evt_cour_77192',
      courier_id: 'COUR-77192',
      merchant_name: 'Rappi Fleet - Bogotá Norte',
      device_os: 'Android 14 (OneUI 6)',
      assigned_order: 'ORD-449102',
      crash_signature: 'SIGSEGV_MAPBOX_NAV_CRASH',
      location_lat: 19.4326,
      location_lng: -99.1332,
    },
  },
  kitchen: {
    label: 'Order Stuck at Kitchen',
    badge: 'P1 High',
    badgeClass: 'bg-secondary-container text-on-secondary-fixed',
    icon: 'countertops',
    payload: {
      event: 'kds.prep_delay_breach',
      event_id: 'evt_kds_881290',
      kitchen_id: 'DARK-KITCHEN-POLANCO-01',
      merchant_name: 'Burger King Dark Kitchen Polanco',
      order_id: 'ORD-881290',
      delay_minutes: 34,
      courier_waiting: true,
      escalation_flag: 'REASSIGN_OR_COMPENSATE',
    },
  },
  pos: {
    label: 'POS Menu Sync Timeout',
    badge: 'P2 Medium',
    badgeClass: 'bg-surface-container-highest text-on-surface-variant',
    icon: 'sync_problem',
    payload: {
      event: 'pos.menu_catalog_sync_timeout',
      event_id: 'evt_pos_29001',
      merchant_id: 'MKT-29001',
      merchant_name: 'Starbucks Reserve Reforma',
      pos_provider: 'Oracle_Micros_Symphony',
      timed_out_after_sec: 60,
      retry_scheduled: true,
    },
  },
};

function SubmitAndWebhookContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    appMode,
    setAppMode,
    isCreatingTicket,
    createWebTicket,
    triggerWebhookEvent,
  } = useOps();

  const [activeTab, setActiveTab] = useState<'web' | 'webhook'>(
    searchParams.get('tab') === 'web' ? 'web' : 'web',
  );

  // Estado Pestaña Webhook Simulator (solo Modo Demo)
  const [scenarioKey, setScenarioKey] = useState<string>('payment');
  const [jsonText, setJsonText] = useState<string>(() =>
    JSON.stringify(PRESET_SCENARIOS.payment.payload, null, 2),
  );
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);
  const [lastResponse, setLastResponse] =
    useState<WebhookIngestResponse | null>(null);

  // Estado Pestaña Merchant Web Form
  const [merchantName, setMerchantName] = useState('Papa Johns Chapinero');
  const [merchantEmail, setMerchantEmail] = useState('soporte@papajohns.co');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('GENERAL');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (qTab === 'webhook') {
      setActiveTab('webhook');
    } else if (qTab === 'web') {
      setActiveTab('web');
    }
  }, [searchParams]);

  const handleSelectScenario = (key: string) => {
    setScenarioKey(key);
    const nextPayload = {
      ...PRESET_SCENARIOS[key].payload,
      event_id: `evt_${key}_${Math.floor(10000 + Math.random() * 90000)}`,
      timestamp: new Date().toISOString(),
    };
    setJsonText(JSON.stringify(nextPayload, null, 2));
    setJsonError(null);
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      setJsonText(JSON.stringify(parsed, null, 2));
      setJsonError(null);
    } catch {
      setJsonError('JSON inválido: revisa comas o comillas.');
    }
  };

  const handleTriggerWebhook = async () => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
      setJsonError('No se pudo enviar: el JSON tiene errores de sintaxis.');
      return;
    }

    setJsonError(null);
    setDispatching(true);
    try {
      const res = await triggerWebhookEvent(parsed);
      setLastResponse(res);
    } catch (err) {
      setJsonError(
        err instanceof Error
          ? err.message
          : 'No fue posible ejecutar la simulación.',
      );
    } finally {
      setDispatching(false);
    }
  };

  const submitTicket = async () => {
    if (isCreatingTicket) return;
    if (!title.trim() || !description.trim() || !merchantName.trim()) {
      setFormError(
        'Completa el nombre del comercio, el asunto y la descripción.',
      );
      return;
    }

    setFormError(null);
    try {
      const created = await createWebTicket({
        merchantName,
        merchantEmail,
        title,
        description,
        category,
        priority,
      });
      router.push(`/tickets?selected=${created.code}`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'No fue posible crear el ticket en el backend.',
      );
    }
  };

  const handleWebFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitTicket();
  };

  const lineCount = jsonText.split('\n').length;

  return (
    <div className="flex flex-col w-full pb-space-xl pt-space-md">
      {/* Top Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-sm mb-space-sm">
        <div className="flex items-center gap-space-xs font-label-md text-label-md text-on-surface-variant">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">domain</span>
            <span>Helpdesk</span>
          </span>
          <span className="material-symbols-outlined text-[14px]">
            chevron_right
          </span>
          <span>Ticket Intake &amp; Simulator</span>
          <span className="material-symbols-outlined text-[14px]">
            chevron_right
          </span>
          <span className="font-semibold text-on-surface">
            {activeTab === 'webhook'
              ? 'Webhook Simulator'
              : 'Merchant Web Form'}
          </span>
        </div>

        {activeTab === 'webhook' && (
          <button
            type="button"
            onClick={() => handleSelectScenario('payment')}
            className="flex items-center gap-1.5 px-space-md py-1.5 rounded-lg bg-surface-container-lowest hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface font-label-lg text-label-lg shadow-sm transition-all self-start"
          >
            <span className="material-symbols-outlined text-title-md">
              restart_alt
            </span>
            <span>Reset Payload</span>
          </button>
        )}
      </div>

      {/* Page Title */}
      <div className="flex flex-col gap-1 mb-space-lg">
        <div className="flex items-center gap-space-sm flex-wrap">
          <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">
            Ticket Intake &amp; Webhook Simulator
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-fixed font-label-sm text-label-sm uppercase tracking-wider">
            {appMode === 'real' ? 'Modo Real (PostgreSQL)' : 'Modo Demo'}
          </span>
        </div>
        <p className="font-body-md text-body-md text-on-surface-variant max-w-3xl">
          Registra incidencias mediante el formulario web (persistido en
          PostgreSQL en Modo Real). El simulador de webhooks está disponible
          exclusivamente en Modo Demo.
        </p>
      </div>

      {/* Dual Tab Selector */}
      <div className="flex items-center gap-space-xs mb-space-lg bg-surface-container-low p-1.5 rounded-xl w-fit shadow-inner">
        <button
          type="button"
          onClick={() => setActiveTab('web')}
          className={`flex items-center gap-2 px-space-lg py-space-sm rounded-lg transition-all relative ${
            activeTab === 'web'
              ? 'bg-surface-container-lowest text-on-surface font-title-md text-title-md shadow-sm'
              : 'font-label-lg text-label-lg text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-title-md text-primary">
            contact_support
          </span>
          <span>Merchant Web Form</span>
          {activeTab === 'web' && (
            <span className="absolute bottom-0 left-space-md right-space-md h-0.5 bg-primary-container rounded-full" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('webhook')}
          className={`flex items-center gap-2 px-space-lg py-space-sm rounded-lg transition-all relative ${
            activeTab === 'webhook'
              ? 'bg-surface-container-lowest text-on-surface font-title-md text-title-md shadow-sm'
              : 'font-label-lg text-label-lg text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-title-md text-primary">
            bolt
          </span>
          <span>Webhook Simulator (Demo)</span>
          {activeTab === 'webhook' && (
            <span className="absolute bottom-0 left-space-md right-space-md h-0.5 bg-primary-container rounded-full" />
          )}
        </button>
      </div>

      {activeTab === 'web' ? (
        /* TAB 1: MERCHANT WEB FORM */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
          <form
            onSubmit={handleWebFormSubmit}
            className="lg:col-span-7 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col gap-space-md"
          >
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                Report an Operational Incident
              </h2>
              <p className="font-body-sm text-body-sm text-secondary mt-0.5">
                {appMode === 'real'
                  ? 'El ticket se validará y persistirá en PostgreSQL con estado NEW y origen WEB_FORM.'
                  : 'En Modo Demo, el ticket se creará únicamente en memoria.'}
              </p>
            </div>

            {formError && (
              <div className="p-space-md rounded-lg bg-error-container text-on-error-container flex flex-wrap items-center justify-between gap-2 font-body-sm text-body-sm">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-error">
                    error
                  </span>
                  <span>{formError}</span>
                </div>
                <button
                  type="button"
                  disabled={isCreatingTicket}
                  onClick={() => void submitTicket()}
                  className="px-3 py-1 rounded-lg bg-error text-on-error font-label-sm text-label-sm font-semibold disabled:opacity-50"
                >
                  Reintentar envío
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md">
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-md text-label-md text-on-surface font-semibold">
                  Merchant / Store Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  className="px-space-md py-space-sm rounded-lg bg-surface-container-low border border-surface-variant focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-col gap-space-xs">
                <label className="font-label-md text-label-md text-on-surface font-semibold">
                  Contact Email (Opcional)
                </label>
                <input
                  type="email"
                  maxLength={160}
                  value={merchantEmail}
                  onChange={(e) => setMerchantEmail(e.target.value)}
                  className="px-space-md py-space-sm rounded-lg bg-surface-container-low border border-surface-variant focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md">
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-md text-label-md text-on-surface font-semibold">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as TicketCategory)
                  }
                  className="px-space-md py-space-sm rounded-lg bg-surface-container-low border border-surface-variant focus:outline-none focus:border-primary"
                >
                  <option value="GENERAL">GENERAL</option>
                  <option value="PAYMENTS">PAYMENTS</option>
                  <option value="LOGISTICS">LOGISTICS</option>
                  <option value="APP_BUG">APP_BUG</option>
                  <option value="FRAUD">FRAUD</option>
                </select>
              </div>

              <div className="flex flex-col gap-space-xs">
                <label className="font-label-md text-label-md text-on-surface font-semibold">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as TicketPriority)
                  }
                  className="px-space-md py-space-sm rounded-lg bg-surface-container-low border border-surface-variant focus:outline-none focus:border-primary"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-space-xs">
              <label className="font-label-md text-label-md text-on-surface font-semibold">
                Incident Subject
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: No se reflejó nuestra liquidación semanal SPEI de hoy"
                className="px-space-md py-space-sm rounded-lg bg-surface-container-low border border-surface-variant focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex flex-col gap-space-xs">
              <label className="font-label-md text-label-md text-on-surface font-semibold">
                Detailed Description
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                maxLength={4000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe el número de orden, lote de pago o comportamiento del POS..."
                className="p-space-md rounded-lg bg-surface-container-low border border-surface-variant focus:outline-none focus:border-primary resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-space-xs gap-2 flex-wrap">
              <span className="font-label-sm text-label-sm text-secondary flex items-center gap-1">
                <span className="material-symbols-outlined text-title-md text-primary">
                  database
                </span>
                {appMode === 'real'
                  ? 'Se confirma únicamente cuando PostgreSQL responde 201 Created'
                  : 'Simulación local en Modo Demo'}
              </span>

              <button
                type="submit"
                disabled={isCreatingTicket}
                className="flex items-center gap-2 px-space-xl py-2.5 rounded-lg bg-primary-container text-on-primary-container font-title-md text-title-md hover:bg-primary transition-colors shadow-sm disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-title-md">
                  send
                </span>
                <span>
                  {isCreatingTicket ? 'Guardando...' : 'Submit Ticket'}
                </span>
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col gap-space-md">
            <h3 className="font-title-lg text-title-lg text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">
                info
              </span>
              Alcance actual de ingesta
            </h3>
            <ul className="space-y-space-sm font-body-sm text-body-sm text-secondary">
              <li>
                • <strong>Persistencia transaccional:</strong> Crea el ticket, el
                mensaje inicial del comercio y el evento de auditoría{' '}
                <code>INGESTED</code> en una única transacción.
              </li>
              <li>
                • <strong>Sin datos ficticios:</strong> En Modo Real no se
                inventan agentes ni resultados de IA; el ticket nace como{' '}
                <code>NEW</code> con SLA sin configurar hasta integrar las
                políticas y colas.
              </li>
              <li>
                • <strong>Validación estricta:</strong> Se rechazan valores{' '}
                <code>null</code>, correos inválidos y campos internos en el
                payload.
              </li>
            </ul>
          </div>
        </div>
      ) : (
        /* TAB 2: WEBHOOK SIMULATOR */
        <div className="flex flex-col gap-space-md">
          {appMode === 'real' && (
            <div className="p-space-md rounded-xl bg-surface-container-lowest border border-surface-variant shadow-sm flex flex-wrap items-center justify-between gap-space-md">
              <div className="flex flex-col gap-1 max-w-2xl">
                <span className="font-title-md text-title-md text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-primary">
                    lock
                  </span>
                  Ingesta real por webhook pendiente de implementación
                </span>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  El endpoint <code>/api/webhooks/tickets</code> y la cola
                  BullMQ pertenecen a una etapa posterior, y por seguridad el
                  navegador nunca almacena ni envía secretos de firma. Para
                  explorar el simulador interactivo, activa explícitamente el{' '}
                  <strong>Modo Demo</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAppMode('demo')}
                className="px-space-md py-2 rounded-lg bg-amber-500 text-white font-label-lg text-label-lg font-bold hover:bg-amber-600 transition-colors"
              >
                Activar Modo Demo
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
            {/* LEFT PANEL: Editor */}
            <div className="lg:col-span-7 flex flex-col gap-space-lg">
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-space-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold">
                    Preset Test Scenarios (Demo)
                  </span>
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    {appMode === 'demo'
                      ? 'Simulación activa'
                      : 'Deshabilitado en Modo Real'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-space-sm">
                  {Object.entries(PRESET_SCENARIOS).map(([key, sc]) => {
                    const active = scenarioKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleSelectScenario(key)}
                        className={`flex items-center gap-2 px-space-md py-2 rounded-lg font-label-lg text-label-lg transition-all ${
                          active
                            ? 'bg-primary-fixed text-on-primary-fixed-variant shadow-sm ring-2 ring-primary-container font-semibold'
                            : 'bg-surface-container-low hover:bg-surface-container text-on-surface'
                        }`}
                      >
                        <span className="material-symbols-outlined text-title-md">
                          {sc.icon}
                        </span>
                        <span>{sc.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${sc.badgeClass}`}
                        >
                          {sc.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Endpoint Bar (sin secreto en el cliente) */}
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-space-sm">
                <span className="px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface font-title-md text-title-md text-center font-bold tracking-wider">
                  {appMode === 'demo' ? 'DEMO' : 'PENDIENTE'}
                </span>
                <div className="flex-1 flex items-center justify-between bg-surface-container-low px-space-md py-1.5 rounded-lg min-w-0">
                  <span className="font-body-md text-body-md text-on-surface font-mono truncate select-all">
                    {appMode === 'demo'
                      ? 'demo://local-webhook-simulator'
                      : `${API_BASE_URL}/webhooks/tickets (no implementado)`}
                  </span>
                </div>
                <span className="px-space-md py-2 rounded-lg bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm font-mono">
                  Sin secreto en cliente
                </span>
              </div>

              {/* Dark JSON Editor */}
              <div className="rounded-xl overflow-hidden shadow-md flex flex-col bg-[#161619] text-[#E4E1E6]">
                <div className="bg-[#1f1f23] px-space-md py-space-sm flex items-center justify-between">
                  <div className="flex items-center gap-space-sm">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-full bg-[#FF5F56]" />
                      <span className="w-3 h-3 rounded-full bg-[#FFBD2E]" />
                      <span className="w-3 h-3 rounded-full bg-[#27C93F]" />
                    </div>
                    <div className="flex items-center gap-1.5 px-space-sm py-1 bg-[#28282e] rounded-md text-[12px] font-mono text-white ml-2">
                      <span className="material-symbols-outlined text-[14px] text-primary-container">
                        data_object
                      </span>
                      <span>payload.json</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-space-xs">
                    <button
                      type="button"
                      onClick={handleFormatJson}
                      className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-[#2e2e36] text-[12px] text-neutral-300 font-label-sm"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        cleaning_services
                      </span>
                      <span>Format JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(jsonText)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-[#2e2e36] text-[12px] text-neutral-300 font-label-sm"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        content_copy
                      </span>
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                <div className="flex font-mono text-[13px] leading-relaxed p-space-md">
                  <div className="select-none text-neutral-600 text-right pr-space-md flex flex-col">
                    {Array.from({ length: lineCount }).map((_, idx) => (
                      <span key={idx}>{String(idx + 1).padStart(2, '0')}</span>
                    ))}
                  </div>
                  <textarea
                    value={jsonText}
                    onChange={(e) => setJsonText(e.target.value)}
                    rows={Math.max(12, lineCount)}
                    spellCheck={false}
                    className="flex-1 bg-transparent text-[#86efac] font-mono text-[13px] leading-relaxed focus:outline-none resize-y"
                  />
                </div>

                {jsonError && (
                  <div className="bg-error text-on-error px-space-md py-1.5 text-label-md font-semibold">
                    {jsonError}
                  </div>
                )}

                <div className="bg-[#19191d] px-space-md py-1.5 flex items-center justify-between text-[11px] text-neutral-400 font-mono">
                  <span>UTF-8 • JSON • {jsonText.length} Bytes</span>
                  <span className="text-emerald-400">
                    Idempotency Key: event_id
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-space-md">
                <button
                  type="button"
                  disabled={dispatching || appMode === 'real'}
                  onClick={() => void handleTriggerWebhook()}
                  className="flex items-center gap-2 px-space-xl py-3 rounded-lg bg-primary-container text-on-primary-container font-headline-sm text-title-md hover:bg-primary transition-all shadow-md active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-title-lg">
                    {dispatching ? 'sync' : 'send'}
                  </span>
                  <span>
                    {appMode === 'real'
                      ? 'Disponible solo en Modo Demo'
                      : dispatching
                        ? 'Simulando...'
                        : 'Simulate Webhook Event (Demo)'}
                  </span>
                </button>
              </div>
            </div>

            {/* RIGHT PANEL: Live Response Inspector */}
            <div className="lg:col-span-5 flex flex-col gap-space-md">
              <div className="bg-surface-container-lowest rounded-xl shadow-md p-space-lg flex flex-col gap-space-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-primary text-headline-sm">
                      sensors
                    </span>
                    <h2 className="font-title-lg text-title-lg text-on-surface tracking-tight">
                      Simulator Inspector
                    </h2>
                  </div>
                  <span className="px-2 py-0.5 bg-surface-container rounded font-mono text-[11px] text-on-surface-variant">
                    {appMode === 'real'
                      ? 'MODO REAL: INACTIVO'
                      : lastResponse
                        ? 'DEMO: SIMULADO'
                        : 'DEMO: LISTO'}
                  </span>
                </div>

                <div className="flex flex-col gap-space-xs">
                  <span className="font-label-sm text-label-sm uppercase font-semibold text-on-surface-variant tracking-wider">
                    Inspector Output
                  </span>
                  <pre className="bg-[#161619] text-[#86efac] rounded-xl p-space-md font-mono text-[12px] leading-relaxed overflow-x-auto">
                    {JSON.stringify(
                      appMode === 'real'
                        ? {
                            status: 'not_implemented',
                            reason:
                              'Webhook ingestion endpoint and server-side signature verification are pending implementation.',
                            demo_available: true,
                          }
                        : lastResponse?.rawBody || {
                            mode: 'demo_simulation',
                            status: 'ready_to_simulate',
                          },
                      null,
                      2,
                    )}
                  </pre>
                </div>

                <div className="flex flex-col gap-space-sm">
                  <Link
                    href={
                      lastResponse && appMode === 'demo'
                        ? `/tickets?selected=${lastResponse.ticketCode}`
                        : '/tickets'
                    }
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-label-lg text-label-lg transition-colors font-semibold"
                  >
                    <span className="material-symbols-outlined text-title-md">
                      inbox
                    </span>
                    <span>View in Tickets Inbox</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SubmitPage() {
  return (
    <Suspense
      fallback={<div className="py-space-lg">Loading simulator...</div>}
    >
      <SubmitAndWebhookContent />
    </Suspense>
  );
}
