# RappiOps AI Helpdesk

Plataforma full stack para gestionar incidencias operativas, clasificar tickets, automatizar su asignación y controlar acuerdos de nivel de servicio (SLA).

El proyecto combina una interfaz operativa construida con Next.js y un backend en NestJS preparado para PostgreSQL, Prisma y automatizaciones asíncronas con Redis.

## Estado del proyecto

El frontend ya incluye una experiencia funcional de demostración con:

- Dashboard operativo con métricas y actividad reciente.
- Bandeja de tickets con búsqueda, filtros, detalle y respuestas.
- Configuración de automatizaciones y políticas SLA.
- Registro de ejecuciones y controles de reintento.
- Formulario web y simulador de eventos webhook.
- Modo demo automático cuando la API no está disponible.

El backend se encuentra en fase inicial. Actualmente incorpora la configuración base de NestJS, conexión con Prisma y un endpoint de salud. Los módulos de tickets, webhooks, automatizaciones, colas y logs se implementarán progresivamente.

## Tecnologías

### Frontend

- Next.js 14
- React 18
- TypeScript
- Tailwind CSS

### Backend e infraestructura

- NestJS 10
- Prisma ORM
- PostgreSQL 16
- Redis 7
- Docker Compose

## Estructura

```text
RappiOps-AI-Helpdesk/
├── backend/                  # API NestJS y esquema de datos Prisma
├── design/stitch-screens/    # Referencias visuales originales
├── frontend/                 # Aplicación web Next.js
├── docker-compose.yml        # PostgreSQL y Redis para desarrollo local
└── README.md
```

## Requisitos

- Node.js 20 o superior
- npm 10 o superior
- Docker Desktop con Docker Compose

## Instalación

Clona el repositorio e instala las dependencias de cada aplicación:

```bash
git clone https://github.com/LeniSarmiento/RappiOps-AI-Helpdesk.git
cd RappiOps-AI-Helpdesk

cd backend
npm install

cd ../frontend
npm install
```

## Variables de entorno

Crea los archivos locales a partir de los ejemplos incluidos:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

En PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
```

Los archivos con secretos reales están excluidos de Git. No publiques credenciales ni claves de API.

## Ejecución local

### 1. Iniciar PostgreSQL y Redis

Desde la raíz del repositorio:

```bash
docker compose up -d
```

### 2. Preparar Prisma

```bash
cd backend
npm run prisma:generate
npm run prisma:migrate -- --name init
```

### 3. Iniciar el backend

```bash
cd backend
npm run start:dev
```

La API estará disponible en `http://localhost:4000/api` y su estado puede consultarse en:

```text
GET http://localhost:4000/api/health
```

### 4. Iniciar el frontend

En otra terminal:

```bash
cd frontend
npm run dev
```

Abre `http://localhost:3000`.

## Scripts principales

### Frontend

```bash
npm run dev       # Servidor de desarrollo
npm run build     # Compilación de producción
npm run start     # Servidor de producción
npm run lint      # Análisis estático
```

### Backend

```bash
npm run start:dev       # API con recarga automática
npm run build           # Compilación TypeScript
npm run start:prod      # Ejecución del código compilado
npm run prisma:generate # Generación del cliente Prisma
npm run prisma:migrate  # Migraciones de desarrollo
npm run prisma:studio   # Interfaz visual de Prisma
```

## Modo demo e integración

El frontend intenta sincronizarse con la API configurada en `NEXT_PUBLIC_API_URL`. Si el backend no está disponible, conserva datos simulados en memoria para permitir la exploración de la interfaz.

Este comportamiento facilita las demostraciones, pero no sustituye la persistencia ni el procesamiento del backend. Para validar una integración real, comprueba que la interfaz indique que la API y los workers están conectados.

## Hoja de ruta

- Implementar endpoints de tickets y mensajes.
- Incorporar recepción segura e idempotente de webhooks.
- Añadir BullMQ y workers de procesamiento.
- Implementar clasificación automática con fallback determinístico.
- Enrutar tickets según especialidad y carga de agentes.
- Programar comprobaciones y escalamiento de SLA.
- Persistir configuraciones, políticas y logs operativos.
- Añadir autenticación, autorización y pruebas automatizadas.

## Licencia

Este repositorio no incluye actualmente una licencia de distribución. Añade una antes de reutilizar el proyecto fuera de su propósito original.
