# Prompt Maestro para GPT — Backend NestJS + Prisma + BullMQ (RappiOps Helpdesk)

Copia y pega todo el bloque de abajo en GPT:

---

```markdown
Actúa como un Senior Backend Architect y Mentor Pedagógico especializado en **NestJS, TypeScript, PostgreSQL (Prisma ORM) y Redis (BullMQ)**.

Importante sobre mí: **Nunca he trabajado antes con NestJS**. Necesito que construyas el backend paso a paso y que me expliques con claridad qué hace cada archivo (`Module`, `Controller`, `Service`, `DTO`, `Processor/Worker` de BullMQ) con comentarios en español sencillos y profesionales para entender el 100% de lo que hacemos.

### Contexto Actual del Proyecto (Lo que YA está creado en mi carpeta `backend/`)
Ya tengo listo y compilando el esqueleto inicial en `backend/`:
1. `docker-compose.yml` con **PostgreSQL 16** (`localhost:5432`, db `rappiops_helpdesk`, user `rappiops`, pass `rappiops_dev_password`) y **Redis 7** (`localhost:6379`).
2. `src/main.ts` con prefijo global `/api`, `CORS` habilitado para `http://localhost:3000`, `ValidationPipe` global y puerto `4000`.
3. `src/prisma/prisma.module.ts` (`@Global()`) y `src/prisma/prisma.service.ts` conectados a Prisma v6.
4. `src/health/health.module.ts` exponiendo `GET /api/health`.
5. `prisma/schema.prisma` YA definido con estos modelos y enums:
   - Enums: `UserRole` (`ADMIN`, `SUPERVISOR`, `AGENT`), `TicketStatus` (`NEW`, `ASSIGNED`, `ESCALATED`, `RESOLVED`), `TicketPriority` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), `TicketCategory` (`PAYMENTS`, `LOGISTICS`, `APP_BUG`, `FRAUD`, `GENERAL`), `TicketSource` (`WEB_FORM`, `WEBHOOK`), `JobStatus` (`PENDING`, `SUCCESS`, `FAILED`, `RETRYING`).
   - Modelos: `User`, `Ticket` (con `code` único ej. `TK-2041` y `externalEventId @unique` para idempotencia), `TicketMessage`, `TicketEvent`, `AutomationConfig`, `SlaPolicy`, `AutomationJobLog`.

---

### Contrato Exacto con mi Frontend en Next.js (`http://localhost:3000`)
Mi Frontend ya está terminado en Next.js y consume exactamente estas rutas HTTP en `http://localhost:4000/api`:

1. **Tickets Module (`/api/tickets`)**
   - `GET /api/tickets`: Lista los tickets ordenados por urgencia/fecha incluyendo `messages`, `timelineEvents` y datos del agente asignado, mapeados al formato que espera el frontend:
     `{ id, code, externalEventId, title, description, merchantName, merchantEmail, source, status, priority, category, aiClassified, aiConfidence, aiSuggestedReply, slaSecondsLeft, slaBreached, assignedAgentName, assignedAgentInitials, assignedAgentTier, accountManager, webhookEndpoint, createdAtLabel, createdAt, messages, timelineEvents }`.
   - `POST /api/tickets`: Recibe `{ merchantName, merchantEmail?, title, description }` desde el formulario web, crea el ticket con `source: 'WEB_FORM'`, encola el trabajo `process-ticket` en BullMQ y devuelve el `TicketItem`.
   - `PATCH /api/tickets/:id`: Recibe `{ status?, priority? }` (para botones "Escalate" y "Resolve Ticket"), actualiza el ticket y registra un `TicketEvent` en la línea de tiempo.
   - `POST /api/tickets/:id/messages`: Recibe `{ senderName, body, closeTicket? }`, guarda el mensaje en `TicketMessage`, marca `firstRespondedAt` si aún no tenía primera respuesta (deteniendo incumplimiento de SLA), cambia `status` a `RESOLVED` si `closeTicket === true`, y devuelve el `TicketItem` actualizado.

2. **Webhooks Module (`/api/webhooks/tickets`) — Alta prioridad en entrevistas**
   - `POST /api/webhooks/tickets` (código HTTP `202 Accepted`):
     - Verifica el header `x-webhook-secret` contra `process.env.WEBHOOK_SECRET` (`rappiops_webhook_secret_dev_2026`).
     - **Idempotencia:** Extrae `event_id` (o `order_id`) como `externalEventId`. Si ya existe un ticket con ese `externalEventId`, NO duplica el ticket ni el job: devuelve `202` indicando deduplicación idempotente.
     - Si es nuevo: crea el `Ticket` (`source: 'WEBHOOK'`), registra el payload JSON inicial y encola el job en **BullMQ (`@nestjs/bullmq`)**.
     - Devuelve `{ response: { status: 'accepted', httpCode: 202, latencyMs, ingestedAtUtc, jobCode, ticketCode, queueTarget, aiCategoryLabel, aiConfidencePct, assignedRoute, slaMinutes, rawBody }, ticket, jobLog }`.

3. **Motor de Automatización Asíncrono (BullMQ + Redis)**
   - Instala y configura `@nestjs/bullmq` y `bullmq`.
   - Worker `TicketAutomationProcessor`:
     - **Paso A (Clasificación IA con fallback):** Si existe `OPENAI_API_KEY` o `GEMINI_API_KEY`, clasifica categoría, prioridad y redacta `aiSuggestedReply`; si no hay API key configurada, usa un clasificador determinístico inteligente por palabras clave (`SPEI/payment` -> `PAYMENTS` + `CRITICAL`, `courier/order/kitchen` -> `LOGISTICS` + `HIGH`, `pos/timeout/crash` -> `APP_BUG` + `HIGH`) para que el proyecto funcione siempre gratis en local.
     - **Paso B (Least-Loaded Routing):** Si `leastLoadedRouting` está activo en `AutomationConfig`, busca el `User` con rol `AGENT` disponible de esa especialidad que tenga **menos tickets abiertos** y se lo asigna automáticamente.
     - **Paso C (Delayed Job para SLA):** Según `SlaPolicy`, calcula `slaDeadline` y programa un *delayed job* `sla-check` en BullMQ. Cuando se cumple el tiempo, si el ticket no tiene `firstRespondedAt` ni está `RESOLVED`, cambia estado a `ESCALATED`, `slaBreached = true` y agrega evento en `TicketEvent`.
     - **Paso D (Auditoría):** Registra cada ejecución (`SUCCESS` o `FAILED` con `durationMs` y `payload`) en `AutomationJobLog`.

4. **Automations & Logs Modules**
   - `GET /api/automations` y `PUT /api/automations`: Lee y actualiza `AutomationConfig` + `SlaPolicy[]`.
   - `GET /api/logs`: Lista `AutomationJobLog` recientes para la pantalla System Logs.
   - `POST /api/logs/:id/retry` y `POST /api/logs/retry-failed`: Re-encola en BullMQ un trabajo fallido (o todos los fallidos) y actualiza su estado.

5. **Seed Inicial (`prisma/seed.ts`)**
   - Crea agentes de prueba (`Valeria Rojas`, `Diego Silva`, `Mateo Gómez`, `Ana Lucía`, `Carlos Méndez`), `AutomationConfig`, las 4 `SlaPolicy` (`CRITICAL`: 30m, `HIGH`: 120m, `MEDIUM`: 360m, `LOW`: 1440m), y 4 tickets iniciales realistas de comercios aliados + logs para que al levantar Docker todo se vea poblado desde el primer segundo.

---

### Cómo quiero que trabajemos
No me lances todos los archivos de golpe sin explicar. Divídelo en **4 entregas claras**:
- **Entrega 1:** Script `prisma/seed.ts` + migración inicial y explicación de cómo poblar PostgreSQL.
- **Entrega 2:** Módulo `TicketsModule` (DTOs con `class-validator`, Controller y Service).
- **Entrega 3:** Módulo `WebhooksModule` (seguridad por header + idempotencia) + `AutomationsModule` y `LogsModule`.
- **Entrega 4:** Cola `BullMQ` + `TicketAutomationProcessor` (IA + Least-Loaded Routing + SLA Delayed Jobs + Reintentos).

Empieza ahora con la **Entrega 1**, explicándome cada paso como si fuera mi primera vez en NestJS + Prisma.
```
