'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useOps } from '@/context/OpsContext';
import { computeTicketSlaView } from '@/lib/sla';
import { TicketCategory, TicketPriority, TicketStatus } from '@/types/ops';

function getSlaPillClasses(badgeTone: string, pulseWhenUrgent = false): string {
  switch (badgeTone) {
    case 'resolved':
      return 'bg-emerald-100 text-emerald-800';
    case 'responded':
      return 'bg-tertiary-fixed text-on-tertiary-fixed-variant';
    case 'overdue':
    case 'urgent':
      return `bg-error-container text-on-error-container ${pulseWhenUrgent ? 'animate-pulse' : ''}`;
    case 'running':
      return 'bg-primary-fixed text-on-primary-fixed-variant';
    default:
      return 'bg-surface-container-high text-on-surface-variant';
  }
}

function getSlaIcon(status: string): string {
  switch (status) {
    case 'RESOLVED':
      return 'check_circle';
    case 'RESPONDED':
      return 'mark_chat_read';
    case 'UNCONFIGURED':
      return 'schedule';
    case 'OVERDUE':
      return 'warning';
    default:
      return 'timer';
  }
}

function TicketsInboxContent() {
  const searchParams = useSearchParams();
  const {
    appMode,
    connection,
    nowMs,
    tickets,
    ticketsLoading,
    ticketsError,
    refreshTickets,
    isTicketPending,
    globalSearch,
    replyToTicket,
    changeTicketStatus,
  } = useOps();

  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TicketPriority>(
    'ALL',
  );
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | TicketCategory>(
    'ALL',
  );
  const [localFilter, setLocalFilter] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>(
    searchParams.get('selected') || tickets[0]?.code || '',
  );
  const [replyText, setReplyText] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<
    (() => Promise<void>) | null
  >(null);

  useEffect(() => {
    const qSelected = searchParams.get('selected');
    if (qSelected) {
      setSelectedCode(qSelected);
    }
  }, [searchParams]);

  const filteredTickets = useMemo(() => {
    const query = `${globalSearch} ${localFilter}`.trim().toLowerCase();
    return tickets.filter((tk) => {
      if (statusFilter !== 'ALL' && tk.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && tk.priority !== priorityFilter)
        return false;
      if (categoryFilter !== 'ALL' && tk.category !== categoryFilter)
        return false;
      if (query) {
        const hay =
          `${tk.code} ${tk.title} ${tk.merchantName} ${tk.category} ${tk.assignedAgentName ?? ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [
    tickets,
    statusFilter,
    priorityFilter,
    categoryFilter,
    globalSearch,
    localFilter,
  ]);

  const activeTicket =
    filteredTickets.find((t) => t.code === selectedCode) || filteredTickets[0];

  const activeTicketPending = activeTicket
    ? isTicketPending(activeTicket.id)
    : false;

  const counts = useMemo(
    () => ({
      ALL: tickets.length,
      NEW: tickets.filter((t) => t.status === 'NEW').length,
      ASSIGNED: tickets.filter((t) => t.status === 'ASSIGNED').length,
      ESCALATED: tickets.filter((t) => t.status === 'ESCALATED').length,
      RESOLVED: tickets.filter((t) => t.status === 'RESOLVED').length,
    }),
    [tickets],
  );

  const executeTicketAction = async (fn: () => Promise<void>) => {
    setActionError(null);
    setLastFailedAction(null);
    try {
      await fn();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo completar la operación.';
      setActionError(msg);
      setLastFailedAction(() => fn);
    }
  };

  const handleUseDraftAndSend = async () => {
    if (!activeTicket || !activeTicket.aiSuggestedReply) return;
    const ticketId = activeTicket.id;
    const draft = activeTicket.aiSuggestedReply;
    await executeTicketAction(async () => {
      await replyToTicket(ticketId, draft, false);
    });
  };

  const handleEditDraft = () => {
    if (!activeTicket || !activeTicket.aiSuggestedReply) return;
    setReplyText(activeTicket.aiSuggestedReply);
  };

  const handleSendReply = async (closeAfter: boolean) => {
    if (!activeTicket || !replyText.trim()) return;
    const ticketId = activeTicket.id;
    const textToSend = replyText;
    await executeTicketAction(async () => {
      await replyToTicket(ticketId, textToSend, closeAfter);
      setReplyText('');
    });
  };

  const handleChangeStatus = async (nextStatus: TicketStatus) => {
    if (!activeTicket) return;
    const ticketId = activeTicket.id;
    await executeTicketAction(async () => {
      await changeTicketStatus(ticketId, nextStatus);
    });
  };

  const isHealthyReal =
    appMode === 'real' &&
    connection.checked &&
    connection.api === 'online' &&
    connection.database === 'online';

  return (
    <div className="flex flex-col w-full pb-8">
      {/* Top Breadcrumb & Status Navigation Header */}
      <div className="flex flex-col gap-space-sm pt-space-md pb-space-md">
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          <div className="flex items-center gap-space-xs font-title-md text-title-md">
            <span className="text-on-surface-variant flex items-center gap-1">
              <span className="material-symbols-outlined text-title-md">
                support_agent
              </span>
              Helpdesk
            </span>
            <span className="text-on-surface-variant">/</span>
            <span className="text-on-surface font-headline-sm text-headline-sm">
              Tickets Inbox
            </span>
            <span className="text-on-surface-variant">/</span>
            <span className="font-label-md text-label-md px-space-sm py-0.5 rounded-full bg-surface-container-high text-on-surface">
              {statusFilter === 'ALL' ? 'All' : statusFilter}
            </span>
          </div>

          <div className="flex items-center gap-space-xs px-space-sm py-1 rounded-full bg-surface-container-lowest shadow-sm text-on-surface font-label-sm text-label-sm">
            <span
              className={`inline-flex rounded-full h-2 w-2 ${
                appMode === 'demo'
                  ? 'bg-amber-500'
                  : isHealthyReal
                    ? 'bg-emerald-500'
                    : 'bg-error'
              }`}
            />
            <span>
              {appMode === 'demo'
                ? 'Modo Demo'
                : isHealthyReal
                  ? 'PostgreSQL conectado'
                  : 'Conexión degradada'}
            </span>
            <span className="text-on-surface-variant">|</span>
            <span>Escalamiento automático: Pendiente</span>
            {appMode === 'real' && (
              <button
                type="button"
                onClick={() => void refreshTickets()}
                className="ml-1 text-primary font-semibold hover:underline"
              >
                Actualizar
              </button>
            )}
          </div>
        </div>

        {(ticketsError || actionError) && (
          <div className="p-space-sm rounded-xl bg-error-container text-on-error-container flex flex-wrap items-center justify-between gap-space-sm font-body-sm text-body-sm">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-error">
                error
              </span>
              <span>{actionError || ticketsError}</span>
            </div>
            <div className="flex items-center gap-2">
              {actionError && lastFailedAction && (
                <button
                  type="button"
                  onClick={() => void lastFailedAction()}
                  className="px-3 py-1 rounded-lg bg-error text-on-error font-label-sm text-label-sm font-semibold"
                >
                  Reintentar acción
                </button>
              )}
              {ticketsError && (
                <button
                  type="button"
                  onClick={() => void refreshTickets()}
                  className="px-3 py-1 rounded-lg bg-error text-on-error font-label-sm text-label-sm font-semibold"
                >
                  Reintentar carga
                </button>
              )}
              {actionError && (
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setLastFailedAction(null);
                  }}
                  className="px-2 py-1 rounded-lg hover:bg-black/5 font-label-sm text-label-sm"
                >
                  Cerrar
                </button>
              )}
            </div>
          </div>
        )}

        {/* Filter Bar & Segment Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-space-md bg-surface-container-lowest p-space-sm rounded-xl shadow-sm">
          <div className="flex items-center gap-space-xs overflow-x-auto no-scrollbar">
            {(['ALL', 'NEW', 'ASSIGNED', 'ESCALATED', 'RESOLVED'] as const).map(
              (tab) => {
                const isSelected = statusFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-space-md py-1.5 rounded-lg font-label-lg text-label-lg transition-colors flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-primary-container text-on-primary-container shadow-sm font-bold'
                        : 'text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    <span>
                      {tab === 'ALL'
                        ? 'All'
                        : tab.charAt(0) + tab.slice(1).toLowerCase()}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-label-sm text-label-sm tabular-nums ${
                        isSelected
                          ? 'bg-white/25 text-on-primary-container font-bold'
                          : tab === 'ESCALATED'
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {counts[tab]}
                    </span>
                  </button>
                );
              },
            )}
          </div>

          <div className="flex items-center gap-space-sm flex-wrap">
            <div className="relative">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-title-md text-on-surface-variant">
                filter_list
              </span>
              <input
                type="text"
                value={localFilter}
                onChange={(e) => setLocalFilter(e.target.value)}
                placeholder="Filter tickets..."
                className="pl-8 pr-3 py-1.5 bg-surface-container-low rounded-lg text-body-sm font-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:bg-surface-container-lowest focus:ring-1 focus:ring-primary w-40 transition-all"
              />
            </div>

            <select
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as 'ALL' | TicketPriority)
              }
              className="px-space-sm py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md focus:outline-none cursor-pointer"
            >
              <option value="ALL">Priority: All</option>
              <option value="CRITICAL">Priority: Critical</option>
              <option value="HIGH">Priority: High</option>
              <option value="MEDIUM">Priority: Medium</option>
              <option value="LOW">Priority: Low</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'ALL' | TicketCategory)
              }
              className="px-space-sm py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md focus:outline-none cursor-pointer"
            >
              <option value="ALL">Area: All Categories</option>
              <option value="PAYMENTS">Payments</option>
              <option value="LOGISTICS">Logistics</option>
              <option value="APP_BUG">App Bug / POS</option>
              <option value="FRAUD">Fraud</option>
              <option value="GENERAL">General</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Split-Pane Workspace */}
      {ticketsLoading && tickets.length === 0 ? (
        <div className="p-space-xl rounded-xl bg-surface-container-lowest shadow-sm text-center text-on-surface-variant">
          Cargando tickets desde PostgreSQL...
        </div>
      ) : filteredTickets.length === 0 ? (
        <div className="p-space-xl rounded-xl bg-surface-container-lowest shadow-sm flex flex-col items-center gap-space-sm text-center">
          <span className="material-symbols-outlined text-headline-lg text-on-surface-variant">
            inbox
          </span>
          <p className="font-title-md text-title-md text-on-surface">
            No hay tickets que coincidan con la vista actual
          </p>
          <p className="font-body-sm text-body-sm text-on-surface-variant max-w-md">
            {tickets.length === 0
              ? 'La bandeja está vacía. Crea un ticket desde el formulario web para persistirlo en PostgreSQL.'
              : 'Prueba limpiando los filtros activos de estado, prioridad o búsqueda.'}
          </p>
          <Link
            href="/submit?tab=web"
            className="mt-1 px-space-md py-2 rounded-lg bg-primary-container text-on-primary-container font-label-lg text-label-lg font-semibold"
          >
            Crear nuevo ticket
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-12 gap-space-md items-start w-full">
          {/* LEFT PANEL: Ticket Stream */}
          <div className="col-span-12 xl:col-span-5 flex flex-col gap-space-sm">
            <div className="flex items-center justify-between px-space-xs">
              <span className="font-label-md text-label-md text-on-surface-variant flex items-center gap-1">
                <span className="material-symbols-outlined text-body-md text-primary">
                  priority_high
                </span>
                Showing {filteredTickets.length} operational tickets
              </span>
            </div>

            <div className="flex flex-col gap-space-sm">
              {filteredTickets.map((tk) => {
                const isSelected = activeTicket?.code === tk.code;
                const sla = computeTicketSlaView(tk, nowMs);

                return (
                  <div
                    key={tk.id}
                    onClick={() => {
                      setSelectedCode(tk.code);
                      setActionError(null);
                    }}
                    className={`relative p-space-md rounded-xl bg-surface-container-lowest transition-all cursor-pointer overflow-hidden ${
                      isSelected
                        ? 'shadow-md ring-2 ring-primary'
                        : 'shadow-sm hover:shadow-md'
                    }`}
                  >
                    {isSelected && (
                      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-primary" />
                    )}
                    <div className="flex items-center justify-between mb-space-xs pl-1">
                      <div className="flex items-center gap-space-xs">
                        <span
                          className={`font-label-md text-label-md font-bold tabular-nums ${
                            isSelected ? 'text-primary' : 'text-on-surface'
                          }`}
                        >
                          #{tk.code}
                        </span>
                        <span className="px-space-xs py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">
                            {tk.source === 'WEBHOOK' ? 'webhook' : 'language'}
                          </span>
                          {tk.source === 'WEBHOOK' ? 'Webhook' : 'Web'}
                        </span>
                      </div>

                      <div
                        className={`flex items-center gap-1 px-space-xs py-0.5 rounded-full font-label-sm text-label-sm ${getSlaPillClasses(
                          sla.badgeTone,
                          sla.isUrgent,
                        )}`}
                      >
                        <span className="material-symbols-outlined text-label-md">
                          {getSlaIcon(sla.status)}
                        </span>
                        <span className="tabular-nums font-bold">
                          {sla.label}
                        </span>
                      </div>
                    </div>

                    <h3 className="font-title-md text-title-md text-on-surface mb-1 pl-1 line-clamp-1 leading-snug">
                      {tk.title}
                    </h3>
                    <p className="font-body-sm text-body-sm text-on-surface-variant pl-1 line-clamp-2 mb-space-sm">
                      {tk.description}
                    </p>

                    <div className="flex items-center justify-between pt-space-xs pl-1 text-label-sm font-label-sm">
                      <div className="flex items-center gap-space-xs flex-wrap">
                        <span
                          className={`px-space-xs py-0.5 rounded font-bold tracking-tight ${
                            tk.priority === 'CRITICAL'
                              ? 'bg-error-container text-on-error-container'
                              : tk.priority === 'HIGH'
                                ? 'bg-primary-fixed text-on-primary-fixed-variant'
                                : 'bg-surface-container-highest text-on-surface-variant'
                          }`}
                        >
                          {tk.priority}
                        </span>
                        <span className="px-space-xs py-0.5 rounded bg-surface-container text-on-surface-variant">
                          {tk.category}
                        </span>
                        <span className="text-on-surface-variant truncate max-w-[130px]">
                          {tk.merchantName}
                        </span>
                      </div>
                      <span className="text-on-surface-variant tabular-nums">
                        {tk.createdAtLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT PANEL: Ticket Detail View */}
          {activeTicket && (
            <div className="col-span-12 xl:col-span-7 flex flex-col gap-space-md">
              {(() => {
                const activeSla = computeTicketSlaView(activeTicket, nowMs);
                const hasAiDraft =
                  activeTicket.aiClassified &&
                  Boolean(activeTicket.aiSuggestedReply);

                return (
                  <>
                    {/* Top Action Bar */}
                    <div className="p-space-md rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-space-sm">
                      <div className="flex flex-wrap items-center justify-between gap-space-sm">
                        <div className="flex items-center gap-space-sm flex-wrap">
                          <div className="flex items-center gap-1 text-primary font-bold font-title-md text-title-md">
                            <span className="tabular-nums">
                              #{activeTicket.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(
                                  activeTicket.code,
                                );
                                setCopiedId(true);
                                setTimeout(() => setCopiedId(false), 1200);
                              }}
                              className="p-1 hover:bg-surface-container rounded text-on-surface-variant"
                              title="Copy Ticket ID"
                            >
                              <span className="material-symbols-outlined text-label-md">
                                {copiedId ? 'check' : 'content_copy'}
                              </span>
                            </button>
                          </div>

                          <span className="px-space-sm py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-label-sm font-semibold">
                            {activeTicket.status}
                          </span>

                          <div
                            className={`flex items-center gap-1 px-space-sm py-0.5 rounded-full font-label-sm text-label-sm font-bold ${getSlaPillClasses(
                              activeSla.badgeTone,
                            )}`}
                          >
                            <span className="material-symbols-outlined text-label-md">
                              {getSlaIcon(activeSla.status)}
                            </span>
                            <span className="tabular-nums">
                              {activeSla.label}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-space-xs">
                          {activeTicket.status !== 'ESCALATED' &&
                            activeTicket.status !== 'RESOLVED' && (
                              <button
                                type="button"
                                disabled={activeTicketPending}
                                onClick={() =>
                                  void handleChangeStatus('ESCALATED')
                                }
                                className="flex items-center gap-1 px-space-sm py-1.5 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md hover:bg-surface-container-high transition-colors disabled:opacity-50"
                              >
                                <span className="material-symbols-outlined text-label-md text-primary">
                                  warning
                                </span>
                                <span>
                                  {activeTicketPending
                                    ? 'Guardando...'
                                    : 'Escalate'}
                                </span>
                              </button>
                            )}

                          {activeTicket.status !== 'RESOLVED' && (
                            <button
                              type="button"
                              disabled={activeTicketPending}
                              onClick={() =>
                                void handleChangeStatus('RESOLVED')
                              }
                              className="flex items-center gap-1.5 px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary-container font-label-md text-label-md hover:bg-primary transition-colors shadow-sm disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-label-md">
                                check_circle
                              </span>
                              <span>
                                {activeTicketPending
                                  ? 'Guardando...'
                                  : 'Resolve Ticket'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-surface-container-high pt-space-xs gap-space-sm">
                        <h2 className="font-headline-sm text-headline-sm text-on-surface truncate">
                          {activeTicket.title}
                        </h2>
                        <div className="flex items-center gap-space-xs text-label-sm font-label-sm text-on-surface-variant shrink-0">
                          <span>Assignee:</span>
                          <div className="flex items-center gap-1 px-2 py-1 rounded bg-surface-container text-on-surface font-medium">
                            <div className="w-4 h-4 rounded-full bg-tertiary-container text-on-tertiary-container flex items-center justify-center text-[10px]">
                              {activeTicket.assignedAgentInitials ?? '--'}
                            </div>
                            <span>
                              {activeTicket.assignedAgentName
                                ? `${activeTicket.assignedAgentName}${activeTicket.assignedAgentTier ? ` (${activeTicket.assignedAgentTier})` : ''}`
                                : 'Sin asignar'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Nested Split: Conversation Stream & Metadata Audit Sidebar */}
                    <div className="grid grid-cols-12 gap-space-md">
                      {/* Conversation & AI Copilot Workspace */}
                      <div className="col-span-12 lg:col-span-7 flex flex-col gap-space-md">
                        {activeTicket.messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`p-space-md rounded-xl shadow-sm flex flex-col gap-space-sm ${
                              msg.senderType === 'AGENT'
                                ? 'bg-tertiary-fixed/25 border border-tertiary-fixed'
                                : 'bg-surface-container-lowest'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-space-sm">
                                <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center font-title-md text-primary font-bold">
                                  {msg.senderName.slice(0, 2).toUpperCase()}
                                </div>
                                <div className="flex flex-col">
                                  <span className="font-title-md text-title-md text-on-surface">
                                    {msg.senderName}
                                  </span>
                                  {msg.senderRoleLabel && (
                                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                                      {msg.senderRoleLabel}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="font-label-sm text-label-sm text-on-surface-variant tabular-nums">
                                {msg.createdAt}
                              </span>
                            </div>

                            <p className="font-body-md text-body-md text-on-surface leading-relaxed">
                              {msg.body}
                            </p>

                            {msg.payloadSnapshot && (
                              <div className="rounded-lg bg-surface-container-high p-space-sm">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-1">
                                    <span className="material-symbols-outlined text-label-md">
                                      data_object
                                    </span>
                                    Payload Snapshot (Webhook Telemetry)
                                  </span>
                                </div>
                                <pre className="font-mono text-label-sm text-on-surface overflow-x-auto p-space-xs bg-surface-container-lowest rounded">
                                  <code>
                                    {JSON.stringify(
                                      msg.payloadSnapshot,
                                      null,
                                      2,
                                    )}
                                  </code>
                                </pre>
                              </div>
                            )}
                          </div>
                        ))}

                        {/* AI Copilot Suggested Reply Box */}
                        <div className="relative p-space-md rounded-xl bg-primary-fixed/30 shadow-sm overflow-hidden ring-1 ring-primary-container">
                          <div className="flex items-center justify-between mb-space-xs flex-wrap gap-1">
                            <div className="flex items-center gap-1.5 text-primary font-bold font-title-md text-title-md">
                              <span className="material-symbols-outlined text-title-lg">
                                auto_awesome
                              </span>
                              <span>AI Copilot Draft</span>
                              {hasAiDraft &&
                                activeTicket.aiConfidence !== null && (
                                  <span className="px-space-xs py-0.5 rounded-full bg-primary-container text-on-primary-container font-label-sm text-label-sm font-semibold">
                                    {(activeTicket.aiConfidence * 100).toFixed(
                                      0,
                                    )}
                                    % Confidence
                                  </span>
                                )}
                            </div>
                            <span className="font-label-sm text-label-sm text-on-surface-variant">
                              {hasAiDraft
                                ? 'Sugerencia disponible'
                                : 'Clasificación IA pendiente'}
                            </span>
                          </div>

                          <div className="p-space-sm rounded-lg bg-surface-container-lowest shadow-sm mb-space-sm">
                            <p className="font-body-sm text-body-sm text-on-surface leading-relaxed">
                              {hasAiDraft
                                ? activeTicket.aiSuggestedReply
                                : 'Este ticket aún no cuenta con clasificación automática ni borrador sugerido (el worker de IA corresponde a una etapa posterior).'}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-space-xs flex-wrap">
                            <div className="flex items-center gap-space-xs">
                              <button
                                type="button"
                                disabled={
                                  !hasAiDraft ||
                                  activeTicketPending ||
                                  activeTicket.status === 'RESOLVED'
                                }
                                onClick={() => void handleUseDraftAndSend()}
                                className="flex items-center gap-1 px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary-container font-label-md text-label-md hover:bg-primary transition-colors shadow-sm disabled:opacity-40"
                              >
                                <span className="material-symbols-outlined text-label-md">
                                  send
                                </span>
                                <span>Use Draft &amp; Send</span>
                              </button>
                              <button
                                type="button"
                                disabled={
                                  !hasAiDraft ||
                                  activeTicket.status === 'RESOLVED'
                                }
                                onClick={handleEditDraft}
                                className="flex items-center gap-1 px-space-sm py-1.5 rounded-lg bg-surface-container-lowest text-on-surface hover:bg-surface-container font-label-md text-label-md transition-colors disabled:opacity-40"
                              >
                                <span className="material-symbols-outlined text-label-md">
                                  edit
                                </span>
                                <span>Edit &amp; Refine</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Quick Response Editor */}
                        <div className="p-space-md rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-space-xs">
                          <div className="flex items-center justify-between text-label-sm font-label-sm text-on-surface-variant">
                            <span>Reply to {activeTicket.merchantName}</span>
                            <span>
                              {activeTicket.status === 'RESOLVED'
                                ? 'Ticket resuelto (cerrado)'
                                : activeTicket.firstRespondedAt
                                  ? 'Primera atención ya registrada'
                                  : 'La primera respuesta registra firstRespondedAt'}
                            </span>
                          </div>
                          {activeTicket.status === 'RESOLVED' ? (
                            <div className="p-space-sm rounded-lg bg-surface-container-low text-on-surface-variant font-body-sm text-body-sm">
                              Este ticket se encuentra en estado terminal{' '}
                              <strong>RESOLVED</strong> y no admite nuevos
                              mensajes ni reapertura.
                            </div>
                          ) : (
                            <>
                              <textarea
                                rows={3}
                                disabled={activeTicketPending}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Escribe la respuesta operativa..."
                                className="w-full p-space-sm bg-surface-container-low rounded-lg text-body-sm font-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:bg-surface-container-lowest focus:ring-1 focus:ring-primary resize-none disabled:opacity-60"
                              />
                              <div className="flex items-center justify-end gap-space-xs pt-space-xs">
                                <button
                                  type="button"
                                  disabled={
                                    activeTicketPending || !replyText.trim()
                                  }
                                  onClick={() => void handleSendReply(false)}
                                  className="px-space-md py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-label-md transition-colors disabled:opacity-40"
                                >
                                  {activeTicketPending
                                    ? 'Enviando...'
                                    : 'Send Reply'}
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    activeTicketPending || !replyText.trim()
                                  }
                                  onClick={() => void handleSendReply(true)}
                                  className="px-space-md py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors shadow-sm disabled:opacity-40"
                                >
                                  {activeTicketPending
                                    ? 'Enviando...'
                                    : 'Send & Close'}
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Right Sub-Sidebar: Attributes & Automated Audit Log */}
                      <div className="col-span-12 lg:col-span-5 flex flex-col gap-space-md">
                        <div className="p-space-md rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-space-sm">
                          <h4 className="font-title-md text-title-md text-on-surface flex items-center justify-between">
                            <span>Ticket Attributes</span>
                            <span className="material-symbols-outlined text-title-md text-on-surface-variant">
                              tune
                            </span>
                          </h4>
                          <div className="flex flex-col gap-space-xs text-body-sm font-body-sm">
                            <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                              <span className="text-on-surface-variant">
                                Merchant:
                              </span>
                              <span className="font-medium text-on-surface text-right">
                                {activeTicket.merchantName}
                              </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                              <span className="text-on-surface-variant">
                                Priority:
                              </span>
                              <span className="px-2 py-0.5 rounded bg-error-container text-on-error-container font-bold font-label-sm text-label-sm">
                                {activeTicket.priority}
                              </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                              <span className="text-on-surface-variant">
                                Category:
                              </span>
                              <span className="font-medium text-on-surface">
                                {activeTicket.category}
                              </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                              <span className="text-on-surface-variant">
                                Estado SLA:
                              </span>
                              <span className="font-medium text-on-surface">
                                {activeSla.label}
                              </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                              <span className="text-on-surface-variant">
                                Primera atención:
                              </span>
                              <span className="font-mono text-label-sm text-on-surface">
                                {activeTicket.firstRespondedAt
                                  ? `${activeTicket.firstRespondedAt.slice(11, 19)} UTC`
                                  : 'Pendiente'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                              <span className="text-on-surface-variant">
                                Account Manager:
                              </span>
                              <span className="font-medium text-on-surface">
                                {activeTicket.accountManager ?? 'Sin asignar'}
                              </span>
                            </div>
                            {activeTicket.webhookEndpoint && (
                              <div className="flex flex-col gap-1 py-1">
                                <span className="text-on-surface-variant text-label-sm">
                                  Webhook Source:
                                </span>
                                <code className="px-2 py-1 rounded bg-surface-container font-mono text-[11px] text-on-surface break-all">
                                  {activeTicket.webhookEndpoint}
                                </code>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Automated Events Timeline */}
                        <div className="p-space-md rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-space-sm">
                          <div className="flex items-center justify-between">
                            <h4 className="font-title-md text-title-md text-on-surface flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-title-md text-tertiary">
                                history
                              </span>
                              <span>Audit Log</span>
                            </h4>
                            <span className="font-label-sm text-label-sm text-on-surface-variant tabular-nums">
                              {activeTicket.timelineEvents.length} events
                            </span>
                          </div>

                          <div className="relative pl-6 flex flex-col gap-space-md before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface-container-highest">
                            {activeTicket.timelineEvents.map((ev) => {
                              const dotClass =
                                ev.colorTone === 'primary'
                                  ? 'bg-primary-container'
                                  : ev.colorTone === 'error'
                                    ? 'bg-error'
                                    : ev.colorTone === 'secondary'
                                      ? 'bg-secondary'
                                      : 'bg-tertiary-container';
                              return (
                                <div
                                  key={ev.id}
                                  className="relative flex flex-col"
                                >
                                  <span
                                    className={`absolute -left-6 top-1 w-3.5 h-3.5 rounded-full ${dotClass} ring-4 ring-surface-container-lowest`}
                                  />
                                  <span className="font-title-md text-label-lg text-on-surface leading-tight">
                                    {ev.title}
                                  </span>
                                  <span className="font-label-sm text-label-sm text-on-surface-variant tabular-nums">
                                    {ev.subtitle}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TicketsPage() {
  return (
    <Suspense fallback={<div className="py-space-lg">Loading inbox...</div>}>
      <TicketsInboxContent />
    </Suspense>
  );
}
