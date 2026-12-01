'use client';

import React, { useState } from 'react';
import { useOps } from '@/context/OpsContext';
import { AutomationConfigData, SlaPolicyItem } from '@/types/ops';

export default function AutomationsPage() {
  const {
    automationConfig,
    slaPolicies,
    saveAutomationSettings,
    currentRole,
  } = useOps();

  const [draftConfig, setDraftConfig] =
    useState<AutomationConfigData>(automationConfig);
  const [draftPolicies, setDraftPolicies] =
    useState<SlaPolicyItem[]>(slaPolicies);
  const [showSecret, setShowSecret] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  const isReadOnly = currentRole === 'AGENT';

  const handleSave = async () => {
    await saveAutomationSettings(draftConfig, draftPolicies);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  const updatePolicyMins = (idx: number, mins: number) => {
    setDraftPolicies((prev) =>
      prev.map((p, i) =>
        i === idx
          ? {
              ...p,
              responseTimeMins: mins,
              resolutionLabel:
                mins >= 60 ? `${(mins / 60).toFixed(mins % 60 === 0 ? 0 : 1)} hours` : `${mins} mins`,
            }
          : p,
      ),
    );
  };

  return (
    <div className="flex flex-col w-full pb-space-xl pt-space-md">
      {/* Header */}
      <section className="flex flex-col gap-space-sm mb-space-lg">
        <nav className="flex items-center gap-space-xs font-label-md text-label-md text-secondary">
          <span>Helpdesk</span>
          <span className="material-symbols-outlined text-sm">
            chevron_right
          </span>
          <span>Automations</span>
          <span className="material-symbols-outlined text-sm">
            chevron_right
          </span>
          <span className="text-primary font-semibold">
            Automation Rules &amp; SLA Settings
          </span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md">
          <div>
            <h1 className="font-headline-md text-headline-md text-on-surface tracking-tight">
              Automation Rules &amp; SLA Settings
            </h1>
            <p className="font-body-md text-body-md text-secondary mt-0.5">
              Configure AI triage engines, SLA resolution thresholds, and
              real-time webhook alert dispatching.
            </p>
          </div>

          <div className="flex items-center gap-space-sm shrink-0">
            {savedBanner && (
              <span className="px-space-md py-1.5 rounded-lg bg-emerald-100 text-emerald-800 font-label-md text-label-md font-semibold">
                Changes saved!
              </span>
            )}
            <button
              type="button"
              disabled={isReadOnly}
              onClick={handleSave}
              className="inline-flex items-center gap-space-xs px-space-md py-space-sm rounded-lg bg-primary-container text-on-primary-container font-label-lg text-label-lg shadow-sm hover:bg-primary transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined icon-filled text-title-md">
                check
              </span>
              <span>Save Changes</span>
            </button>
          </div>
        </div>

        {isReadOnly && (
          <div className="p-space-sm rounded-lg bg-primary-fixed text-on-primary-fixed-variant font-label-md text-label-md">
            RBAC Notice: Estás viendo con rol <strong>AGENT</strong> (solo
            lectura). Cambia a <strong>ADMIN</strong> en el menú lateral para
            modificar reglas globales.
          </div>
        )}
      </section>

      {/* Section 1: 3 Core Automation Engine Toggle Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-space-md mb-space-xl">
        {/* Card 1 */}
        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-space-sm mb-space-sm">
            <div className="flex items-center gap-space-sm">
              <div className="w-10 h-10 rounded-lg bg-primary-fixed text-primary flex items-center justify-center">
                <span className="material-symbols-outlined icon-filled text-headline-sm">
                  psychology
                </span>
              </div>
              <div>
                <h2 className="font-title-lg text-title-lg text-on-surface">
                  AI Auto-Classification
                </h2>
                <span className="font-label-sm text-label-sm text-secondary">
                  OpsGPT-v4 Core Engine
                </span>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={draftConfig.aiClassificationEnabled}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    aiClassificationEnabled: e.target.checked,
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-surface-container-highest rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-container" />
            </label>
          </div>
          <p className="font-body-sm text-body-sm text-secondary mb-space-md">
            Automatically tags incoming merchant tickets with category
            (Payments, Logistics, App Bug) and generates draft responses.
          </p>
          <div className="bg-surface-container-low rounded-lg p-space-sm flex items-center justify-between font-label-sm text-label-sm">
            <span className="font-semibold text-tertiary">
              Confidence Threshold:
            </span>
            <span className="font-bold text-on-surface tabular-nums">
              {Math.round(draftConfig.aiConfidenceThreshold * 100)}%
            </span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-space-sm mb-space-sm">
            <div className="flex items-center gap-space-sm">
              <div className="w-10 h-10 rounded-lg bg-tertiary-fixed text-tertiary flex items-center justify-center">
                <span className="material-symbols-outlined icon-filled text-headline-sm">
                  hub
                </span>
              </div>
              <div>
                <h2 className="font-title-lg text-title-lg text-on-surface">
                  Least-Loaded Routing
                </h2>
                <span className="font-label-sm text-label-sm text-secondary">
                  Dynamic Balancing
                </span>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={draftConfig.leastLoadedRouting}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    leastLoadedRouting: e.target.checked,
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-surface-container-highest rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-container" />
            </label>
          </div>
          <p className="font-body-sm text-body-sm text-secondary mb-space-md">
            Distributes incoming tickets dynamically to available operators
            with the fewest active tickets in that specialty.
          </p>
          <div className="bg-surface-container-low rounded-lg p-space-sm flex items-center justify-between font-label-sm text-label-sm">
            <span className="text-secondary">Capacity limit:</span>
            <span className="font-bold text-on-surface tabular-nums">
              8 tickets / agent
            </span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-surface-container-lowest rounded-xl p-space-lg shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-space-sm mb-space-sm">
            <div className="flex items-center gap-space-sm">
              <div className="w-10 h-10 rounded-lg bg-error-container text-error flex items-center justify-center">
                <span className="material-symbols-outlined icon-filled text-headline-sm">
                  emergency_home
                </span>
              </div>
              <div>
                <h2 className="font-title-lg text-title-lg text-on-surface">
                  Auto-Escalate Breach
                </h2>
                <span className="font-label-sm text-label-sm text-secondary">
                  BullMQ Delayed Jobs
                </span>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={draftConfig.autoEscalateSla}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    autoEscalateSla: e.target.checked,
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-surface-container-highest rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-container" />
            </label>
          </div>
          <p className="font-body-sm text-body-sm text-secondary mb-space-md">
            Automatically promotes unanswered tickets to ESCALATED and alerts
            supervisors via webhook when SLA expires.
          </p>
          <div className="bg-surface-container-low rounded-lg p-space-sm flex items-center justify-between font-label-sm text-label-sm">
            <span className="font-semibold text-primary">Queue Worker:</span>
            <span className="font-bold text-on-surface">Active</span>
          </div>
        </div>
      </section>

      {/* Section 2: Editable SLA Time Thresholds */}
      <section className="bg-surface-container-lowest rounded-xl shadow-sm mb-space-xl overflow-hidden">
        <div className="p-space-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-sm bg-surface-container-low/50">
          <div className="flex items-center gap-space-sm">
            <div className="w-8 h-8 rounded-lg bg-surface-container-highest text-on-surface flex items-center justify-center">
              <span className="material-symbols-outlined text-title-lg">
                hourglass_top
              </span>
            </div>
            <div>
              <h2 className="font-title-lg text-title-lg text-on-surface">
                SLA Time Thresholds
              </h2>
              <p className="font-body-sm text-body-sm text-secondary">
                Define target resolution windows (in minutes) per urgency tier.
              </p>
            </div>
          </div>
          <span className="font-label-md text-label-md text-secondary">
            Timezone: America/Bogota (UTC-5)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-body-sm text-body-sm border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-secondary font-label-md text-label-md uppercase tracking-wider">
                <th className="py-space-sm px-space-lg">Priority Tier</th>
                <th className="py-space-sm px-space-md">First Response</th>
                <th className="py-space-sm px-space-md">
                  SLA Limit (Minutes)
                </th>
                <th className="py-space-sm px-space-md">
                  Auto-Escalation Target Role
                </th>
                <th className="py-space-sm px-space-lg text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant">
              {draftPolicies.map((pol, idx) => (
                <tr
                  key={pol.priority}
                  className="hover:bg-surface-container-low/60 transition-colors"
                >
                  <td className="py-space-md px-space-lg font-title-md text-title-md">
                    <span
                      className={`inline-flex items-center gap-1.5 px-space-sm py-1 rounded-full font-label-sm text-label-sm font-bold ${
                        pol.priority === 'CRITICAL'
                          ? 'bg-error-container text-error'
                          : pol.priority === 'HIGH'
                            ? 'bg-primary-fixed text-primary'
                            : pol.priority === 'MEDIUM'
                              ? 'bg-tertiary-fixed text-tertiary'
                              : 'bg-surface-container-high text-secondary'
                      }`}
                    >
                      {pol.label}
                    </span>
                  </td>
                  <td className="py-space-md px-space-md tabular-nums">
                    {pol.firstResponseLabel}
                  </td>
                  <td className="py-space-md px-space-md">
                    <input
                      type="number"
                      min={5}
                      disabled={isReadOnly}
                      value={pol.responseTimeMins}
                      onChange={(e) =>
                        updatePolicyMins(idx, Number(e.target.value) || 30)
                      }
                      className="w-24 px-space-sm py-1 rounded-lg bg-surface-container-low border border-surface-variant font-bold tabular-nums text-on-surface focus:outline-none focus:border-primary"
                    />
                    <span className="ml-2 text-secondary">
                      ({pol.resolutionLabel})
                    </span>
                  </td>
                  <td className="py-space-md px-space-md">
                    <select
                      disabled={isReadOnly}
                      value={pol.escalateToRoleLabel}
                      onChange={(e) =>
                        setDraftPolicies((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, escalateToRoleLabel: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="bg-surface-container-low text-on-surface rounded-lg px-space-sm py-1 font-label-md text-label-md focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option>On-Call Engineering Lead (Tier 3)</option>
                      <option>Senior Ops Specialist (Tier 2)</option>
                      <option>Area Team Lead (Tier 1)</option>
                      <option>General Triage Queue</option>
                    </select>
                  </td>
                  <td className="py-space-md px-space-lg text-right">
                    <span className="inline-flex items-center gap-1 text-tertiary font-label-sm text-label-sm font-semibold">
                      <span className="w-2 h-2 rounded-full bg-tertiary" />{' '}
                      Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Outbound Webhook Notifications */}
      <section className="bg-surface-container-lowest rounded-xl shadow-sm p-space-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm mb-space-lg">
          <div className="flex items-center gap-space-sm">
            <div className="w-8 h-8 rounded-lg bg-surface-container text-on-surface flex items-center justify-center">
              <span className="material-symbols-outlined text-title-lg">
                webhook
              </span>
            </div>
            <div>
              <h2 className="font-title-lg text-title-lg text-on-surface">
                External Webhook Notifications
              </h2>
              <p className="font-body-sm text-body-sm text-secondary">
                Broadcast real-time ticket lifecycle events and SLA warnings to
                Slack or Discord.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-space-sm py-1 rounded-full bg-surface-container-low text-tertiary font-label-md text-label-md">
            <span className="w-2 h-2 rounded-full bg-tertiary" />
            <span className="font-semibold">Retry Policy: 3x Backoff</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg">
          <div className="lg:col-span-7 flex flex-col gap-space-md">
            <div className="flex flex-col gap-space-xs">
              <label className="font-label-md text-label-md text-on-surface font-semibold">
                Target Webhook URL (Slack / Discord)
              </label>
              <input
                type="text"
                disabled={isReadOnly}
                value={draftConfig.outboundWebhookUrl}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    outboundWebhookUrl: e.target.value,
                  })
                }
                className="w-full bg-surface-container-low rounded-lg px-space-md py-space-sm font-body-sm text-body-sm text-on-surface border border-surface-variant focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex flex-col gap-space-xs">
              <label className="font-label-md text-label-md text-on-surface font-semibold">
                HMAC Secret Signature
              </label>
              <div className="relative flex items-center">
                <input
                  type={showSecret ? 'text' : 'password'}
                  readOnly
                  value={draftConfig.webhookSecret}
                  className="w-full bg-surface-container-low rounded-lg px-space-md pr-24 py-space-sm font-mono text-body-sm text-on-surface border border-surface-variant"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((s) => !s)}
                  className="absolute right-space-sm px-space-xs py-1 text-primary font-label-sm text-label-sm font-semibold"
                >
                  {showSecret ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-space-xs bg-surface-container-low/60 p-space-md rounded-xl">
            <span className="font-label-md text-label-md text-on-surface font-semibold mb-1">
              Event Subscriptions
            </span>
            {(
              [
                ['ticketCreated', 'ticket.created'],
                ['ticketSlaWarning', 'ticket.sla_warning'],
                ['ticketSlaBreached', 'ticket.sla_breached'],
                ['ticketEscalated', 'ticket.escalated'],
                ['ticketResolved', 'ticket.resolved'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-space-sm py-1 cursor-pointer"
              >
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={draftConfig.events[key]}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      events: {
                        ...draftConfig.events,
                        [key]: e.target.checked,
                      },
                    })
                  }
                  className="accent-primary w-4 h-4"
                />
                <span className="font-mono text-body-sm text-on-surface">
                  {label}
                </span>
              </label>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
