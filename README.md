# Habit Tracker

Web personal de seguimiento de hábitos (Next.js + React + TypeScript + SQLite), pensada para desplegarse en una Raspberry Pi con Docker. Ver `requirements.md` para la especificación funcional completa.

## Desarrollo local

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). La base de datos SQLite se crea automáticamente en `data/habit-tracker.db` (carpeta ignorada por git).

### Tests

```bash
npx vitest run
```

## Despliegue con Docker (un solo comando)

Requisitos: Docker y Docker Compose instalados en la máquina de destino (Raspberry Pi OS **64-bit**, ver nota de arquitectura más abajo).

1. Copia `.env.example` a `.env` y rellena las credenciales de Gmail (opcional — si se omiten, la app funciona igual pero los emails de recordatorio/reporte fallarán de forma controlada):
   ```bash
   cp .env.example .env
   # edita .env con tu editor
   ```
2. Levanta la aplicación:
   ```bash
   docker compose up -d --build
   ```
3. La app queda disponible en `http://<ip-de-la-raspberry>:3000`.

Los datos (base de datos SQLite) persisten en el volumen Docker nombrado `habit-tracker-data`, por lo que sobreviven a reinicios, actualizaciones de imagen o recreación del contenedor. Solo `docker compose down -v` (que borra volúmenes explícitamente) los eliminaría.

### Zona horaria

Todos los cálculos de fecha (el "día" natural, scheduling) y la hora de los recordatorios usan la hora **local del proceso**. Como `node:20-alpine` corre en UTC por defecto, la imagen fija la zona horaria mediante la variable `TZ` (con `tzdata` instalado en el contenedor). El valor por defecto es `Europe/Madrid`. Para cambiarla, exporta `TZ` (o ponla en `.env`) antes de levantar la app, usando un nombre IANA:

```bash
TZ=America/New_York docker compose up -d --build
```


### ⚠️ Nota de arquitectura (importante)

El driver de SQLite (`@libsql/client`) solo distribuye binarios nativos precompilados para plataformas de **64 bits**. Esto significa:

- La Raspberry Pi debe ejecutar **Raspberry Pi OS de 64 bits** (no la versión de 32 bits/armv7).
- Si construyes la imagen en un ordenador con una arquitectura distinta a la de la Raspberry Pi (ej. construir en un Mac Intel para desplegar en una Pi ARM), debes especificar la plataforma de destino explícitamente:
  ```bash
  docker buildx build --platform linux/arm64 -t habit-tracker:latest --load .
  ```
- Lo más simple y sin sorpresas: ejecuta `docker compose up -d --build` **directamente en la Raspberry Pi** — así la arquitectura de build siempre coincide con la de ejecución.

### Seguridad

Esta aplicación **no implementa autenticación** en ninguna ruta, incluidos los endpoints de reportes/recordatorios (`/api/reports/*`, `/api/reminders/check`) — es una decisión de diseño documentada en `requirements.md`. Está pensada para ejecutarse detrás de una red privada/VPN. **No expongas el puerto 3000 directamente a internet.**

### Recordatorios y reportes (cron externo)

La app no incluye un scheduler interno. Para activar recordatorios y reportes periódicos, configura cron jobs en el sistema anfitrión (la Raspberry Pi) que invoquen los endpoints HTTP correspondientes, por ejemplo:

```cron
# Comprobar recordatorios cada 15 minutos
*/15 * * * * curl -X POST http://localhost:3000/api/reminders/check

# Reporte diario a las 21:00
0 21 * * * curl -X POST http://localhost:3000/api/reports/daily

# Reporte semanal el domingo a las 21:00
0 21 * * 0 curl -X POST http://localhost:3000/api/reports/weekly

# Reporte mensual el día 1 a las 08:00
0 8 1 * * curl -X POST http://localhost:3000/api/reports/monthly

# Snapshot diario de afinidad a medianoche (histórico para el gráfico de evolución)
0 0 * * * curl -X POST http://localhost:3000/api/snapshots/capture
```

## Estructura del proyecto

- `src/app/` — vistas (App Router) y API routes.
- `src/lib/business/` — lógica de negocio central (cumplimiento, scheduling, afinidad, rachas, reportes).
- `src/lib/db/` — esquema SQLite, cliente de conexión y repositorios.
- `src/lib/actions/` — Server Actions (mutaciones desde la UI).
- `src/lib/email/` — envío de emails (SMTP Gmail) y plantillas con gráficos SVG.
- `src/lib/audio/` — sonidos de recompensa (Web Audio API).
- `src/components/ui/` — componentes base del sistema de diseño.
- `src/components/habit/` — componentes específicos del dominio (tarjetas, formularios, sliders).
- `src/__tests__/black-box/` — tests de caja negra de los requisitos funcionales.
