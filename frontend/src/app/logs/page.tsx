'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useOps } from '@/context/OpsContext';
import { JobStatus } from '@/types/ops';

export default function LogsPage() {
  const { appMode, setAppMode, jobLogs, retryJob, retryAllFailedJobs } =
    useOps();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | JobStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string>(jobLogs[0]?.id || '');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobLogs.filter((j) => {
      if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${j.jobCode} ${j.jobType} ${j.ticketCode || ''} ${j.workerHost}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobLogs, search, statusFilter]);

  const activeJob =
    filteredLogs.find((j) => j.id === selectedId) || filteredLogs[0];

  const failedCount = jobLogs.filter((j) => j.status === 'FAILED').length;
  const successRate =
    jobLogs.length > 0
      ? (((jobLogs.length - failedCount) / jobLogs.length) * 100).toFixed(1)
      : '—';

  const handleRetryOne = async (jobId: string) => {
    setErrorBanner(null);
    try {
      await retryJob(jobId);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'No fue posible reintentar el job.',
      );
    }
  };

  const handleRetryAll = async () => {
    setErrorBanner(null);
    try {
      await retryAllFailedJobs();
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'No fue posible reintentar los jobs.',
      );
    }
  };

  return (
    <div className="flex flex-col w-full pb-space-xl pt-space-md">
      {/* Header */}
      <div className="flex flex-col gap-space-sm mb-space-lg">
        <nav className="flex items-center gap-space-xs font-label-md text-label-md text-on-surface-variant">
          <span>Helpdesk</span>
          <span className="material-symbols-outlined text-label-sm">
            chevron_right
          </span>
          <span>Automations</span>
          <span className="material-symbols-outlined text-label-sm">
            chevron_right
          </span>
          <span className="text-on-surface font-semibold">
            Background Jobs &amp; Automation Logs
          </span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-sm">
          <div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">
              Background Jobs &amp; Automation Logs
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant mt-0.5">
              {appMode === 'real'
                ? 'Estado real de ejecuciones asíncronas (módulo de colas pendiente de implementación).'
                : 'Simulación interactiva de jobs y reintentos en Modo Demo.'}
            </p>
          </div>
        </div>

        {appMode === 'real' && (
          <div className="p-space-md rounded-xl bg-surface-container-lowest border border-surface-variant flex flex-wrap items-center justify-between gap-space-sm font-body-sm text-body-sm text-on-surface">
            <span>
              <strong>Workers no implementados:</strong> La cola BullMQ y el
              endpoint <code>/api/logs</code> corresponden a una etapa
              posterior. En Modo Real no se muestran ejecuciones ni reintentos
              ficticios.
            </span>
            <button
              type="button"
              onClick={() => setAppMode('demo')}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-label-md text-label-md font-semibold"
            >
              Explorar en Modo Demo
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="p-space-sm rounded-lg bg-error-container text-on-error-container font-label-md text-label-md">
            {errorBanner}
          </div>
        )}
      </div>

      {/* 3 KPI Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md mb-space-lg">
        <div className="flex items-center justify-between p-space-md bg-surface-container-lowest rounded-xl shadow-sm">
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Total Jobs
            </span>
            <span className="font-headline-lg text-headline-lg text-on-surface font-bold tabular-nums">
              {jobLogs.length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-tertiary-fixed flex items-center justify-center text-on-tertiary-fixed">
            <span className="material-symbols-outlined text-headline-sm">
              cycle
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between p-space-md bg-surface-container-lowest rounded-xl shadow-sm">
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">
              Success Rate
            </span>
            <span className="font-headline-lg text-headline-lg text-on-surface font-bold tabular-nums">
              {successRate === '—' ? '—' : `${successRate}%`}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-secondary-container flex items-center justify-center text-on-secondary-container">
            <span className="material-symbols-outlined icon-filled text-headline-sm">
              task_alt
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between p-space-md bg-error-container/40 rounded-xl shadow-sm">
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-label-md text-error font-semibold uppercase tracking-wider">
              Failed Jobs (DLQ)
            </span>
            <div className="flex items-baseline gap-space-sm">
              <span className="font-headline-lg text-headline-lg text-error font-bold tabular-nums">
                {failedCount}
              </span>
              <span className="text-label-sm font-label-sm font-semibold text-error">
                {appMode === 'real'
                  ? 'Sin cola activa'
                  : failedCount > 0
                    ? 'Requires attention'
                    : 'All healthy'}
              </span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-error text-on-error flex items-center justify-center shadow-sm">
            <span className="material-symbols-outlined text-headline-sm">
              warning
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Retry Toolbar */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-space-md p-space-sm bg-surface-container-lowest rounded-xl shadow-sm mb-space-md">
        <div className="flex flex-wrap items-center gap-space-sm w-full lg:w-auto flex-1">
          <div className="relative min-w-[260px] flex-1 lg:max-w-md">
            <span className="material-symbols-outlined text-on-surface-variant absolute left-space-sm top-1/2 -translate-y-1/2 text-title-md">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by Job ID, Ticket ID, worker host..."
              className="w-full pl-9 pr-space-md py-1.5 bg-surface-container-low rounded-lg font-body-sm text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | JobStatus)
            }
            className="px-space-sm py-1.5 rounded-lg bg-surface-container-low text-on-surface font-label-md text-label-md focus:outline-none cursor-pointer"
          >
            <option value="ALL">Status: All</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILED">FAILED</option>
            <option value="RETRYING">RETRYING</option>
          </select>
        </div>

        <button
          type="button"
          disabled={failedCount === 0 || appMode === 'real'}
          onClick={() => void handleRetryAll()}
          className="flex items-center gap-space-xs px-space-md py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container font-label-md text-label-md font-semibold transition-colors shadow-sm disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-title-md">
            restart_alt
          </span>
          <span>Retry All Failed ({failedCount})</span>
        </button>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="p-space-xl rounded-xl bg-surface-container-lowest shadow-sm text-center text-on-surface-variant">
          {appMode === 'real'
            ? 'No hay registros de jobs disponibles porque los workers asíncronos aún no están implementados.'
            : 'No hay logs simulados para el filtro seleccionado.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md items-start">
          <div className="lg:col-span-8 bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low/60 text-on-surface-variant font-label-sm text-label-sm tracking-wider uppercase">
                    <th className="py-space-sm px-space-md">Job ID</th>
                    <th className="py-space-sm px-space-md">Job Type</th>
                    <th className="py-space-sm px-space-md">Ticket</th>
                    <th className="py-space-sm px-space-md">Status</th>
                    <th className="py-space-sm px-space-md">Duration</th>
                    <th className="py-space-sm px-space-md">Time</th>
                    <th className="py-space-sm px-space-md text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container-low font-body-sm text-body-sm text-on-surface">
                  {filteredLogs.map((job) => {
                    const isSelected = activeJob?.id === job.id;
                    return (
                      <tr
                        key={job.id}
                        onClick={() => setSelectedId(job.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-primary-fixed/25'
                            : job.status === 'FAILED'
                              ? 'bg-error-container/15 hover:bg-error-container/25'
                              : 'hover:bg-surface-container-low/50'
                        }`}
                      >
                        <td className="py-space-sm px-space-md font-mono text-label-md font-bold">
                          #{job.jobCode}
                        </td>
                        <td className="py-space-sm px-space-md">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-medium">
                            {job.jobType}
                          </span>
                        </td>
                        <td className="py-space-sm px-space-md">
                          {job.ticketCode ? (
                            <Link
                              href={`/tickets?selected=${job.ticketCode}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-semibold text-primary hover:underline"
                            >
                              #{job.ticketCode}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-space-sm px-space-md">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label-sm text-label-sm font-bold ${
                              job.status === 'FAILED'
                                ? 'bg-error-container text-error'
                                : job.status === 'RETRYING'
                                  ? 'bg-primary-fixed text-on-primary-fixed-variant'
                                  : 'bg-tertiary-fixed text-on-tertiary-fixed'
                            }`}
                          >
                            {job.status}
                          </span>
                        </td>
                        <td className="py-space-sm px-space-md font-mono text-on-surface-variant">
                          {job.durationMs}ms
                        </td>
                        <td className="py-space-sm px-space-md text-on-surface-variant">
                          {job.createdAtLabel}
                        </td>
                        <td className="py-space-sm px-space-md text-right">
                          {job.status === 'FAILED' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRetryOne(job.id);
                              }}
                              className="px-2 py-1 rounded bg-error text-on-error hover:bg-primary font-label-sm text-label-sm font-semibold inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-label-sm">
                                replay
                              </span>
                              <span>Retry</span>
                            </button>
                          ) : (
                            <span className="material-symbols-outlined text-title-md text-on-surface-variant">
                              visibility
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {activeJob && (
            <div className="lg:col-span-4 bg-surface-container-lowest rounded-xl shadow-md p-space-md flex flex-col gap-space-md">
              <div className="flex items-start justify-between">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-space-xs">
                    <span className="font-title-lg text-title-lg text-on-surface font-bold">
                      Job Inspector
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono font-bold text-label-sm ${
                        activeJob.status === 'FAILED'
                          ? 'bg-error-container text-error'
                          : 'bg-tertiary-fixed text-on-tertiary-fixed'
                      }`}
                    >
                      {activeJob.status} ({activeJob.attempts}/
                      {activeJob.maxAttempts})
                    </span>
                  </div>
                  <span className="font-mono text-label-sm text-on-surface-variant">
                    #{activeJob.jobCode} • {activeJob.jobType}
                  </span>
                </div>
              </div>

              {activeJob.status === 'FAILED' && (
                <button
                  type="button"
                  onClick={() => void handleRetryOne(activeJob.id)}
                  className="w-full py-2 px-space-md rounded-lg bg-primary-container text-on-primary-container hover:bg-primary font-label-lg text-label-lg font-bold flex items-center justify-center gap-space-xs transition-colors shadow-sm"
                >
                  <span className="material-symbols-outlined text-title-md">
                    sync
                  </span>
                  <span>Re-run Demo Job</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-space-sm p-space-sm rounded-lg bg-surface-container-low font-body-sm text-body-sm">
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                    Triggered By
                  </span>
                  <span className="font-medium text-on-surface truncate">
                    {activeJob.triggeredBy}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                    Worker Host
                  </span>
                  <span className="font-mono text-on-surface truncate">
                    {activeJob.workerHost}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                    Duration
                  </span>
                  <span className="font-mono text-on-surface">
                    {activeJob.durationMs}ms
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                    Error Code
                  </span>
                  <span className="font-mono font-semibold text-error truncate">
                    {activeJob.errorCode || 'NONE (OK)'}
                  </span>
                </div>
              </div>

              {activeJob.errorMessage && (
                <div className="flex items-start gap-space-xs p-space-sm rounded-lg bg-error-container text-on-error-container">
                  <span className="material-symbols-outlined text-title-md text-error shrink-0 mt-0.5">
                    error
                  </span>
                  <div className="flex flex-col text-label-sm font-label-sm">
                    <span className="font-bold text-error">
                      Worker Diagnostic Alert
                    </span>
                    <span>{activeJob.errorMessage}</span>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <span className="font-label-sm text-label-sm font-semibold uppercase tracking-wider text-on-surface-variant">
                  Payload &amp; Execution Trace
                </span>
                <pre className="bg-inverse-surface text-inverse-on-surface p-space-sm rounded-lg font-mono text-label-sm leading-relaxed overflow-x-auto">
                  {JSON.stringify(activeJob.payload, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
