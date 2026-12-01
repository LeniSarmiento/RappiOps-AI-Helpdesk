import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { computeTicketSlaView } from '../src/lib/sla';
import {
  applyRemoteTicketsIfFresh,
  connectionStateFromHealthResponse,
  connectionStateFromNetworkError,
} from '../src/lib/opsState';
import { ApiError, opsApi } from '../src/lib/api';
import { TicketItem } from '../src/types/ops';

function sampleTicket(overrides: Partial<TicketItem> = {}): TicketItem {
  return {
    id: 't1',
    code: 'TK-234567',
    externalEventId: null,
    title: 'Incidencia operativa',
    description: 'Detalle del reporte del comercio.',
    merchantName: 'Comercio Aliado',
    merchantEmail: null,
    source: 'WEB_FORM',
    status: 'NEW',
    priority: 'MEDIUM',
    category: 'GENERAL',
    aiClassified: false,
    aiConfidence: null,
    aiSuggestedReply: null,
    slaStatus: 'UNCONFIGURED',
    slaSecondsLeft: null,
    slaBreached: false,
    slaDeadline: null,
    firstRespondedAt: null,
    resolvedAt: null,
    assignedAgentName: null,
    assignedAgentInitials: null,
    assignedAgentTier: null,
    accountManager: null,
    createdAtLabel: 'Just now',
    createdAt: '2026-12-01T10:00:00.000Z',
    messages: [],
    timelineEvents: [],
    ...overrides,
  };
}

describe('Frontend SLA view (cálculo desde fecha límite absoluta)', () => {
  it('no marca como urgente ni vencido un ticket sin SLA configurado', () => {
    const tk = sampleTicket({ slaDeadline: null, slaBreached: false });
    const view = computeTicketSlaView(tk, Date.parse('2026-12-01T12:00:00.000Z'));

    assert.equal(view.status, 'UNCONFIGURED');
    assert.equal(view.secondsLeft, null);
    assert.equal(view.isUrgent, false);
    assert.equal(view.label, 'Sin SLA');
  });

  it('calcula segundos restantes desde slaDeadline absoluto sin mutar el ticket cuando vence', () => {
    const tk = sampleTicket({
      slaDeadline: '2026-12-01T10:30:00.000Z',
      slaBreached: false,
    });

    const runningView = computeTicketSlaView(
      tk,
      Date.parse('2026-12-01T10:00:00.000Z'),
    );
    assert.equal(runningView.status, 'RUNNING');
    assert.equal(runningView.secondsLeft, 1800);
    assert.equal(runningView.isUrgent, false);

    const overdueView = computeTicketSlaView(
      tk,
      Date.parse('2026-12-01T10:35:00.000Z'),
    );
    assert.equal(overdueView.status, 'OVERDUE');
    assert.equal(overdueView.secondsLeft, 0);
    // El navegador nunca muta slaBreached ni status del objeto persistido
    assert.equal(tk.slaBreached, false);
    assert.equal(tk.status, 'NEW');
  });

  it('detiene el contador de primera respuesta cuando firstRespondedAt existe o está RESOLVED', () => {
    const responded = sampleTicket({
      slaDeadline: '2026-12-01T10:30:00.000Z',
      firstRespondedAt: '2026-12-01T10:05:00.000Z',
    });
    const respView = computeTicketSlaView(
      responded,
      Date.parse('2026-12-01T10:10:00.000Z'),
    );
    assert.equal(respView.status, 'RESPONDED');
    assert.equal(respView.secondsLeft, null);
    assert.equal(respView.isUrgent, false);

    const resolved = sampleTicket({
      status: 'RESOLVED',
      slaDeadline: '2026-12-01T10:30:00.000Z',
      resolvedAt: '2026-12-01T10:15:00.000Z',
    });
    const resView = computeTicketSlaView(
      resolved,
      Date.parse('2026-12-01T10:20:00.000Z'),
    );
    assert.equal(resView.status, 'RESOLVED');
    assert.equal(resView.secondsLeft, null);
  });
});

describe('Frontend sincronización, listas vacías y salud', () => {
  it('reemplaza la lista anterior cuando el backend devuelve [] y descarta respuestas antiguas', () => {
    const previous = [sampleTicket()];

    const emptyApplied = applyRemoteTicketsIfFresh({
      currentTickets: previous,
      incomingTickets: [],
      requestEpoch: 2,
      currentEpoch: 2,
    });
    assert.equal(emptyApplied.applied, true);
    assert.deepEqual(emptyApplied.tickets, []);

    const staleIgnored = applyRemoteTicketsIfFresh({
      currentTickets: [sampleTicket({ status: 'RESOLVED' })],
      incomingTickets: [sampleTicket({ status: 'NEW' })],
      requestEpoch: 3,
      currentEpoch: 4,
    });
    assert.equal(staleIgnored.applied, false);
    assert.equal(staleIgnored.tickets[0].status, 'RESOLVED');
  });

  it('interpreta correctamente estado degradado de PostgreSQL y desconexión de red', () => {
    const degraded = connectionStateFromHealthResponse({
      service: 'RappiOps AI Helpdesk API',
      status: 'degraded',
      check: 'readiness',
      api: 'online',
      database: 'offline',
      workers: 'not_implemented',
      timestamp: '2026-12-01T10:00:00.000Z',
    });
    assert.equal(degraded.api, 'online');
    assert.equal(degraded.database, 'offline');
    assert.equal(degraded.workers, 'not_implemented');
    assert.ok(degraded.errorMessage);

    const offline = connectionStateFromNetworkError('Network error');
    assert.equal(offline.api, 'offline');
    assert.equal(offline.database, 'unknown');
  });

  it('propaga ApiError cuando la API falla en lugar de devolver resultados simulados', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          statusCode: 503,
          message: 'Servicio de base de datos no disponible temporalmente',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    try {
      await assert.rejects(
        () =>
          opsApi.createWebTicket({
            merchantName: 'Papa Johns',
            title: 'Prueba de error real',
            description: 'No debe convertirse en éxito simulado.',
          }),
        (err: unknown) => {
          assert.ok(err instanceof ApiError);
          assert.equal(err.status, 503);
          return true;
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
