# RappiOps AI Helpdesk

Plataforma full stack para gestionar incidencias operativas, persistir tickets y conversaciones en PostgreSQL y preparar el flujo de clasificación, asignación y control de acuerdos de nivel de servicio (SLA).

## Estado del proyecto

### Implementado en esta etapa

- **Módulo de tickets y mensajes en NestJS + Prisma (`PostgreSQL`):**
  - `GET /api/tickets` (listado con filtros opcionales `status`, `priority`, `category`, `search`).
  - `GET /api/tickets/:id` (detalle con mensajes e historial de eventos ordenados cronológicamente).
  - `POST /api/tickets` (ingesta `WEB_FORM` transaccional, estado inicial `NEW`, código legible único `TK-XXXXXX` generado con entropía criptográfica sin usar `COUNT(*)`).
  - `PATCH /api/tickets/:id` (transiciones de estado y actualización de prioridad/categoría protegidas frente a concurrencia).
  - `POST /api/tickets/:id/messages` (respuestas atómicas con aislamiento `Serializable` + actualización condicional y reintentos acotados para garantizar que `firstRespondedAt` se establezca una sola vez).
- **Validación estricta de DTOs (`class-validator`):**
  - Rechazo de `null` en campos opcionales (`priority`, `status`, `category`, `merchantEmail`, `senderType`, `closeTicket`).
  - Rechazo de payloads vacíos en `PATCH` y de campos internos no permitidos (`whitelist` + `forbidNonWhitelisted`).
- **Endpoints de salud diferenciados:**
  - `GET /api/health/live`: actividad del proceso HTTP (`liveness`).
  - `GET /api/health` y `GET /api/health/ready`: disponibilidad operativa real (`readiness`), verificando PostgreSQL (`503 Service Unavailable` si falla) e informando `workers: "not_implemented"`.
- **Frontend Next.js separado en Modo Real y Modo Demo:**
  - En **Modo Real**, los datos provienen exclusivamente de PostgreSQL (una respuesta `[]` muestra bandeja vacía, nunca datos ficticios, y los errores de API permiten reintentar sin simular éxitos).
  - En **Modo Demo**, se conserva la experiencia interactiva simulada en memoria, aislada de los datos reales.
  - Eliminado el uso de secretos de webhook (`NEXT_PUBLIC_WEBHOOK_SECRET`) en el navegador.

### Pendiente para siguientes etapas

- Recepción real e idempotente de webhooks (`POST /api/webhooks/tickets`) con verificación HMAC en servidor.
- Cola asíncrona con BullMQ y Redis (`process-ticket`, `sla-check`, `notify-webhook`).
- Clasificación automática con IA y borrador sugerido.
- Asignación automática a agentes según especialidad y carga.
- Persistencia de políticas SLA (`GET/PUT /api/automations`), cálculo automático de `slaDeadline` y escalamiento periódico.
- Endpoints reales de logs operativos (`GET /api/logs` y reintentos).
- Autenticación, sesiones y control de acceso basado en roles (RBAC) en el backend.

---

## Requisitos

- Node.js 20 o superior
- npm 10 o superior
- Docker Desktop con Docker Compose

## Instalación

```bash
cd backend
npm install

cd ../frontend
npm install
```

## Variables de entorno

Crea los archivos locales a partir de los ejemplos incluidos (sin publicar secretos reales):

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
```

### Configuración de Modo Real y Modo Demo (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
NEXT_PUBLIC_APP_MODE=real
```

- `NEXT_PUBLIC_APP_MODE=real` (valor por defecto): inicia conectado a la API real y PostgreSQL, sin mezclar datos simulados ni convertir fallos en respuestas ficticias.
- `NEXT_PUBLIC_APP_MODE=demo`: inicia en el simulador en memoria.
- En cualquier momento puedes alternar explícitamente entre **Real** y **Demo** desde el selector visible en la barra superior de la aplicación.

---

## Ejecución local

### 1. Iniciar PostgreSQL

Desde la raíz del repositorio:

```bash
docker compose up -d postgres
```

### 2. Preparar Prisma

```bash
cd backend
npm run prisma:generate
npx prisma db push
```

### 3. Iniciar el backend (puerto 4000)

```bash
cd backend
npm run start:dev
```

### 4. Iniciar el frontend (puerto 3000)

```bash
cd frontend
npm run dev
```

Abre `http://localhost:3000`.

---

## Endpoints principales y ejemplos breves

### Salud y disponibilidad

- `GET /api/health/live` → `200 OK` (`{ "status": "ok", "check": "liveness", "api": "online" }`)
- `GET /api/health` y `GET /api/health/ready` → `200 OK` cuando PostgreSQL responde (`503` cuando falla):

```json
{
  "service": "RappiOps AI Helpdesk API",
  "status": "ok",
  "check": "readiness",
  "api": "online",
  "database": "online",
  "workers": "not_implemented",
  "timestamp": "2026-12-01T23:25:00.000Z"
}
```

### Tickets y mensajes

- `POST /api/tickets`
  ```json
  {
    "merchantName": "Papa Johns Chapinero",
    "merchantEmail": "soporte@papajohns.co",
    "title": "Liquidación SPEI no reflejada",
    "description": "No llegó la dispersión del lote diario en el cierre.",
    "category": "PAYMENTS",
    "priority": "HIGH"
  }
  ```
- `GET /api/tickets?status=NEW&priority=HIGH`
- `GET /api/tickets/:id`
- `PATCH /api/tickets/:id`
  ```json
  {
    "status": "ESCALATED",
    "priority": "CRITICAL"
  }
  ```
- `POST /api/tickets/:id/messages`
  ```json
  {
    "senderName": "Operador Local",
    "senderType": "AGENT",
    "body": "Estamos validando el lote con tesorería.",
    "closeTicket": false
  }
  ```

---

## Reglas de negocio, transiciones de estado y SLA

### Transiciones de estado permitidas

| Estado actual | Estados destino permitidos |
| :--- | :--- |
| `NEW` | `ASSIGNED`, `ESCALATED`, `RESOLVED` |
| `ASSIGNED` | `ESCALATED`, `RESOLVED` |
| `ESCALATED` | `ASSIGNED`, `RESOLVED` |
| `RESOLVED` | Ninguno (estado terminal) |

- Un ticket en `RESOLVED` registra `resolvedAt`, no puede reabrirse a estados anteriores (protegido frente a condiciones de carrera) y **rechaza mensajes posteriores con `400 Bad Request`**.
- Un mensaje con `senderType: "MERCHANT"` **no puede cerrar ni resolver** un ticket (`closeTicket: true` devuelve `400 Bad Request`) ni establece `firstRespondedAt`.
- `firstRespondedAt` se establece **únicamente una vez** en la primera respuesta con `senderType: "AGENT"`, incluso bajo solicitudes concurrentes.

### Semántica del SLA y estado de conexión

El mapper del backend y el helper `computeTicketSlaView` del frontend distinguen cinco estados (`slaStatus`):

- `UNCONFIGURED` (`Sin SLA`): cuando `slaDeadline` es `null`. Devuelve `slaSecondsLeft: null` y **no** se presenta como vencido ni urgente.
- `RUNNING` (`HH:MM:SS left`): cuando existe `slaDeadline` futuro y aún no hay primera respuesta ni cierre. El contador visual se calcula en cada segundo desde la fecha límite absoluta (`slaDeadline`), sin restar segundos acumulativamente.
- `RESPONDED` (`Atendido`): cuando ya existe `firstRespondedAt` y el ticket sigue abierto; se detiene el contador de primera atención.
- `OVERDUE` (`Plazo vencido` / `SLA vencido`): cuando `slaDeadline <= ahora` sin primera respuesta o `slaBreached === true`. El navegador nunca modifica `slaBreached` ni `status` por su cuenta; el escalamiento automático depende del worker futuro.
- `RESOLVED` (`Resuelto`): cuando `status === "RESOLVED"` (`slaSecondsLeft: null`).

En la cabecera de la aplicación, el indicador distingue si la API está caída (`API: Offline`), si PostgreSQL está caído (`API: Online • DB: Offline`, en rojo) o si ambos están operativos (`API & DB: Online • Workers: No impl.`).

---

## Pruebas

### Pruebas unitarias (sin base de datos)

```bash
# Backend (DTOs, rechazo de null, concurrencia en memoria, SLA y salud)
cd backend
npm test

# Frontend (cálculo SLA absoluto, reemplazo por [], descarte de sync obsoleto, errores API)
cd ../frontend
npm test
```

### Pruebas de integración con PostgreSQL (base de pruebas aislada)

Las pruebas de integración **exigen explícitamente `TEST_DATABASE_URL`** apuntando a una base cuyo nombre incluya `_test` o `-test` y sea distinta de `DATABASE_URL`. Nunca usan la base habitual automáticamente y limpian únicamente los IDs creados en cada prueba:

```powershell
# 1. Crear la base aislada (una sola vez) y aplicar el esquema en ella
docker exec rappiops_postgres psql -U rappiops -d postgres -c "CREATE DATABASE rappiops_helpdesk_test;"
cd backend
$env:DATABASE_URL="postgresql://rappiops:rappiops_dev_password@localhost:5432/rappiops_helpdesk_test?schema=public"
npx prisma db push --skip-generate
Remove-Item Env:\DATABASE_URL

# 2. Ejecutar la suite de integración aislada
$env:TEST_DATABASE_URL="postgresql://rappiops:rappiops_dev_password@localhost:5432/rappiops_helpdesk_test?schema=public"
npm run test:integration
```

---

## Limitaciones actuales de seguridad y operación

- **Autenticación pendiente (solo desarrollo local):** el backend aún no autentica usuarios ni valida permisos por rol. Los valores `senderName` y `senderType` enviados al crear mensajes se almacenan con `authorId = null`, `authenticated = false` y se etiquetan explícitamente como rol declarado sin autenticar.
- **Secretos de webhook:** `WEBHOOK_SECRET` vive exclusivamente en el entorno del backend; no debe configurarse ninguna variable `NEXT_PUBLIC_*` con secretos en el frontend.
- **Automatizaciones y colas:** el monitoreo automático de vencimientos SLA, el enrutamiento automático y la clasificación por IA no se ejecutan todavía en segundo plano.
