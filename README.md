# RappiOps AI Helpdesk (Full Stack + Automatización de Servicios)

Plataforma interna de gestión de incidencias operativas, clasificación inteligente con IA, enrutamiento automático y control de SLA mediante colas de trabajo asíncronas.

---

## Estructura del Proyecto (Monorepo)

```text
Rappi/
├── docker-compose.yml       # Levanta PostgreSQL 16 y Redis 7 en contenedores
├── design/stitch-screens/   # Las 5 pantallas HTML originales exportadas de Google Stitch
├── backend/                 # Servidor NestJS + Prisma ORM + Workers BullMQ (puerto 4000)
└── frontend/                # Aplicación Web Next.js + Tailwind CSS (puerto 3000 - próxima fase)
```

---

## Guía Rápida para Entender NestJS (sin haberlo usado antes)

Si vienes de Express o de otros lenguajes, **NestJS** organiza el código en **3 capas muy ordenadas** por cada funcionalidad (por ejemplo: `health`, `tickets`, `automations`):

1. **`*.module.ts` (`@Module`) — La Caja Organizadora:**
   Agrupa todo lo relacionado a un tema (ej. `TicketsModule`) y lo conecta al módulo principal (`AppModule`).
2. **`*.controller.ts` (`@Controller`) — El Recepcionista HTTP:**
   Solo define las rutas (`@Get()`, `@Post()`, `@Patch()`), valida los datos que entran y llama al Servicio. **No** hace consultas SQL aquí.
3. **`*.service.ts` (`@Injectable`) — El Cerebro de Negocio:**
   Contiene las reglas reales: guardar en PostgreSQL con `PrismaService`, enviar tareas a la cola de Redis, calcular SLA, etc.

> **¿Qué es la Inyección de Dependencias?**
> Cuando ves en un controlador `constructor(private readonly healthService: HealthService) {}`, tú nunca escribes `new HealthService()`. NestJS crea una única instancia en memoria y se la entrega automáticamente a quien la pida.

---

## Comandos Útiles (Fase 1)

1. **Levantar Base de Datos y Redis (requiere Docker Desktop abierto):**
   ```powershell
   docker compose up -d
   ```
2. **Aplicar las tablas de Prisma en PostgreSQL:**
   ```powershell
   cd backend
   npm run prisma:migrate -- --name init
   ```
3. **Encender el Backend en modo desarrollo (recarga automática):**
   ```powershell
   cd backend
   npm run start:dev
   ```
   Prueba en tu navegador: `http://localhost:4000/api/health`
