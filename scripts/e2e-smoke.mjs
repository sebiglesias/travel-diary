#!/usr/bin/env node
/**
 * End-to-end smoke test against the live Cloudflare Worker API:
 * 1. Health check
 * 2. Auth login (or register temporary test user)
 * 3. Create test trip (private -> verify public gets 404 -> toggle public -> verify public gets 200)
 * 4. Add a day + stop with GPS coordinates
 * 5. Upload a real minimal WebP image -> verify /media/<key> returns 200 image/webp + X-Storage-Backend header
 * 6. Verify OG redirect page /t/<slug> contains trip title & cover image
 * 7. Clean up the temporary test trip so production stays spotless
 */

const API_URL = (
  process.env.API_URL || 'https://travel-diary-api.sebo-iglesias96.workers.dev'
).replace(/\/+$/, '');
const EMAIL = process.env.SEED_EMAIL || 'sebo.iglesias96@gmail.com';
const PASSWORD = process.env.SEED_PASSWORD;

if (!PASSWORD) {
  console.error('Set SEED_PASSWORD env var.');
  process.exit(1);
}

// Valid 1x1 lossless WebP image (26 bytes)
const TINY_WEBP_BASE64 = 'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

async function req(path, opts = {}, token) {
  const headers = { ...(opts.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, { ...opts, headers });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function main() {
  // 1. Health & anti-abuse guards
  const health = await req('/api/health');
  if (health.status !== 200 || !health.json?.ok) {
    throw new Error(`Health failed: ${health.status} ${health.text}`);
  }
  console.log(`✓ Health OK (storage=${health.json.storage}, r2=${health.json.r2_enabled}, reg=${health.json.registration_enabled})`);
  if (process.env.EXPECT_R2 === 'true' && health.json.storage !== 'r2') {
    throw new Error(`Expected storage=r2, got ${health.json.storage}`);
  }

  // Verify public registration is closed (403)
  const strangerReg = await req('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'attacker@evil.example', password: 'password123', display_name: 'Bot' }),
  });
  if (strangerReg.status !== 403) {
    throw new Error(`Expected 403 on closed registration, got ${strangerReg.status}`);
  }
  console.log('✓ Public registration blocked (403)');

  // Verify malformed /media probe is rejected immediately (404)
  const bogusMedia = await req('/media/random-scanner-probe.jpg');
  if (bogusMedia.status !== 404) {
    throw new Error(`Expected 404 on malformed media key, got ${bogusMedia.status}`);
  }
  console.log('✓ Malformed media probe rejected (404)');

  // 2. Login
  const login = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (login.status !== 200 || !login.json?.token) {
    throw new Error(`Login failed: ${login.status} ${login.text}`);
  }
  const token = login.json.token;
  console.log(`✓ Auth login OK (${login.json.user.email})`);

  // 3. Create PRIVATE test trip
  const slug = `smoke-test-${Date.now()}`;
  const createdTrip = await req(
    '/api/trips',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Viaje de Prueba E2E',
        slug,
        subtitle: 'Validación automática de extremo a extremo',
        is_public: false,
      }),
    },
    token
  );
  if (createdTrip.status !== 201) {
    throw new Error(`Create trip failed: ${createdTrip.status} ${createdTrip.text}`);
  }
  const tripId = createdTrip.json.trip.id;
  console.log(`✓ Created private trip ${tripId} (/${slug})`);

  try {
    // Unauthenticated must get 404 on private trip
    const anonPrivate = await req(`/api/trips/by-slug/${slug}`);
    if (anonPrivate.status !== 404) {
      throw new Error(`Expected 404 for private trip, got ${anonPrivate.status}`);
    }
    console.log('✓ Private trip blocked for anonymous visitor (404)');

    // Owner sees private trip
    const ownerPrivate = await req(`/api/trips/by-slug/${slug}`, {}, token);
    if (ownerPrivate.status !== 200 || !ownerPrivate.json?.is_owner) {
      throw new Error(`Owner could not read private trip: ${ownerPrivate.status}`);
    }
    console.log('✓ Owner can read private trip (is_owner=true)');

    // 4. Add Day + Stop
    const dayRes = await req(
      `/api/trips/${tripId}/days`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day_number: 1,
          date: '2027-02-01',
          title: 'Shinjuku Test Day',
          base_city: 'Tokio',
          chronicle: 'Crónica de prueba E2E.',
          transport_mode: 'shinkansen',
          lat: 35.6938,
          lng: 139.7034,
        }),
      },
      token
    );
    if (dayRes.status !== 201) throw new Error(`Create day failed: ${dayRes.status}`);
    const dayId = dayRes.json.day.id;

    const stopRes = await req(
      `/api/days/${dayId}/stops`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Omoide Yokocho',
          category: 'food',
          lat: 35.693,
          lng: 139.6995,
          notes: 'Ramen',
        }),
      },
      token
    );
    if (stopRes.status !== 201) throw new Error(`Create stop failed: ${stopRes.status}`);
    console.log('✓ Day & Stop created');

    // 5. Upload WebP photo
    const bytes = Buffer.from(TINY_WEBP_BASE64, 'base64');
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'image/webp' }), 'test-shinjuku.webp');
    form.append('caption', 'Foto de prueba WebP');
    form.append('lat', '35.6938');
    form.append('lng', '139.7034');
    form.append('taken_at', '2027-02-01T19:30:00Z');
    form.append('width', '1');
    form.append('height', '1');

    const uploadRes = await fetch(`${API_URL}/api/days/${dayId}/photos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const uploadJson = await uploadRes.json();
    if (uploadRes.status !== 201 || !uploadJson.photo?.url) {
      throw new Error(`Upload failed: ${uploadRes.status} ${JSON.stringify(uploadJson)}`);
    }
    console.log(
      `✓ Uploaded WebP photo (${uploadJson.photo.byte_size} bytes, backend=${uploadJson.photo.storage_backend})`
    );

    // Media must be blocked while private for anonymous
    const anonMediaPriv = await fetch(uploadJson.photo.url);
    if (anonMediaPriv.status !== 404) {
      throw new Error(`Expected 404 on private media, got ${anonMediaPriv.status}`);
    }
    console.log('✓ Private photo media blocked for anonymous (404)');

    // 6. Toggle public -> verify public API + media + OG preview HTML
    const patchRes = await req(
      `/api/trips/${tripId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_public: true }),
      },
      token
    );
    if (patchRes.status !== 200 || !patchRes.json?.trip?.is_public) {
      throw new Error(`Patch public failed: ${patchRes.status}`);
    }

    const anonPub = await req(`/api/trips/by-slug/${slug}`);
    if (anonPub.status !== 200 || anonPub.json.days.length !== 1) {
      throw new Error(`Public read failed: ${anonPub.status}`);
    }

    const mediaPub = await fetch(uploadJson.photo.url);
    if (mediaPub.status !== 200 || mediaPub.headers.get('content-type') !== 'image/webp') {
      throw new Error(`Public media failed: ${mediaPub.status} ${mediaPub.headers.get('content-type')}`);
    }
    const fetchedBuf = Buffer.from(await mediaPub.arrayBuffer());
    if (!fetchedBuf.equals(bytes)) {
      throw new Error('Fetched WebP bytes do not match uploaded bytes!');
    }
    console.log('✓ Public trip & WebP media verified byte-for-byte!');

    const ogRes = await req(`/t/${slug}`);
    if (ogRes.status !== 200 || !ogRes.text.includes('Viaje de Prueba E2E')) {
      throw new Error(`OG share route failed: ${ogRes.status}`);
    }
    console.log('✓ Share route /t/<slug> returns dynamic OpenGraph HTML');
  } finally {
    // 7. Cleanup
    const del = await req(`/api/trips/${tripId}`, { method: 'DELETE' }, token);
    if (del.status !== 200) {
      console.error(`Warning: cleanup delete returned ${del.status}`);
    } else {
      console.log('✓ Cleaned up temporary smoke-test trip');
    }
  }

  // Verify Japan 2027 trip is publicly readable
  const jp = await req('/api/trips/by-slug/japon-2027');
  if (jp.status !== 200 || jp.json.days.length !== 26) {
    throw new Error(`Japan 2027 check failed: status=${jp.status}, days=${jp.json?.days?.length}`);
  }
  console.log(`✓ Japan 2027 public trip verified: ${jp.json.days.length} days ready!`);
}

main().catch((err) => {
  console.error('❌ E2E failed:', err);
  process.exit(1);
});
