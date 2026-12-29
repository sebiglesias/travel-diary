import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './env';
import {
  createSession,
  destroySession,
  getAuthUser,
  hashPassword,
  verifyPassword,
} from './auth';
import {
  activeStorageBackend,
  deletePhotoBinary,
  getPhotoBinary,
  migrateD1BlobsToR2,
  putPhotoBinary,
} from './storage';
import {
  clampNumber,
  detectImageMime,
  isValidEmail,
  normalizeCategory,
  normalizeTransport,
  randomId,
  slugify,
  VALID_STORAGE_KEY_RE,
} from './validation';

const app = new Hono<{ Bindings: Env }>();

// CORS for GitHub Pages frontend (sebiglesias.com.ar/travel-diary) & local dev
app.use('/api/*', async (c, next) => {
  const allowed = (
    c.env.ALLOWED_ORIGINS ||
    'https://sebiglesias.com.ar,https://www.sebiglesias.com.ar,http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const middleware = cors({
    origin: (origin) => {
      if (!origin) return allowed[0] || '*';
      if (allowed.includes(origin)) return origin;
      if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
      return '';
    },
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    maxAge: 86400,
  });
  return middleware(c, next);
});

app.use('/media/*', async (c, next) => {
  const middleware = cors({
    origin: '*',
    allowMethods: ['GET', 'HEAD', 'OPTIONS'],
    allowHeaders: ['Authorization'],
    maxAge: 86400,
  });
  return middleware(c, next);
});

function mediaUrl(reqUrl: string, storageKey: string): string {
  const origin = new URL(reqUrl).origin;
  return `${origin}/media/${storageKey}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function checkRateLimit(
  db: D1Database,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<boolean> {
  const nowSec = Math.floor(Date.now() / 1000);
  const row = await db
    .prepare('SELECT count, window_start FROM rate_limits WHERE key = ? LIMIT 1')
    .bind(key)
    .first<{ count: number; window_start: number }>();

  if (!row || nowSec - row.window_start >= windowSeconds) {
    await db
      .prepare('INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)')
      .bind(key, nowSec)
      .run();
    return true;
  }

  if (row.count >= maxRequests) {
    return false;
  }

  await db
    .prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
    .bind(key)
    .run();
  return true;
}

function getClientIp(req: Request): string {
  return (
    req.headers.get('CF-Connecting-IP') ||
    req.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

// Health & capabilities
app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    app: c.env.APP_NAME || 'Travel Diary',
    storage: activeStorageBackend(c.env),
    r2_enabled: Boolean(c.env.PHOTOS_BUCKET),
    registration_enabled: c.env.ALLOW_REGISTRATION === 'true',
  });
});

// ======================== AUTH ========================

app.get('/api/auth/me', async (c) => {
  const user = await getAuthUser(c);
  return c.json({ user });
});

app.post('/api/auth/register', async (c) => {
  const body = await c.req.json().catch(() => null);
  const inviteCode = String(body?.invite_code || '');
  const registrationOpen = c.env.ALLOW_REGISTRATION === 'true';
  const validInvite = Boolean(c.env.INVITE_CODE && inviteCode === c.env.INVITE_CODE);

  if (!registrationOpen && !validInvite) {
    return c.json({ error: 'El registro público está cerrado.' }, 403);
  }

  const ip = getClientIp(c.req.raw);
  const allowed = await checkRateLimit(c.env.DB, `reg:${ip}`, 5, 3600);
  if (!allowed) {
    return c.json({ error: 'Demasiados intentos. Probá más tarde.' }, 429);
  }

  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  const displayName = String(body?.display_name || '').trim() || email.split('@')[0];

  if (!isValidEmail(email)) {
    return c.json({ error: 'Ingresá un email válido.' }, 400);
  }
  if (password.length < 6) {
    return c.json({ error: 'La contraseña debe tener al menos 6 caracteres.' }, 400);
  }

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first();
  if (existing) {
    return c.json({ error: 'Ya existe una cuenta con ese email.' }, 409);
  }

  const userCount = await c.env.DB.prepare('SELECT COUNT(*) as count FROM users').first<{
    count: number;
  }>();
  const role = (userCount?.count ?? 0) === 0 ? 'admin' : 'user';

  const id = randomId('usr');
  const passwordHash = await hashPassword(password);
  await c.env.DB.prepare(
    'INSERT INTO users (id, email, display_name, role, password_hash) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(id, email, displayName.slice(0, 80), role, passwordHash)
    .run();

  const token = await createSession(c, id);
  return c.json(
    {
      user: { id, email, display_name: displayName.slice(0, 80), avatar_url: null, role },
      token,
    },
    201
  );
});

app.post('/api/auth/login', async (c) => {
  const ip = getClientIp(c.req.raw);
  const allowed = await checkRateLimit(c.env.DB, `login:${ip}`, 12, 900);
  if (!allowed) {
    return c.json({ error: 'Demasiados intentos de inicio de sesión. Esperá 15 minutos.' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');

  if (!email || !password) {
    return c.json({ error: 'Completá email y contraseña.' }, 400);
  }

  const user = await c.env.DB.prepare(
    'SELECT id, email, display_name, avatar_url, role, password_hash FROM users WHERE email = ? LIMIT 1'
  )
    .bind(email)
    .first<{
      id: string;
      email: string;
      display_name: string;
      avatar_url: string | null;
      role: string;
      password_hash: string;
    }>();

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.json({ error: 'Email o contraseña incorrectos.' }, 401);
  }

  const token = await createSession(c, user.id);
  return c.json({
    user: {
      id: user.id,
      email: user.email,
      display_name: user.display_name,
      avatar_url: user.avatar_url,
      role: user.role,
    },
    token,
  });
});

app.post('/api/auth/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

app.post('/api/auth/change-password', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);
  const body = await c.req.json().catch(() => null);
  const currentPassword = String(body?.current_password || '');
  const newPassword = String(body?.new_password || '');
  if (newPassword.length < 6) {
    return c.json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' }, 400);
  }
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
    return c.json({ error: 'Contraseña actual incorrecta.' }, 401);
  }
  const nextHash = await hashPassword(newPassword);
  await c.env.DB.prepare(
    "UPDATE users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
  )
    .bind(nextHash, user.id)
    .run();
  return c.json({ ok: true });
});

// ======================== TRIPS ========================

app.get('/api/public/featured', async (c) => {
  const trip = await c.env.DB.prepare(
    `SELECT slug, title, subtitle, start_date, end_date
     FROM trips
     WHERE is_public = 1
     ORDER BY CASE WHEN slug = 'japon-2027' THEN 0 ELSE 1 END, updated_at DESC
     LIMIT 1`
  ).first();
  return c.json({ trip: trip ?? null });
});

app.get('/api/trips', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'Iniciá sesión para ver tus viajes.' }, 401);

  const { results } = await c.env.DB.prepare(
    `SELECT t.*,
       (SELECT COUNT(*) FROM days d WHERE d.trip_id = t.id) AS day_count,
       (SELECT COUNT(*) FROM photos p WHERE p.trip_id = t.id) AS photo_count,
       (SELECT p.storage_key FROM photos p WHERE p.id = t.cover_photo_id LIMIT 1) AS cover_storage_key
     FROM trips t
     WHERE t.user_id = ?
     ORDER BY t.updated_at DESC`
  )
    .bind(user.id)
    .all<Record<string, unknown>>();

  const trips = results.map((t) => ({
    ...t,
    is_public: Boolean(t.is_public),
    cover_url: t.cover_storage_key ? mediaUrl(c.req.url, String(t.cover_storage_key)) : null,
  }));

  return c.json({ trips });
});

app.post('/api/trips', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'Iniciá sesión para crear un viaje.' }, 401);

  const body = await c.req.json().catch(() => null);
  const title = String(body?.title || '').trim();
  if (!title) return c.json({ error: 'El título del viaje es obligatorio.' }, 400);

  const baseSlug = slugify(String(body?.slug || title));
  let slug = baseSlug;
  let attempt = 1;
  while (
    await c.env.DB.prepare('SELECT id FROM trips WHERE slug = ? LIMIT 1').bind(slug).first()
  ) {
    attempt++;
    slug = `${baseSlug}-${attempt}`;
  }

  const id = randomId('trp');
  const subtitle = String(body?.subtitle || '').trim().slice(0, 160);
  const description = String(body?.description || '').trim().slice(0, 2000);
  const startDate = body?.start_date ? String(body.start_date).slice(0, 10) : null;
  const endDate = body?.end_date ? String(body.end_date).slice(0, 10) : null;
  const isPublic = body?.is_public === false ? 0 : 1;
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(String(body?.accent_color || ''))
    ? String(body.accent_color)
    : '#dc2626';

  await c.env.DB.prepare(
    `INSERT INTO trips (id, user_id, slug, title, subtitle, description, start_date, end_date, is_public, accent_color)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      user.id,
      slug,
      title.slice(0, 120),
      subtitle,
      description,
      startDate,
      endDate,
      isPublic,
      accentColor
    )
    .run();

  const created = await c.env.DB.prepare('SELECT * FROM trips WHERE id = ?').bind(id).first();
  return c.json({ trip: { ...created, is_public: Boolean(isPublic), cover_url: null } }, 201);
});

app.get('/api/trips/by-slug/:slug', async (c) => {
  const slug = c.req.param('slug');
  const user = await getAuthUser(c);

  const trip = await c.env.DB.prepare(
    `SELECT t.*, u.display_name AS author_name
     FROM trips t
     JOIN users u ON u.id = t.user_id
     WHERE t.slug = ? LIMIT 1`
  )
    .bind(slug)
    .first<Record<string, unknown>>();

  if (!trip) return c.json({ error: 'Viaje no encontrado.' }, 404);

  const isOwner = Boolean(user && user.id === trip.user_id);
  if (!trip.is_public && !isOwner) {
    return c.json({ error: 'Este viaje es privado.' }, 404);
  }

  const [daysRes, stopsRes, photosRes] = await Promise.all([
    c.env.DB.prepare(
      'SELECT * FROM days WHERE trip_id = ? ORDER BY day_number ASC, date ASC, created_at ASC'
    )
      .bind(trip.id)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare('SELECT * FROM stops WHERE trip_id = ? ORDER BY sort_order ASC, created_at ASC')
      .bind(trip.id)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(
      'SELECT id, trip_id, day_id, stop_id, storage_key, storage_backend, mime_type, byte_size, width, height, caption, lat, lng, taken_at, sort_order, created_at FROM photos WHERE trip_id = ? ORDER BY sort_order ASC, taken_at ASC, created_at ASC'
    )
      .bind(trip.id)
      .all<Record<string, unknown>>(),
  ]);

  const stopsByDay = new Map<string, Record<string, unknown>[]>();
  for (const s of stopsRes.results) {
    const key = String(s.day_id);
    if (!stopsByDay.has(key)) stopsByDay.set(key, []);
    stopsByDay.get(key)!.push(s);
  }

  const photosByDay = new Map<string, Record<string, unknown>[]>();
  let coverUrl: string | null = null;
  for (const p of photosRes.results) {
    const url = mediaUrl(c.req.url, String(p.storage_key));
    const enriched = { ...p, url };
    if (p.id === trip.cover_photo_id) coverUrl = url;
    const key = String(p.day_id);
    if (!photosByDay.has(key)) photosByDay.set(key, []);
    photosByDay.get(key)!.push(enriched);
  }
  if (!coverUrl && photosRes.results.length > 0) {
    coverUrl = mediaUrl(c.req.url, String(photosRes.results[0].storage_key));
  }

  const days = daysRes.results.map((d) => ({
    ...d,
    stops: stopsByDay.get(String(d.id)) ?? [],
    photos: photosByDay.get(String(d.id)) ?? [],
  }));

  return c.json({
    trip: {
      ...trip,
      is_public: Boolean(trip.is_public),
      cover_url: coverUrl,
    },
    days,
    is_owner: isOwner,
  });
});

app.patch('/api/trips/:id', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<Record<string, unknown>>();
  if (!existing) return c.json({ error: 'Viaje no encontrado.' }, 404);

  const body = await c.req.json().catch(() => null);
  const title =
    body?.title !== undefined ? String(body.title).trim().slice(0, 120) : String(existing.title);
  if (!title) return c.json({ error: 'El título no puede estar vacío.' }, 400);

  let slug = String(existing.slug);
  if (body?.slug !== undefined) {
    const candidate = slugify(String(body.slug));
    if (candidate && candidate !== slug) {
      const collision = await c.env.DB.prepare('SELECT id FROM trips WHERE slug = ? AND id != ?')
        .bind(candidate, id)
        .first();
      if (collision) return c.json({ error: 'Ese link público ya está en uso.' }, 409);
      slug = candidate;
    }
  }

  const subtitle =
    body?.subtitle !== undefined ? String(body.subtitle).trim().slice(0, 160) : String(existing.subtitle);
  const description =
    body?.description !== undefined
      ? String(body.description).trim().slice(0, 2000)
      : String(existing.description);
  const startDate =
    body?.start_date !== undefined
      ? body.start_date
        ? String(body.start_date).slice(0, 10)
        : null
      : (existing.start_date as string | null);
  const endDate =
    body?.end_date !== undefined
      ? body.end_date
        ? String(body.end_date).slice(0, 10)
        : null
      : (existing.end_date as string | null);
  const isPublic =
    body?.is_public !== undefined ? (body.is_public ? 1 : 0) : Number(existing.is_public);
  const coverPhotoId =
    body?.cover_photo_id !== undefined
      ? (body.cover_photo_id as string | null)
      : (existing.cover_photo_id as string | null);
  const accentColor =
    body?.accent_color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(body.accent_color))
      ? String(body.accent_color)
      : String(existing.accent_color || '#dc2626');

  await c.env.DB.prepare(
    `UPDATE trips
     SET title = ?, slug = ?, subtitle = ?, description = ?, start_date = ?, end_date = ?,
         is_public = ?, cover_photo_id = ?, accent_color = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ? AND user_id = ?`
  )
    .bind(
      title,
      slug,
      subtitle,
      description,
      startDate,
      endDate,
      isPublic,
      coverPhotoId,
      accentColor,
      id,
      user.id
    )
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM trips WHERE id = ?').bind(id).first();
  return c.json({ trip: { ...updated, is_public: Boolean(isPublic) } });
});

app.delete('/api/trips/:id', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT id FROM trips WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first();
  if (!existing) return c.json({ error: 'Viaje no encontrado.' }, 404);

  const photos = await c.env.DB.prepare(
    'SELECT storage_key, storage_backend FROM photos WHERE trip_id = ?'
  )
    .bind(id)
    .all<{ storage_key: string; storage_backend: string }>();

  for (const p of photos.results) {
    await deletePhotoBinary(c.env, p.storage_key, p.storage_backend);
  }

  await c.env.DB.prepare('DELETE FROM trips WHERE id = ? AND user_id = ?').bind(id, user.id).run();
  return c.json({ ok: true });
});

// ======================== DAYS ========================

app.post('/api/trips/:tripId/days', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const tripId = c.req.param('tripId');
  const trip = await c.env.DB.prepare('SELECT id FROM trips WHERE id = ? AND user_id = ?')
    .bind(tripId, user.id)
    .first();
  if (!trip) return c.json({ error: 'Viaje no encontrado.' }, 404);

  const body = await c.req.json().catch(() => null);
  const title = String(body?.title || '').trim();
  if (!title) return c.json({ error: 'El título del día es obligatorio.' }, 400);

  let dayNumber = Number(body?.day_number);
  if (!Number.isInteger(dayNumber) || dayNumber < 1) {
    const maxRow = await c.env.DB.prepare(
      'SELECT COALESCE(MAX(day_number), 0) AS max_num FROM days WHERE trip_id = ?'
    )
      .bind(tripId)
      .first<{ max_num: number }>();
    dayNumber = (maxRow?.max_num ?? 0) + 1;
  }

  const id = randomId('day');
  const date = body?.date ? String(body.date).slice(0, 10) : null;
  const summary = String(body?.summary || '').trim().slice(0, 300);
  const chronicle = String(body?.chronicle || '').trim().slice(0, 20000);
  const baseCity = String(body?.base_city || '').trim().slice(0, 120);
  const hotel = String(body?.hotel || '').trim().slice(0, 200);
  const transportMode = normalizeTransport(body?.transport_mode, 'train');
  const lat = clampNumber(body?.lat, -90, 90);
  const lng = clampNumber(body?.lng, -180, 180);
  const zoom = clampNumber(body?.zoom, 2, 19) ?? 12.2;
  const pitch = clampNumber(body?.pitch, 0, 60) ?? 45;
  const bearing = clampNumber(body?.bearing, -180, 180) ?? 0;

  await c.env.DB.prepare(
    `INSERT INTO days (id, trip_id, day_number, date, title, summary, chronicle, base_city, hotel, transport_mode, lat, lng, zoom, pitch, bearing)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      tripId,
      dayNumber,
      date,
      title.slice(0, 160),
      summary,
      chronicle,
      baseCity,
      hotel,
      transportMode,
      lat,
      lng,
      zoom,
      pitch,
      bearing
    )
    .run();

  await c.env.DB.prepare(
    "UPDATE trips SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
  )
    .bind(tripId)
    .run();

  const day = await c.env.DB.prepare('SELECT * FROM days WHERE id = ?').bind(id).first();
  return c.json({ day: { ...day, stops: [], photos: [] } }, 201);
});

app.patch('/api/days/:id', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(
    `SELECT d.* FROM days d JOIN trips t ON t.id = d.trip_id WHERE d.id = ? AND t.user_id = ? LIMIT 1`
  )
    .bind(id, user.id)
    .first<Record<string, unknown>>();
  if (!existing) return c.json({ error: 'Día no encontrado.' }, 404);

  const body = await c.req.json().catch(() => null);
  const title =
    body?.title !== undefined ? String(body.title).trim().slice(0, 160) : String(existing.title);
  if (!title) return c.json({ error: 'El título no puede estar vacío.' }, 400);

  const dayNumber =
    body?.day_number !== undefined && Number.isInteger(Number(body.day_number))
      ? Math.max(1, Number(body.day_number))
      : Number(existing.day_number);
  const date =
    body?.date !== undefined
      ? body.date
        ? String(body.date).slice(0, 10)
        : null
      : (existing.date as string | null);
  const summary =
    body?.summary !== undefined ? String(body.summary).trim().slice(0, 300) : String(existing.summary);
  const chronicle =
    body?.chronicle !== undefined
      ? String(body.chronicle).trim().slice(0, 20000)
      : String(existing.chronicle);
  const baseCity =
    body?.base_city !== undefined
      ? String(body.base_city).trim().slice(0, 120)
      : String(existing.base_city);
  const hotel =
    body?.hotel !== undefined ? String(body.hotel).trim().slice(0, 200) : String(existing.hotel);
  const transportMode =
    body?.transport_mode !== undefined
      ? normalizeTransport(body.transport_mode)
      : normalizeTransport(existing.transport_mode);
  const lat = body?.lat !== undefined ? clampNumber(body.lat, -90, 90) : (existing.lat as number | null);
  const lng = body?.lng !== undefined ? clampNumber(body.lng, -180, 180) : (existing.lng as number | null);
  const zoom = body?.zoom !== undefined ? clampNumber(body.zoom, 2, 19) ?? 12.2 : Number(existing.zoom ?? 12.2);
  const pitch = body?.pitch !== undefined ? clampNumber(body.pitch, 0, 60) ?? 45 : Number(existing.pitch ?? 45);
  const bearing =
    body?.bearing !== undefined ? clampNumber(body.bearing, -180, 180) ?? 0 : Number(existing.bearing ?? 0);

  await c.env.DB.prepare(
    `UPDATE days
     SET day_number = ?, date = ?, title = ?, summary = ?, chronicle = ?, base_city = ?,
         hotel = ?, transport_mode = ?, lat = ?, lng = ?, zoom = ?, pitch = ?, bearing = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`
  )
    .bind(
      dayNumber,
      date,
      title,
      summary,
      chronicle,
      baseCity,
      hotel,
      transportMode,
      lat,
      lng,
      zoom,
      pitch,
      bearing,
      id
    )
    .run();

  await c.env.DB.prepare(
    "UPDATE trips SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
  )
    .bind(existing.trip_id)
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM days WHERE id = ?').bind(id).first();
  return c.json({ day: updated });
});

app.delete('/api/days/:id', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(
    `SELECT d.id, d.trip_id FROM days d JOIN trips t ON t.id = d.trip_id WHERE d.id = ? AND t.user_id = ? LIMIT 1`
  )
    .bind(id, user.id)
    .first<{ id: string; trip_id: string }>();
  if (!existing) return c.json({ error: 'Día no encontrado.' }, 404);

  const photos = await c.env.DB.prepare(
    'SELECT storage_key, storage_backend FROM photos WHERE day_id = ?'
  )
    .bind(id)
    .all<{ storage_key: string; storage_backend: string }>();
  for (const p of photos.results) {
    await deletePhotoBinary(c.env, p.storage_key, p.storage_backend);
  }

  await c.env.DB.prepare('DELETE FROM days WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

// ======================== STOPS ========================

app.post('/api/days/:dayId/stops', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const dayId = c.req.param('dayId');
  const day = await c.env.DB.prepare(
    `SELECT d.id, d.trip_id FROM days d JOIN trips t ON t.id = d.trip_id WHERE d.id = ? AND t.user_id = ? LIMIT 1`
  )
    .bind(dayId, user.id)
    .first<{ id: string; trip_id: string }>();
  if (!day) return c.json({ error: 'Día no encontrado.' }, 404);

  const body = await c.req.json().catch(() => null);
  const name = String(body?.name || '').trim();
  const lat = clampNumber(body?.lat, -90, 90);
  const lng = clampNumber(body?.lng, -180, 180);
  if (!name || lat === null || lng === null) {
    return c.json({ error: 'Nombre y coordenadas de la parada son obligatorios.' }, 400);
  }

  const maxOrder = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM stops WHERE day_id = ?'
  )
    .bind(dayId)
    .first<{ max_order: number }>();

  const id = randomId('stp');
  const category = normalizeCategory(body?.category);
  const notes = String(body?.notes || '').trim().slice(0, 1000);
  const transport = normalizeTransport(body?.transport_to_here, 'walk');
  const visitedAt = body?.visited_at ? String(body.visited_at).slice(0, 32) : null;

  await c.env.DB.prepare(
    `INSERT INTO stops (id, day_id, trip_id, name, category, notes, lat, lng, transport_to_here, visited_at, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      dayId,
      day.trip_id,
      name.slice(0, 120),
      category,
      notes,
      lat,
      lng,
      transport,
      visitedAt,
      (maxOrder?.max_order ?? -1) + 1
    )
    .run();

  const stop = await c.env.DB.prepare('SELECT * FROM stops WHERE id = ?').bind(id).first();
  return c.json({ stop }, 201);
});

app.delete('/api/stops/:id', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(
    `SELECT s.id FROM stops s JOIN trips t ON t.id = s.trip_id WHERE s.id = ? AND t.user_id = ? LIMIT 1`
  )
    .bind(id, user.id)
    .first();
  if (!existing) return c.json({ error: 'Parada no encontrada.' }, 404);

  await c.env.DB.prepare('DELETE FROM stops WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

// ======================== PHOTOS ========================

app.post('/api/days/:dayId/photos', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const dayId = c.req.param('dayId');
  const day = await c.env.DB.prepare(
    `SELECT d.id, d.trip_id, d.lat, d.lng, t.cover_photo_id
     FROM days d JOIN trips t ON t.id = d.trip_id
     WHERE d.id = ? AND t.user_id = ? LIMIT 1`
  )
    .bind(dayId, user.id)
    .first<{
      id: string;
      trip_id: string;
      lat: number | null;
      lng: number | null;
      cover_photo_id: string | null;
    }>();
  if (!day) return c.json({ error: 'Día no encontrado.' }, 404);

  const formData = await c.req.formData().catch(() => null);
  if (!formData) return c.json({ error: 'Enviá el archivo como multipart/form-data.' }, 400);

  const rawFile = formData.get('file') as unknown;
  if (
    !rawFile ||
    typeof rawFile === 'string' ||
    typeof (rawFile as Blob).arrayBuffer !== 'function'
  ) {
    return c.json({ error: 'Falta el archivo de foto.' }, 400);
  }
  const file = rawFile as Blob;

  const maxBytes = Number(c.env.MAX_PHOTO_BYTES || 600_000);
  if (file.size === 0 || file.size > maxBytes) {
    return c.json(
      { error: `La foto comprimida debe pesar menos de ${Math.round(maxBytes / 1024)} KB.` },
      413
    );
  }

  const bytes = await file.arrayBuffer();
  const detectedMime = detectImageMime(bytes);
  if (!detectedMime) {
    return c.json({ error: 'El archivo no es una imagen válida (WebP, JPEG, PNG o AVIF).' }, 400);
  }

  // Hard anti-abuse R2 caps: daily Class A writes, per-user photo count, and global storage ceiling (5 GB = 50% of R2 free tier)
  const maxUploadsPerDay = Number(c.env.MAX_UPLOADS_PER_DAY || 150);
  const maxPhotosPerUser = Number(c.env.MAX_PHOTOS_PER_USER || 2000);
  const maxTotalBytes = Number(c.env.MAX_TOTAL_STORAGE_BYTES || 5_000_000_000);

  const [usageStats, userStats] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
         COALESCE(SUM(byte_size), 0) AS total_bytes,
         SUM(CASE WHEN created_at >= strftime('%Y-%m-%dT00:00:00Z', 'now') THEN 1 ELSE 0 END) AS today_uploads
       FROM photos`
    ).first<{ total_bytes: number; today_uploads: number | null }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM photos WHERE user_id = ?')
      .bind(user.id)
      .first<{ count: number }>(),
  ]);

  if ((usageStats?.today_uploads ?? 0) >= maxUploadsPerDay) {
    return c.json(
      { error: `Límite diario de seguridad alcanzado (${maxUploadsPerDay} fotos/día).` },
      429
    );
  }
  if ((userStats?.count ?? 0) >= maxPhotosPerUser) {
    return c.json(
      { error: `Límite de seguridad por cuenta alcanzado (${maxPhotosPerUser} fotos).` },
      429
    );
  }
  if ((usageStats?.total_bytes ?? 0) + bytes.byteLength > maxTotalBytes) {
    return c.json(
      { error: 'Límite global de almacenamiento gratuito alcanzado (5 GB).' },
      507
    );
  }

  const mimeType = detectedMime;
  const photoId = randomId('pht');
  const ext =
    mimeType === 'image/jpeg'
      ? 'jpg'
      : mimeType === 'image/png'
        ? 'png'
        : mimeType === 'image/avif'
          ? 'avif'
          : 'webp';
  const storageKey = `trips/${day.trip_id}/${day.id}/${photoId}.${ext}`;

  const backend = await putPhotoBinary(c.env, storageKey, bytes, mimeType);

  const caption = String(formData.get('caption') || '').trim().slice(0, 300);
  const lat = clampNumber(formData.get('lat'), -90, 90);
  const lng = clampNumber(formData.get('lng'), -180, 180);
  const takenAt = formData.get('taken_at') ? String(formData.get('taken_at')).slice(0, 40) : null;
  const width = clampNumber(formData.get('width'), 1, 12000);
  const height = clampNumber(formData.get('height'), 1, 12000);
  const stopId = formData.get('stop_id') ? String(formData.get('stop_id')) : null;
  const applyGpsToDay = String(formData.get('apply_gps_to_day') || '') === 'true';

  const maxOrder = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM photos WHERE day_id = ?'
  )
    .bind(dayId)
    .first<{ max_order: number }>();

  await c.env.DB.prepare(
    `INSERT INTO photos (id, trip_id, day_id, stop_id, user_id, storage_key, storage_backend, mime_type, byte_size, width, height, caption, lat, lng, taken_at, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      photoId,
      day.trip_id,
      dayId,
      stopId,
      user.id,
      storageKey,
      backend,
      mimeType,
      bytes.byteLength,
      width,
      height,
      caption,
      lat,
      lng,
      takenAt,
      (maxOrder?.max_order ?? -1) + 1
    )
    .run();

  if (applyGpsToDay && lat !== null && lng !== null && (day.lat === null || day.lng === null)) {
    await c.env.DB.prepare('UPDATE days SET lat = ?, lng = ? WHERE id = ?')
      .bind(lat, lng, dayId)
      .run();
  }

  if (!day.cover_photo_id) {
    await c.env.DB.prepare('UPDATE trips SET cover_photo_id = ? WHERE id = ?')
      .bind(photoId, day.trip_id)
      .run();
  }

  const photo = await c.env.DB.prepare('SELECT * FROM photos WHERE id = ?')
    .bind(photoId)
    .first<Record<string, unknown>>();
  return c.json({ photo: { ...photo, url: mediaUrl(c.req.url, storageKey) } }, 201);
});

app.patch('/api/photos/:id', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(
    'SELECT * FROM photos WHERE id = ? AND user_id = ? LIMIT 1'
  )
    .bind(id, user.id)
    .first<Record<string, unknown>>();
  if (!existing) return c.json({ error: 'Foto no encontrada.' }, 404);

  const body = await c.req.json().catch(() => null);
  const caption =
    body?.caption !== undefined ? String(body.caption).trim().slice(0, 300) : String(existing.caption);
  const dayId = body?.day_id !== undefined ? String(body.day_id) : String(existing.day_id);

  await c.env.DB.prepare('UPDATE photos SET caption = ?, day_id = ? WHERE id = ? AND user_id = ?')
    .bind(caption, dayId, id, user.id)
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM photos WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();
  return c.json({
    photo: { ...updated, url: mediaUrl(c.req.url, String(updated?.storage_key || '')) },
  });
});

app.delete('/api/photos/:id', async (c) => {
  const user = await getAuthUser(c);
  if (!user) return c.json({ error: 'No autorizado.' }, 401);

  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(
    'SELECT id, storage_key, storage_backend FROM photos WHERE id = ? AND user_id = ? LIMIT 1'
  )
    .bind(id, user.id)
    .first<{ id: string; storage_key: string; storage_backend: string }>();
  if (!existing) return c.json({ error: 'Foto no encontrada.' }, 404);

  await deletePhotoBinary(c.env, existing.storage_key, existing.storage_backend);
  await c.env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(id).run();
  const cacheKey = new Request(new URL(c.req.url).origin + `/media/${existing.storage_key}`, {
    method: 'GET',
  });
  c.executionCtx.waitUntil(caches.default.delete(cacheKey));
  return c.json({ ok: true });
});

// ======================== MEDIA SERVING ========================

app.get('/media/*', async (c) => {
  const key = c.req.path.replace(/^\/media\//, '');
  // Reject any malformed path BEFORE touching D1 or R2 (blocks random scanner amplification)
  if (!VALID_STORAGE_KEY_RE.test(key)) return c.notFound();

  // Check Cloudflare Edge Cache first for public immutable images (0 R2 Class B ops on cache hit!)
  const cache = caches.default;
  const cacheKey = new Request(new URL(c.req.url).origin + `/media/${key}`, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  const meta = await c.env.DB.prepare(
    `SELECT p.storage_key, p.storage_backend, t.is_public, t.user_id
     FROM photos p JOIN trips t ON t.id = p.trip_id
     WHERE p.storage_key = ? LIMIT 1`
  )
    .bind(key)
    .first<{ storage_key: string; storage_backend: string; is_public: number; user_id: string }>();

  if (!meta) return c.notFound();

  if (!meta.is_public) {
    const user = await getAuthUser(c);
    if (!user || user.id !== meta.user_id) {
      return c.notFound();
    }
  }

  const media = await getPhotoBinary(c.env, meta.storage_key, meta.storage_backend);
  if (!media) return c.notFound();

  const res = new Response(media.body, {
    headers: {
      'Content-Type': media.mimeType,
      'Cache-Control': meta.is_public
        ? 'public, max-age=31536000, immutable'
        : 'private, no-store',
      'X-Storage-Backend': meta.storage_backend,
      'Access-Control-Allow-Origin': '*',
    },
  });

  if (meta.is_public) {
    c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
  }

  return res;
});

// ======================== ADMIN R2 MIGRATION ========================

app.post('/api/admin/migrate-to-r2', async (c) => {
  const user = await getAuthUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Solo admin.' }, 403);
  try {
    const res = await migrateD1BlobsToR2(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Error al migrar.' }, 400);
  }
});

// ======================== SHAREABLE OG PREVIEW REDIRECT (/t/:slug) ========================

app.get('/t/:slug', async (c) => {
  const slug = c.req.param('slug');
  const frontendBase = (c.env.FRONTEND_URL || 'https://sebiglesias.com.ar/travel-diary/').replace(
    /\/+$/,
    ''
  );
  const targetUrl = `${frontendBase}/?t=${encodeURIComponent(slug)}`;

  const trip = await c.env.DB.prepare(
    `SELECT t.title, t.subtitle, t.description, t.is_public,
       (SELECT p.storage_key FROM photos p WHERE p.id = t.cover_photo_id LIMIT 1) AS cover_key
     FROM trips t WHERE t.slug = ? LIMIT 1`
  )
    .bind(slug)
    .first<{
      title: string;
      subtitle: string;
      description: string;
      is_public: number;
      cover_key: string | null;
    }>();

  const title = trip?.is_public ? `${trip.title} — Travel Diary` : 'Travel Diary';
  const desc = trip?.is_public
    ? trip.subtitle || trip.description || 'Diario de viaje interactivo con mapa.'
    : 'Diario de viaje interactivo con mapa.';
  const ogImg =
    trip?.is_public && trip.cover_key
      ? mediaUrl(c.req.url, trip.cover_key)
      : `${frontendBase}/icon.svg`;

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(desc)}" />
  <meta property="og:image" content="${escapeHtml(ogImg)}" />
  <meta property="og:url" content="${escapeHtml(targetUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta http-equiv="refresh" content="0;url=${escapeHtml(targetUrl)}" />
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</head>
<body>
  <p>Redirigiendo a <a href="${escapeHtml(targetUrl)}">${escapeHtml(title)}</a>…</p>
</body>
</html>`;

  return c.html(html);
});

app.get('/', (c) => {
  const frontendBase = c.env.FRONTEND_URL || 'https://sebiglesias.com.ar/travel-diary/';
  return c.redirect(frontendBase, 302);
});

export default app;
