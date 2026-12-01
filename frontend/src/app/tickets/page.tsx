'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatSlaTimer, useOps } from '@/context/OpsContext';
import { TicketCategory, TicketPriority, TicketStatus } from '@/types/ops';

function TicketsInboxContent() {
  const searchParams = useSearchParams();
  const {
    tickets,
    globalSearch,
    replyToTicket,
    changeTicketStatus,
  } = useOps();

  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TicketPriority>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | TicketCategory>('ALL');
  const [localFilter, setLocalFilter] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>(
    searchParams.get('selected') || tickets[0]?.code || '',
  );
  const [replyText, setReplyText] = useState('');
  const [copiedId, setCopiedId] = useState(false);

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
      if (priorityFilter !== 'ALL' && tk.priority !== priorityFilter) return false;
      if (categoryFilter !== 'ALL' && tk.category !== categoryFilter) return false;
      if (query) {
        const hay =
          `${tk.code} ${tk.title} ${tk.merchantName} ${tk.category} ${tk.assignedAgentName}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, priorityFilter, categoryFilter, globalSearch, localFilter]);

  const activeTicket =
    filteredTickets.find((t) => t.code === selectedCode) ||
    filteredTickets[0] ||
    tickets[0];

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

  const handleUseDraftAndSend = async () => {
    if (!activeTicket) return;
    await replyToTicket(activeTicket.id, activeTicket.aiSuggestedReply, false);
  };

  const handleEditDraft = () => {
    if (!activeTicket) return;
    setReplyText(activeTicket.aiSuggestedReply);
  };

  const handleSendReply = async (closeAfter: boolean) => {
    if (!activeTicket || !replyText.trim()) return;
    await replyToTicket(activeTicket.id, replyText, closeAfter);
    setReplyText('');
  };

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
              {statusFilter === 'ALL' ? 'All Active' : statusFilter}
            </span>
          </div>

          <div className="flex items-center gap-space-xs px-space-sm py-1 rounded-full bg-surface-container-lowest shadow-sm text-on-surface font-label-sm text-label-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-container opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
            <span>Live Queue: {counts.NEW + counts.ESCALATED} Urgent</span>
            <span className="text-on-surface-variant">|</span>
            <span className="text-on-surface-variant">Auto-sync</span>
          </div>
        </div>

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
              <option value="GENERAL">General</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Split-Pane Workspace */}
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
              const isUrgent =
                tk.status !== 'RESOLVED' &&
                (tk.priority === 'CRITICAL' || tk.slaSecondsLeft < 1500);

              return (
                <div
                  key={tk.id}
                  onClick={() => setSelectedCode(tk.code)}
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
                      className={`flex items-center gap-1 px-space-xs py-0.5 rounded-full font-label-sm text-label-sm ${
                        tk.status === 'RESOLVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : isUrgent
                            ? 'bg-error-container text-on-error-container animate-pulse'
                            : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-label-md">
                        {tk.status === 'RESOLVED' ? 'check_circle' : 'timer'}
                      </span>
                      <span className="tabular-nums font-bold">
                        {tk.status === 'RESOLVED'
                          ? 'Resolved'
                          : formatSlaTimer(tk.slaSecondsLeft)}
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
            {/* Top Action Bar */}
            <div className="p-space-md rounded-xl bg-surface-container-lowest shadow-sm flex flex-col gap-space-sm">
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-sm flex-wrap">
                  <div className="flex items-center gap-1 text-primary font-bold font-title-md text-title-md">
                    <span className="tabular-nums">#{activeTicket.code}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeTicket.code);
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

                  {activeTicket.status !== 'RESOLVED' && (
                    <div className="flex items-center gap-1 px-space-sm py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm font-bold">
                      <span className="material-symbols-outlined text-label-md">
                        timer
                      </span>
                      <span className="tabular-nums">
                        {formatSlaTimer(activeTicket.slaSecondsLeft)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-space-xs">
                  {activeTicket.status !== 'ESCALATED' &&
                    activeTicket.status !== 'RESOLVED' && (
                      <button
                        type="button"
                        onClick={() =>
                          changeTicketStatus(activeTicket.id, 'ESCALATED')
                        }
                        className="flex items-center gap-1 px-space-sm py-1.5 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md hover:bg-surface-container-high transition-colors"
                      >
                        <span className="material-symbols-outlined text-label-md text-primary">
                          warning
                        </span>
                        <span>Escalate</span>
                      </button>
                    )}

                  {activeTicket.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={() =>
                        changeTicketStatus(activeTicket.id, 'RESOLVED')
                      }
                      className="flex items-center gap-1.5 px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary-container font-label-md text-label-md hover:bg-primary transition-colors shadow-sm"
                    >
                      <span className="material-symbols-outlined text-label-md">
                        check_circle
                      </span>
                      <span>Resolve Ticket</span>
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
                      {activeTicket.assignedAgentInitials}
                    </div>
                    <span>
                      {activeTicket.assignedAgentName} (
                      {activeTicket.assignedAgentTier})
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
                            {JSON.stringify(msg.payloadSnapshot, null, 2)}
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
                      <span className="px-space-xs py-0.5 rounded-full bg-primary-container text-on-primary-container font-label-sm text-label-sm font-semibold">
                        {(activeTicket.aiConfidence * 100).toFixed(0)}% Confidence
                      </span>
                    </div>
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      Model: OpsGPT-v4
                    </span>
                  </div>

                  <div className="p-space-sm rounded-lg bg-surface-container-lowest shadow-sm mb-space-sm">
                    <p className="font-body-sm text-body-sm text-on-surface leading-relaxed">
                      {activeTicket.aiSuggestedReply}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-space-xs flex-wrap">
                    <div className="flex items-center gap-space-xs">
                      <button
                        type="button"
                        onClick={handleUseDraftAndSend}
                        className="flex items-center gap-1 px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary-container font-label-md text-label-md hover:bg-primary transition-colors shadow-sm"
                      >
                        <span className="material-symbols-outlined text-label-md">
                          send
                        </span>
                        <span>Use Draft &amp; Send</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleEditDraft}
                        className="flex items-center gap-1 px-space-sm py-1.5 rounded-lg bg-surface-container-lowest text-on-surface hover:bg-surface-container font-label-md text-label-md transition-colors"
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
                    <span>First response stops SLA timer</span>
                  </div>
                  <textarea
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type your operational response..."
                    className="w-full p-space-sm bg-surface-container-low rounded-lg text-body-sm font-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:bg-surface-container-lowest focus:ring-1 focus:ring-primary resize-none"
                  />
                  <div className="flex items-center justify-end gap-space-xs pt-space-xs">
                    <button
                      type="button"
                      onClick={() => handleSendReply(false)}
                      className="px-space-md py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-label-md text-label-md transition-colors"
                    >
                      Send Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendReply(true)}
                      className="px-space-md py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md hover:bg-primary-container transition-colors shadow-sm"
                    >
                      Send &amp; Close
                    </button>
                  </div>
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
                      <span className="text-on-surface-variant">Merchant:</span>
                      <span className="font-medium text-on-surface text-right">
                        {activeTicket.merchantName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                      <span className="text-on-surface-variant">Priority:</span>
                      <span className="px-2 py-0.5 rounded bg-error-container text-on-error-container font-bold font-label-sm text-label-sm">
                        {activeTicket.priority}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                      <span className="text-on-surface-variant">
                        Classification:
                      </span>
                      <span className="font-medium text-on-surface">
                        {activeTicket.category}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-surface-container-high">
                      <span className="text-on-surface-variant">
                        Account Manager:
                      </span>
                      <span className="font-medium text-on-surface">
                        {activeTicket.accountManager}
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
                      <span>Automated Audit Log</span>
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
                        <div key={ev.id} className="relative flex flex-col">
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
          </div>
        )}
      </div>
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
