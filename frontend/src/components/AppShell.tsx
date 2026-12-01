'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useOps } from '@/context/OpsContext';
import { UserRole } from '@/types/ops';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: 'dashboard' },
  { href: '/tickets', label: 'Tickets Inbox', icon: 'inbox', showBadge: true },
  { href: '/submit', label: 'Submit & Webhook', icon: 'webhook' },
  { href: '/automations', label: 'Automations', icon: 'bolt' },
  { href: '/logs', label: 'System Logs', icon: 'terminal' },
];

const ROLE_LABELS: Record<
  UserRole,
  { name: string; title: string; initials: string }
> = {
  ADMIN: { name: 'Carlos Méndez', title: 'Ops Admin (Local)', initials: 'CM' },
  SUPERVISOR: {
    name: 'Laura Pineda',
    title: 'SLA Supervisor (Local)',
    initials: 'LP',
  },
  AGENT: {
    name: 'Valeria Rojas',
    title: 'Payments Tier 2 (Local)',
    initials: 'VR',
  },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    appMode,
    setAppMode,
    connection,
    refreshTickets,
    tickets,
    globalSearch,
    setGlobalSearch,
    currentRole,
    setCurrentRole,
  } = useOps();
  const [mobileOpen, setMobileOpen] = useState(false);

  const openCount = tickets.filter((t) => t.status !== 'RESOLVED').length;
  const activeProfile = ROLE_LABELS[currentRole];

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && pathname !== '/tickets') {
      router.push('/tickets');
    }
  };

  const isRealHealthy =
    connection.checked &&
    connection.api === 'online' &&
    connection.database === 'online';

  const statusDotClass =
    appMode === 'demo'
      ? 'bg-amber-500'
      : !connection.checked
        ? 'bg-neutral-400 animate-pulse'
        : isRealHealthy
          ? 'bg-emerald-500'
          : 'bg-error';

  const statusLabel =
    appMode === 'demo'
      ? 'Modo Demo (Simulado)'
      : !connection.checked
        ? 'Verificando API...'
        : connection.api === 'offline'
          ? 'API: Offline'
          : connection.database !== 'online'
            ? 'API: Online • DB: Offline'
            : 'API & DB: Online • Workers: No impl.';

  const statusTooltip =
    appMode === 'demo'
      ? 'Modo Demo activo: los datos son locales en memoria y no se envían a PostgreSQL.'
      : connection.errorMessage ||
        'API NestJS y PostgreSQL conectados. Los workers asíncronos (BullMQ/SLA) aún no están implementados.';

  return (
    <div className="min-h-screen bg-surface font-body-md text-body-md text-on-surface">
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed left-0 top-0 h-full w-60 bg-surface-container-lowest border-r border-surface-variant z-50 flex flex-col justify-between py-space-lg transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-space-md">
          <Link
            href="/"
            className="flex items-center gap-space-sm px-space-sm mb-space-xl"
            onClick={() => setMobileOpen(false)}
          >
            <div className="w-8 h-8 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-title-lg">
                support_agent
              </span>
            </div>
            <span className="font-title-lg text-title-lg text-on-surface tracking-tight">
              RappiOps Helpdesk
            </span>
          </Link>

          <nav className="flex flex-col gap-space-xs">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between px-space-sm py-space-sm rounded-lg transition-colors ${
                    isActive
                      ? 'bg-primary-container text-on-primary-container font-bold shadow-sm'
                      : 'font-label-lg text-label-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-space-sm">
                    <span className="material-symbols-outlined text-title-lg">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {item.showBadge && (
                    <span
                      className={`px-space-sm py-0.5 rounded-full font-label-sm text-label-sm tabular-nums ${
                        isActive
                          ? 'bg-on-primary-container text-primary-container font-bold'
                          : 'bg-primary-fixed text-on-primary-fixed-variant'
                      }`}
                    >
                      {openCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="px-space-md flex flex-col gap-space-xs">
          <label className="px-space-xs font-label-sm text-label-sm text-secondary uppercase tracking-wider">
            Rol local (sin autenticar)
          </label>
          <select
            value={currentRole}
            onChange={(e) => setCurrentRole(e.target.value as UserRole)}
            className="w-full px-space-sm py-1.5 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md border border-surface-variant focus:outline-none focus:border-primary cursor-pointer"
          >
            <option value="ADMIN">Admin (Full Control)</option>
            <option value="SUPERVISOR">Supervisor (SLA Escalations)</option>
            <option value="AGENT">Agent (Ticket Triage)</option>
          </select>

          <div className="flex items-center gap-space-sm p-space-sm rounded-lg bg-surface-container-low mt-1">
            <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label-md text-label-md font-bold">
              {activeProfile.initials}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-title-md text-title-md text-on-surface truncate">
                {activeProfile.name}
              </span>
              <span className="font-label-sm text-label-sm text-on-surface-variant">
                {activeProfile.title}
              </span>
            </div>
          </div>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="fixed top-0 left-0 lg:left-60 right-0 h-16 bg-surface-container-lowest border-b border-surface-variant z-30 px-space-md lg:px-space-lg flex items-center justify-between gap-space-md">
          <div className="flex items-center gap-space-sm flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-surface-container text-on-surface"
              aria-label="Open menu"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="relative flex-1">
              <span className="material-symbols-outlined text-on-surface-variant absolute left-space-sm top-1/2 -translate-y-1/2 text-title-lg pointer-events-none">
                search
              </span>
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search tickets, IDs, or merchants..."
                className="w-full pl-9 pr-space-md py-space-xs bg-surface-container-low rounded-lg border border-surface-variant font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex items-center gap-space-xs sm:gap-space-sm">
            {/* Selector explícito Modo Real / Modo Demo */}
            <div
              className="flex items-center bg-surface-container-low p-0.5 rounded-lg border border-surface-variant"
              role="group"
              aria-label="Modo de operación"
            >
              <button
                type="button"
                onClick={() => setAppMode('real')}
                className={`px-2.5 py-1 rounded-md font-label-sm text-label-sm transition-colors ${
                  appMode === 'real'
                    ? 'bg-primary-container text-on-primary-container font-bold shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Real
              </button>
              <button
                type="button"
                onClick={() => setAppMode('demo')}
                className={`px-2.5 py-1 rounded-md font-label-sm text-label-sm transition-colors ${
                  appMode === 'demo'
                    ? 'bg-amber-500 text-white font-bold shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Demo
              </button>
            </div>

            {/* Estado real de API, PostgreSQL y Workers */}
            <button
              type="button"
              onClick={() => {
                if (appMode === 'real') {
                  void refreshTickets();
                }
              }}
              title={statusTooltip}
              className={`hidden md:flex items-center gap-space-xs px-space-sm py-space-xs rounded-full border font-label-sm text-label-sm transition-colors ${
                appMode === 'demo'
                  ? 'bg-amber-50 border-amber-300 text-amber-900 cursor-default'
                  : !connection.checked
                    ? 'bg-surface-container-low border-surface-variant text-on-surface'
                    : isRealHealthy
                      ? 'bg-surface-container-low border-surface-variant text-on-surface hover:bg-surface-container'
                      : 'bg-error-container border-error text-on-error-container hover:opacity-90'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${statusDotClass}`} />
              <span>{statusLabel}</span>
            </button>

            <Link
              href="/submit?tab=web"
              className="flex items-center gap-space-xs px-space-md py-space-sm rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-lg text-label-lg transition-colors shadow-sm"
            >
              <span className="material-symbols-outlined text-title-md">
                add
              </span>
              <span className="hidden sm:inline">New Ticket</span>
            </Link>

            <div className="w-8 h-8 rounded-full bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center font-label-md text-label-md font-bold">
              {activeProfile.initials}
            </div>
          </div>
        </header>

        <main className="relative pt-16 bg-surface min-h-screen w-full px-space-md lg:px-space-lg">
          {appMode === 'demo' && (
            <div className="mt-space-sm px-space-md py-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 flex flex-wrap items-center justify-between gap-2 font-label-md text-label-md">
              <span>
                <strong>Modo Demo activo:</strong> Estás explorando datos simulados
                en memoria. Ningún cambio aquí se persiste en PostgreSQL.
              </span>
              <button
                type="button"
                onClick={() => setAppMode('real')}
                className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700 transition-colors"
              >
                Volver a Modo Real
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
