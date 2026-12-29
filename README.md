# Travel Diary

Diario de viaje interactivo **map-first** (PWA mobile-first) diseñado para registrar crónicas día por día, trazar automáticamente el recorrido sobre un mapa vectorial 3D y compartir un enlace público con familia y amigos.

- **App en producción (GitHub Pages):** `https://sebiglesias.com.ar/travel-diary/`
- **API Backend (Cloudflare Workers):** `https://travel-diary-api.sebo-iglesias96.workers.dev`
- **Link compartible de muestra (Japón 2027):** `https://travel-diary-api.sebo-iglesias96.workers.dev/t/japon-2027`

## Arquitectura ($0/mes)

- **Frontend PWA:** Vite + React + TypeScript + **MapLibre GL JS** + **OpenFreeMap** (tiles vectoriales gratuitos, 60fps, tilt 3D, arcos geodésicos curvos para vuelos y trazos por transporte).
- **Carga rápida mobile-first:**
  - Lectura automática de **EXIF** (`exifr`: GPS + `DateTimeOriginal`) con sugerencia automática del día del viaje cuando subís fotos días después.
  - **Compresión client-side a WebP** (~180–350 KB, máx. 1600px) antes de subir.
  - **Cola offline en IndexedDB** + caché de viajes para escribir crónicas y encolar fotos en aviones o túneles de Shinkansen, con sincronización automática al volver la señal.
  - Buscador geográfico **Photon (OpenStreetMap)** y selección directa tocando el mapa.
- **Backend Edge:** Cloudflare Workers (Hono) + **Cloudflare D1** (esquema multi-usuario: `users`, `sessions`, `trips`, `days`, `stops`, `photos`) + adaptador **Cloudflare R2** (`PHOTOS_BUCKET` con fallback transparente en D1 `photo_blobs`).
- **Extras incluidos:** Modo **Reproducir viaje** y exportador de tarjeta **9:16** (1080×1920) para Instagram Stories / WhatsApp.

## Desarrollo local

```bash
npm install
npm run db:migrate:local
npm run dev:worker   # Terminal 1 (API en :8787)
npm run dev          # Terminal 2 (Vite en :5173)
```

## Activar Cloudflare R2 (10 GB gratis, $0 egress)

Cuando habilites R2 en el Cloudflare Dashboard (una única vez):

```bash
npx wrangler r2 bucket create travel-diary-photos
```

Luego descomentá el bloque `r2_buckets` en `wrangler.jsonc` y ejecutá:

```bash
npm run deploy:worker
```

El Worker pasará automáticamente a guardar nuevas fotos en R2 y expone `POST /api/admin/migrate-to-r2` para migrar cualquier foto previa almacenada en D1.

## Scripts útiles

- `npm run build` — Chequeo TypeScript + build de producción Vite (`base: '/travel-diary/'`) + `404.html` SPA fallback.
- `npm run test` — Tests unitarios (Vitest).
- `npm run db:migrate:remote` — Aplica migraciones SQL a D1 en producción.
- `npm run deploy:worker` — Despliega `travel-diary-api` a Cloudflare Workers.
- `SEED_PASSWORD=... node scripts/seed-japan-2027.mjs` — Precarga el itinerario de 26 días de Japón 2027.
