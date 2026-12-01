import 'reflect-metadata';
import { after, afterEach, before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaService } from '../src/prisma/prisma.service';
import { TicketResponse } from '../src/tickets/ticket.mapper';

function validateIsolatedTestDatabaseUrl(): string {
  const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
  if (!testDbUrl) {
    throw new Error(
      'TEST_DATABASE_URL es obligatoria para ejecutar las pruebas de integración. ' +
        'No se utiliza DATABASE_URL automáticamente para proteger la base habitual.',
    );
  }

  let parsedTestUrl: URL;
  try {
    parsedTestUrl = new URL(testDbUrl);
  } catch {
    throw new Error('TEST_DATABASE_URL no tiene un formato de URL válido.');
  }

  const dbName = parsedTestUrl.pathname.replace(/^\//, '');
  if (!dbName || !/(^|[_-])test($|[_-])/i.test(dbName)) {
    throw new Error(
      `Por seguridad, el nombre de la base en TEST_DATABASE_URL ("${dbName}") debe incluir explícitamente "_test" o "-test" (ej. rappiops_helpdesk_test).`,
    );
  }

  const habitualUrl = process.env.DATABASE_URL?.trim();
  if (habitualUrl) {
    try {
      const habitualDbName = new URL(habitualUrl).pathname.replace(/^\//, '');
      if (habitualDbName === dbName && parsedTestUrl.host === new URL(habitualUrl).host) {
        throw new Error(
          'TEST_DATABASE_URL apunta a la misma base de datos que DATABASE_URL. Usa una base de pruebas separada.',
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('misma base')) {
        throw err;
      }
    }
  }

  return testDbUrl;
}

const isolatedDbUrl = validateIsolatedTestDatabaseUrl();
process.env.DATABASE_URL = isolatedDbUrl;

describe('Tickets HTTP + PostgreSQL isolated integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let apiUrl: string;
  const createdTicketIds = new Set<string>();

  before(async () => {
    const { AppModule } = await import('../src/app.module');
    app = await NestFactory.create(AppModule, { logger: ['error'] });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    prisma = app.get(PrismaService);
    await app.listen(0);
    const baseUrl = await app.getUrl();
    apiUrl = `${baseUrl}/api`;
  });

  afterEach(async () => {
    if (createdTicketIds.size > 0) {
      const ids = Array.from(createdTicketIds);
      createdTicketIds.clear();
      // Limpieza selectiva únicamente de los tickets creados por cada prueba
      await prisma.ticket.deleteMany({
        where: { id: { in: ids } },
      });
    }
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  async function createIsolatedTicket(
    overrides: Record<string, unknown> = {},
  ): Promise<TicketResponse> {
    const res = await fetch(`${apiUrl}/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchantName: 'Papa Johns Chapinero',
        merchantEmail: 'soporte@papajohns.co',
        title: 'Liquidación SPEI pendiente',
        description: 'No se reflejó el lote de dispersión bancaria de hoy.',
        category: 'PAYMENTS',
        priority: 'HIGH',
        ...overrides,
      }),
    });
    assert.equal(res.status, 201);
    const ticket = (await res.json()) as TicketResponse;
    createdTicketIds.add(ticket.id);
    return ticket;
  }

  it('expone /api/health/live y /api/health con database online y workers not_implemented', async () => {
    const liveRes = await fetch(`${apiUrl}/health/live`);
    assert.equal(liveRes.status, 200);
    const live = (await liveRes.json()) as Record<string, unknown>;
    assert.equal(live.check, 'liveness');

    const readyRes = await fetch(`${apiUrl}/health`);
    assert.equal(readyRes.status, 200);
    const ready = (await readyRes.json()) as Record<string, unknown>;
    assert.equal(ready.database, 'online');
    assert.equal(ready.workers, 'not_implemented');
  });

  it('rechaza null en campos opcionales, payloads vacíos y campos internos con 400', async () => {
    const ticket = await createIsolatedTicket();

    const patchNullPriority = await fetch(`${apiUrl}/tickets/${ticket.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority: null }),
    });
    assert.equal(patchNullPriority.status, 400);

    const patchEmpty = await fetch(`${apiUrl}/tickets/${ticket.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(patchEmpty.status, 400);

    const postNullEmail = await fetch(`${apiUrl}/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchantName: 'Comercio Test',
        merchantEmail: null,
        title: 'Asunto válido',
        description: 'Descripción suficientemente larga.',
      }),
    });
    assert.equal(postNullEmail.status, 400);

    const postInternalField = await fetch(`${apiUrl}/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchantName: 'Comercio Test',
        title: 'Asunto válido',
        description: 'Descripción suficientemente larga.',
        status: 'RESOLVED',
      }),
    });
    assert.equal(postInternalField.status, 400);

    const msgNullClose = await fetch(
      `${apiUrl}/tickets/${ticket.id}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: 'Operador',
          body: 'Mensaje válido',
          closeTicket: null,
        }),
      },
    );
    assert.equal(msgNullClose.status, 400);
  });

  it('crea un ticket con SLA UNCONFIGURED (null) y devuelve 404 para IDs inexistentes', async () => {
    const created = await createIsolatedTicket();

    assert.equal(created.source, 'WEB_FORM');
    assert.equal(created.status, 'NEW');
    assert.equal(created.slaStatus, 'UNCONFIGURED');
    assert.equal(created.slaSecondsLeft, null);
    assert.equal(created.slaBreached, false);
    assert.equal(created.aiClassified, false);
    assert.equal(created.aiConfidence, null);
    assert.equal(created.assignedAgentName, null);

    const getRes = await fetch(`${apiUrl}/tickets/${created.id}`);
    assert.equal(getRes.status, 200);

    const notFoundRes = await fetch(`${apiUrl}/tickets/id-inexistente-404`);
    assert.equal(notFoundRes.status, 404);
  });

  it('establece firstRespondedAt una sola vez ante respuestas simultáneas en PostgreSQL', async () => {
    const ticket = await createIsolatedTicket();

    const responses = await Promise.all(
      ['Agente 1', 'Agente 2', 'Agente 3'].map((name) =>
        fetch(`${apiUrl}/tickets/${ticket.id}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            senderName: name,
            senderType: 'AGENT',
            body: `Respuesta simultánea de ${name}`,
          }),
        }),
      ),
    );

    for (const res of responses) {
      assert.equal(res.status, 201);
    }

    const finalRes = await fetch(`${apiUrl}/tickets/${ticket.id}`);
    assert.equal(finalRes.status, 200);
    const finalTicket = (await finalRes.json()) as TicketResponse;

    assert.ok(finalTicket.firstRespondedAt);
    assert.equal(finalTicket.slaStatus, 'RESPONDED');
    assert.equal(finalTicket.slaSecondsLeft, null);
    // 1 mensaje inicial del comercio + 3 respuestas de agentes
    assert.equal(finalTicket.messages.length, 4);

    const dbEvents = await prisma.ticketEvent.findMany({
      where: { ticketId: ticket.id, eventType: 'AGENT_REPLIED' },
    });
    assert.equal(dbEvents.length, 3);
    const firstResponseCount = dbEvents.filter((ev) => {
      const meta = ev.metadata as Record<string, unknown> | null;
      return meta?.isFirstResponse === true;
    }).length;
    assert.equal(firstResponseCount, 1);
  });

  it('impide que un mensaje MERCHANT cierre el ticket y rechaza mensajes posteriores a RESOLVED', async () => {
    const ticket = await createIsolatedTicket();

    const merchantCloseRes = await fetch(
      `${apiUrl}/tickets/${ticket.id}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: 'Papa Johns Chapinero',
          senderType: 'MERCHANT',
          body: 'Intento de cierre por comercio',
          closeTicket: true,
        }),
      },
    );
    assert.equal(merchantCloseRes.status, 400);

    const agentCloseRes = await fetch(
      `${apiUrl}/tickets/${ticket.id}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: 'Operador Local',
          senderType: 'AGENT',
          body: 'Incidencia solucionada.',
          closeTicket: true,
        }),
      },
    );
    assert.equal(agentCloseRes.status, 201);
    const closedTicket = (await agentCloseRes.json()) as TicketResponse;
    assert.equal(closedTicket.status, 'RESOLVED');
    assert.equal(closedTicket.slaStatus, 'RESOLVED');
    assert.ok(closedTicket.resolvedAt);

    const postResolvedMsgRes = await fetch(
      `${apiUrl}/tickets/${ticket.id}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: 'Operador Local',
          senderType: 'AGENT',
          body: 'Mensaje después de resuelto',
        }),
      },
    );
    assert.equal(postResolvedMsgRes.status, 400);
  });

  it('respeta el estado terminal RESOLVED ante transiciones concurrentes', async () => {
    const ticket = await createIsolatedTicket();

    await Promise.all([
      fetch(`${apiUrl}/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'RESOLVED' }),
      }),
      fetch(`${apiUrl}/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ESCALATED' }),
      }),
    ]);

    const finalRes = await fetch(`${apiUrl}/tickets/${ticket.id}`);
    const finalTicket = (await finalRes.json()) as TicketResponse;
    assert.equal(finalTicket.status, 'RESOLVED');

    const reopenRes = await fetch(`${apiUrl}/tickets/${ticket.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ASSIGNED' }),
    });
    assert.equal(reopenRes.status, 400);
  });

  it('calcula SLA RUNNING cuando existe slaDeadline futuro y pasa a RESPONDED tras la primera respuesta', async () => {
    const ticket = await createIsolatedTicket();
    const futureDeadline = new Date(Date.now() + 1800 * 1000);

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { slaDeadline: futureDeadline },
    });

    const runningRes = await fetch(`${apiUrl}/tickets/${ticket.id}`);
    assert.equal(runningRes.status, 200);
    const runningTicket = (await runningRes.json()) as TicketResponse;
    assert.equal(runningTicket.slaStatus, 'RUNNING');
    assert.ok(
      runningTicket.slaSecondsLeft !== null &&
        runningTicket.slaSecondsLeft > 1700,
    );

    const replyRes = await fetch(`${apiUrl}/tickets/${ticket.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderName: 'Operador Local',
        senderType: 'AGENT',
        body: 'Atendiendo dentro de la ventana SLA.',
      }),
    });
    assert.equal(replyRes.status, 201);
    const respondedTicket = (await replyRes.json()) as TicketResponse;
    assert.equal(respondedTicket.slaStatus, 'RESPONDED');
    assert.equal(respondedTicket.slaSecondsLeft, null);
  });
});
