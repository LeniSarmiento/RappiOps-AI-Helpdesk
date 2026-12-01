'use client';

import React from 'react';
import Link from 'next/link';
import { formatSlaTimer, useOps } from '@/context/OpsContext';

const WEEKLY_DATA = [
  { day: 'Mon', tickets: 136, breaches: 12, tPct: 68, bPct: 6 },
  { day: 'Tue', tickets: 164, breaches: 18, tPct: 82, bPct: 9 },
  { day: 'Wed', tickets: 148, breaches: 10, tPct: 74, bPct: 5 },
  { day: 'Thu', tickets: 182, breaches: 22, tPct: 91, bPct: 11 },
  { day: 'Fri', tickets: 172, breaches: 14, tPct: 86, bPct: 7 },
  { day: 'Sat', tickets: 108, breaches: 8, tPct: 54, bPct: 4 },
  { day: 'Sun', tickets: 126, breaches: 6, tPct: 63, bPct: 3 },
];

export default function DashboardPage() {
  const { tickets, jobLogs } = useOps();

  const openTickets = tickets.filter((t) => t.status !== 'RESOLVED');
  const breachedCount = tickets.filter((t) => t.slaBreached).length;
  const slaCompliance =
    tickets.length > 0
      ? (((tickets.length - breachedCount) / tickets.length) * 100).toFixed(1)
      : '98.0';
  const aiRoutedCount = 121 + tickets.filter((t) => t.aiClassified).length;

  const urgentAlerts = [...openTickets]
    .sort((a, b) => a.slaSecondsLeft - b.slaSecondsLeft)
    .slice(0, 3);

  return (
    <div className="flex flex-col w-full py-space-lg">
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
              <span className="material-symbols-outlined text-label-sm">
                trending_down
              </span>
              -4.2% vs last wk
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
              {slaCompliance}%
            </span>
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm tabular-nums">
              <span className="material-symbols-outlined text-label-sm">
                trending_up
              </span>
              +1.8%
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
              14m
            </span>
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm tabular-nums">
              <span className="material-symbols-outlined text-label-sm">
                bolt
              </span>
              -2m
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between gap-space-md hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              AI Auto-Routed Today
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
            <span className="inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed-variant font-label-sm text-label-sm tabular-nums">
              <span className="material-symbols-outlined text-label-sm">
                trending_up
              </span>
              +{jobLogs.length} jobs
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
                Daily automated &amp; manual triage throughput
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
                <div key={val} className="flex items-center gap-space-sm w-full">
                  <span className="font-label-sm text-label-sm text-on-surface-variant tabular-nums w-7 text-right">
                    {val}
                  </span>
                  <div className="flex-1 h-px bg-surface-container-high" />
                </div>
              ))}
            </div>
            <div className="relative z-10 flex items-end justify-between gap-space-sm pl-9 pr-space-sm h-full pt-2 pb-6">
              {WEEKLY_DATA.map((item) => (
                <div
                  key={item.day}
                  className="flex-1 flex flex-col items-center h-full justify-end group"
                >
                  <div className="w-full max-w-[44px] flex items-end justify-center gap-1 h-full">
                    <div
                      className="w-1/2 bg-primary-container rounded-t-md transition-all duration-300 group-hover:bg-primary"
                      style={{ height: `${item.tPct}%` }}
                      title={`${item.day}: ${item.tickets} Tickets`}
                    />
                    <div
                      className="w-1/2 bg-surface-container-highest rounded-t-md transition-all duration-300 group-hover:bg-secondary-fixed-dim"
                      style={{ height: `${item.bPct}%` }}
                      title={`${item.day}: ${item.breaches} Breaches`}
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

          <div className="flex flex-col gap-space-sm">
            {urgentAlerts.map((tk) => {
              const isCritical =
                tk.priority === 'CRITICAL' || tk.slaSecondsLeft < 1200;
              return (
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
                      className={`inline-flex items-center gap-space-xs px-space-sm py-0.5 rounded-full font-label-sm text-label-sm tabular-nums ${
                        isCritical
                          ? 'bg-error-container text-on-error-container'
                          : 'bg-primary-fixed text-on-primary-fixed-variant'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isCritical
                            ? 'bg-error animate-pulse'
                            : 'bg-primary-container'
                        }`}
                      />
                      {formatSlaTimer(tk.slaSecondsLeft)}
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
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Table: Recent Automated Tickets */}
      <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm mt-space-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm mb-space-md">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Recent Automated Tickets
            </h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-space-xs">
              Live feed of AI-classified and auto-assigned operational requests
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
                <th className="py-space-sm px-space-md">AI Category</th>
                <th className="py-space-sm px-space-md">Assigned Agent</th>
                <th className="py-space-sm px-space-md rounded-r-lg text-right">
                  SLA Timer
                </th>
              </tr>
            </thead>
            <tbody className="font-body-md text-body-md text-on-surface divide-y divide-surface-container-low">
              {tickets.slice(0, 6).map((tk) => (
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
                      <div className="w-7 h-7 rounded-full bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center font-label-sm text-label-sm">
                        {tk.assignedAgentInitials}
                      </div>
                      <span className="font-body-sm text-body-sm">
                        {tk.assignedAgentName}
                      </span>
                    </div>
                  </td>
                  <td className="py-space-md px-space-md text-right">
                    <span
                      className={`inline-flex items-center px-space-sm py-0.5 rounded-full font-label-sm text-label-sm tabular-nums ${
                        tk.status === 'RESOLVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : tk.slaSecondsLeft < 1200
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-tertiary-fixed text-on-tertiary-fixed-variant'
                      }`}
                    >
                      {tk.status === 'RESOLVED'
                        ? 'RESOLVED'
                        : formatSlaTimer(tk.slaSecondsLeft)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
