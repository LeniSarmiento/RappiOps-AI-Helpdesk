'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useOps } from '@/context/OpsContext';
import { computeTicketSlaView } from '@/lib/sla';

const DEMO_WEEKLY_DATA = [
  { day: 'Mon', tickets: 136, breaches: 12, tPct: 68, bPct: 6 },
  { day: 'Tue', tickets: 164, breaches: 18, tPct: 82, bPct: 9 },
  { day: 'Wed', tickets: 148, breaches: 10, tPct: 74, bPct: 5 },
  { day: 'Thu', tickets: 182, breaches: 22, tPct: 91, bPct: 11 },
  { day: 'Fri', tickets: 172, breaches: 14, tPct: 86, bPct: 7 },
  { day: 'Sat', tickets: 108, breaches: 8, tPct: 54, bPct: 4 },
  { day: 'Sun', tickets: 126, breaches: 6, tPct: 63, bPct: 3 },
];

function getSlaBadgeClasses(badgeTone: string): string {
  switch (badgeTone) {
    case 'resolved':
      return 'bg-emerald-100 text-emerald-800';
    case 'responded':
      return 'bg-tertiary-fixed text-on-tertiary-fixed-variant';
    case 'overdue':
    case 'urgent':
      return 'bg-error-container text-on-error-container';
    case 'running':
      return 'bg-primary-fixed text-on-primary-fixed-variant';
    default:
      return 'bg-surface-container text-on-surface-variant';
  }
}

export default function DashboardPage() {
  const {
    appMode,
    nowMs,
    tickets,
    ticketsLoading,
    ticketsError,
    refreshTickets,
    jobLogs,
  } = useOps();

  const openTickets = useMemo(
    () => tickets.filter((t) => t.status !== 'RESOLVED'),
    [tickets],
  );

  const ticketsWithConfiguredSla = useMemo(
    () => tickets.filter((t) => t.slaDeadline !== null || t.slaBreached),
    [tickets],
  );

  const breachedCount = useMemo(
    () => ticketsWithConfiguredSla.filter((t) => t.slaBreached).length,
    [ticketsWithConfiguredSla],
  );

  const slaComplianceLabel = useMemo(() => {
    if (ticketsWithConfiguredSla.length === 0) {
      return appMode === 'demo' ? '98.0%' : 'Sin SLA';
    }
    const pct =
      ((ticketsWithConfiguredSla.length - breachedCount) /
        ticketsWithConfiguredSla.length) *
      100;
    return `${pct.toFixed(1)}%`;
  }, [appMode, breachedCount, ticketsWithConfiguredSla.length]);

  const avgFirstResponseLabel = useMemo(() => {
    const responded = tickets.filter((t) => t.firstRespondedAt !== null);
    if (responded.length === 0) {
      return appMode === 'demo' ? '14m' : '—';
    }
    const totalMins = responded.reduce((acc, tk) => {
      const diffMs = Math.max(
        0,
        Date.parse(tk.firstRespondedAt!) - Date.parse(tk.createdAt),
      );
      return acc + diffMs / 60_000;
    }, 0);
    const avgMins = Math.round(totalMins / responded.length);
    return avgMins < 1 ? '<1m' : `${avgMins}m`;
  }, [appMode, tickets]);

  const aiRoutedCount = useMemo(() => {
    const classified = tickets.filter((t) => t.aiClassified).length;
    return appMode === 'demo' ? 121 + classified : classified;
  }, [appMode, tickets]);

  const urgentAlerts = useMemo(() => {
    return openTickets
      .map((tk) => ({ tk, sla: computeTicketSlaView(tk, nowMs) }))
      .filter(
        ({ tk, sla }) =>
          tk.priority === 'CRITICAL' ||
          tk.status === 'ESCALATED' ||
          sla.isUrgent,
      )
      .sort((a, b) => {
        const aRank =
          a.sla.secondsLeft !== null
            ? a.sla.secondsLeft
            : Number.POSITIVE_INFINITY;
        const bRank =
          b.sla.secondsLeft !== null
            ? b.sla.secondsLeft
            : Number.POSITIVE_INFINITY;
        if (aRank !== bRank) {
          return aRank - bRank;
        }
        return Date.parse(b.tk.createdAt) - Date.parse(a.tk.createdAt);
      })
      .slice(0, 3);
  }, [nowMs, openTickets]);

  return (
    <div className="flex flex-col w-full py-space-lg">
      {appMode === 'real' && ticketsError && (
        <div className="mb-space-md p-space-md rounded-xl bg-error-container text-on-error-container flex flex-wrap items-center justify-between gap-space-sm">
          <div className="flex items-center gap-2 font-body-sm text-body-sm">
            <span className="material-symbols-outlined text-error">error</span>
            <span>{ticketsError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshTickets()}
            className="px-space-md py-1.5 rounded-lg bg-error text-on-error font-label-md text-label-md font-semibold hover:opacity-90 transition-opacity"
          >
            Reintentar conexión
          </button>
        </div>
      )}

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between gap-space-md hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Open Tickets
            </span>
            <div className="w-8 h-8 rounded-lg bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center">
              <span className="material-symbols-outlined text-title-md">
                confirmation_number
              </span>
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-space-sm">
            <span className="font-headline-lg text-headline-lg text-on-surface tabular-nums">
              {openTickets.length}
            </span>
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm tabular-nums">
              {appMode === 'demo' ? 'Simulado' : `${tickets.length} total`}
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between gap-space-md hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              SLA Compliance
            </span>
            <div className="w-8 h-8 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed-variant flex items-center justify-center">
              <span className="material-symbols-outlined text-title-md">
                verified
              </span>
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-space-sm">
            <span className="font-headline-lg text-headline-lg text-on-surface tabular-nums">
              {slaComplianceLabel}
            </span>
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm tabular-nums">
              {ticketsWithConfiguredSla.length > 0
                ? `${ticketsWithConfiguredSla.length} con SLA`
                : 'Políticas pendientes'}
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between gap-space-md hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Avg First Response
            </span>
            <div className="w-8 h-8 rounded-lg bg-secondary-container text-on-secondary-container flex items-center justify-center">
              <span className="material-symbols-outlined text-title-md">
                timer
              </span>
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-space-sm">
            <span className="font-headline-lg text-headline-lg text-on-surface tabular-nums">
              {avgFirstResponseLabel}
            </span>
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm tabular-nums">
              {
                tickets.filter((t) => t.firstRespondedAt !== null).length
              }{' '}
              atendidos
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between gap-space-md hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              AI Auto-Routed
            </span>
            <div className="w-8 h-8 rounded-lg bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center">
              <span className="material-symbols-outlined icon-filled text-title-md">
                auto_awesome
              </span>
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-space-sm">
            <span className="font-headline-lg text-headline-lg text-on-surface tabular-nums">
              {aiRoutedCount}
            </span>
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm tabular-nums">
              {appMode === 'demo'
                ? `+${jobLogs.length} demo jobs`
                : 'Workers pendientes'}
            </span>
          </div>
        </div>
      </div>

      {/* Middle Row: Bar Chart + Priority Escalation Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg mt-space-lg">
        <div className="lg:col-span-8 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm mb-space-lg">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                Tickets Volume vs. SLA Breaches (Last 7 Days)
              </h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-space-xs">
                {appMode === 'demo'
                  ? 'Serie ilustrativa de demostración'
                  : 'Métricas históricas agregadas pendientes; usa la tabla inferior para ver datos reales'}
              </p>
            </div>
            <div className="flex items-center gap-space-md">
              <div className="flex items-center gap-space-xs">
                <span className="w-2.5 h-2.5 rounded-full bg-primary-container" />
                <span className="font-label-md text-label-md text-on-surface-variant">
                  Ticket Volume
                </span>
              </div>
              <div className="flex items-center gap-space-xs">
                <span className="w-2.5 h-2.5 rounded-full bg-surface-container-highest" />
                <span className="font-label-md text-label-md text-on-surface-variant">
                  SLA Breaches
                </span>
              </div>
            </div>
          </div>

          <div className="relative w-full h-64 flex flex-col justify-end">
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
              {[200, 150, 100, 50, 0].map((val) => (
                <div
                  key={val}
                  className="flex items-center gap-space-sm w-full"
                >
                  <span className="font-label-sm text-label-sm text-on-surface-variant tabular-nums w-7 text-right">
                    {val}
                  </span>
                  <div className="flex-1 h-px bg-surface-container-high" />
                </div>
              ))}
            </div>
            <div className="relative z-10 flex items-end justify-between gap-space-sm pl-9 pr-space-sm h-full pt-2 pb-6">
              {DEMO_WEEKLY_DATA.map((item) => (
                <div
                  key={item.day}
                  className="flex-1 flex flex-col items-center h-full justify-end group"
                >
                  <div className="w-full max-w-[44px] flex items-end justify-center gap-1 h-full">
                    <div
                      className="w-1/2 bg-primary-container rounded-t-md transition-all duration-300 group-hover:bg-primary"
                      style={{
                        height: appMode === 'demo' ? `${item.tPct}%` : '4%',
                      }}
                    />
                    <div
                      className="w-1/2 bg-surface-container-highest rounded-t-md transition-all duration-300 group-hover:bg-secondary-fixed-dim"
                      style={{
                        height: appMode === 'demo' ? `${item.bPct}%` : '2%',
                      }}
                    />
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant mt-space-sm">
                    {item.day}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Priority & Escalation Alerts */}
        <div className="lg:col-span-4 bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-space-md">
            <div className="flex items-center gap-space-xs">
              <span className="material-symbols-outlined icon-filled text-primary-container text-title-lg">
                warning
              </span>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                Priority &amp; Escalation Alerts
              </h2>
            </div>
            <span className="px-space-sm py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm tabular-nums">
              {urgentAlerts.length} Urgent
            </span>
          </div>

          {urgentAlerts.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-space-md rounded-lg bg-surface-container-low text-on-surface-variant font-body-sm text-body-sm text-center">
              No hay alertas críticas ni tickets con SLA vencido en este
              momento.
            </div>
          ) : (
            <div className="flex flex-col gap-space-sm">
              {urgentAlerts.map(({ tk, sla }) => (
                <Link
                  key={tk.id}
                  href={`/tickets?selected=${tk.code}`}
                  className="p-space-md rounded-lg bg-surface-container-low hover:bg-surface-container transition-colors flex flex-col gap-space-xs cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-space-sm">
                    <span className="font-label-sm text-label-sm text-on-surface-variant tabular-nums font-semibold">
                      #{tk.code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full font-label-sm text-label-sm tabular-nums ${getSlaBadgeClasses(
                        sla.badgeTone,
                      )}`}
                    >
                      {sla.label}
                    </span>
                  </div>
                  <p className="font-title-md text-title-md text-on-surface truncate">
                    {tk.merchantName} — {tk.title}
                  </p>
                  <div className="flex items-center justify-between mt-space-xs">
                    <span className="px-space-sm py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-label-sm text-label-sm">
                      {tk.priority}
                    </span>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      {tk.category}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Table: Recent Operational Tickets */}
      <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm mt-space-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm mb-space-md">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Recent Operational Tickets
            </h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-space-xs">
              {appMode === 'real'
                ? 'Tickets persistidos en PostgreSQL (sin mezclar datos simulados)'
                : ' Tickets simulados en Modo Demo'}
            </p>
          </div>
          <Link
            href="/tickets"
            className="inline-flex items-center gap-space-xs px-space-md py-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-lg text-label-lg transition-colors self-start sm:self-auto"
          >
            <span>View All Tickets</span>
            <span className="material-symbols-outlined text-title-md">
              arrow_forward
            </span>
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
                <th className="py-space-sm px-space-md rounded-l-lg">
                  Ticket ID
                </th>
                <th className="py-space-sm px-space-md">Merchant Name</th>
                <th className="py-space-sm px-space-md">Source</th>
                <th className="py-space-sm px-space-md">Category</th>
                <th className="py-space-sm px-space-md">Assigned Agent</th>
                <th className="py-space-sm px-space-md rounded-r-lg text-right">
                  SLA Status
                </th>
              </tr>
            </thead>
            <tbody className="font-body-md text-body-md text-on-surface divide-y divide-surface-container-low">
              {ticketsLoading && tickets.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-space-lg text-center text-on-surface-variant"
                  >
                    Cargando tickets desde el backend...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-space-lg text-center text-on-surface-variant"
                  >
                    No hay tickets registrados. Usa{' '}
                    <Link
                      href="/submit?tab=web"
                      className="text-primary font-semibold hover:underline"
                    >
                      New Ticket
                    </Link>{' '}
                    para crear el primero.
                  </td>
                </tr>
              ) : (
                tickets.slice(0, 6).map((tk) => {
                  const sla = computeTicketSlaView(tk, nowMs);
                  return (
                    <tr
                      key={tk.id}
                      className="hover:bg-surface-container-low transition-colors"
                    >
                      <td className="py-space-md px-space-md font-title-md text-title-md text-primary tabular-nums">
                        <Link
                          href={`/tickets?selected=${tk.code}`}
                          className="hover:underline"
                        >
                          #{tk.code}
                        </Link>
                      </td>
                      <td className="py-space-md px-space-md font-title-md text-title-md">
                        {tk.merchantName}
                      </td>
                      <td className="py-space-md px-space-md">
                        <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm">
                          <span className="material-symbols-outlined text-label-sm">
                            {tk.source === 'WEBHOOK' ? 'webhook' : 'language'}
                          </span>
                          {tk.source === 'WEBHOOK' ? 'Webhook' : 'Web'}
                        </span>
                      </td>
                      <td className="py-space-md px-space-md">
                        <span className="px-space-sm py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm">
                          {tk.category}
                        </span>
                      </td>
                      <td className="py-space-md px-space-md">
                        <div className="flex items-center gap-space-sm">
                          <div className="w-7 h-7 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center font-label-sm text-label-sm">
                            {tk.assignedAgentInitials ?? '--'}
                          </div>
                          <span className="font-body-sm text-body-sm">
                            {tk.assignedAgentName ?? 'Sin asignar'}
                          </span>
                        </div>
                      </td>
                      <td className="py-space-md px-space-md text-right">
                        <span
                          className={`inline-flex items-center px-space-sm py-0.5 rounded-full font-label-sm text-label-sm tabular-nums ${getSlaBadgeClasses(
                            sla.badgeTone,
                          )}`}
                        >
                          {sla.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
