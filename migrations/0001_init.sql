-- TabiMap multi-user-ready D1 schema (SQLite)
-- Entities: users, sessions, trips, days, stops, photos, photo_blobs (R2 fallback)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user', -- 'admin' | 'user'
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  cover_photo_id TEXT,
  start_date TEXT,
  end_date TEXT,
  is_public INTEGER NOT NULL DEFAULT 1, -- 1 = public link /t/<slug>, 0 = owner only
  accent_color TEXT NOT NULL DEFAULT '#dc2626',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id);
CREATE INDEX IF NOT EXISTS idx_trips_slug ON trips(slug);

CREATE TABLE IF NOT EXISTS days (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL,
  date TEXT, -- YYYY-MM-DD
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  chronicle TEXT NOT NULL DEFAULT '',
  base_city TEXT NOT NULL DEFAULT '',
  hotel TEXT NOT NULL DEFAULT '',
  transport_mode TEXT NOT NULL DEFAULT 'train', -- flight | shinkansen | train | bus | ferry | car | walk
  lat REAL,
  lng REAL,
  zoom REAL DEFAULT 12.2,
  pitch REAL DEFAULT 45,
  bearing REAL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_days_trip_num ON days(trip_id, day_number);
CREATE INDEX IF NOT EXISTS idx_days_trip_date ON days(trip_id, date);

CREATE TABLE IF NOT EXISTS stops (
  id TEXT PRIMARY KEY,
  day_id TEXT NOT NULL REFERENCES days(id) ON DELETE CASCADE,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'sight', -- sight | food | hotel | tcg | transport | nature | shopping
  notes TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  transport_to_here TEXT NOT NULL DEFAULT 'walk',
  visited_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_stops_day ON stops(day_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_stops_trip ON stops(trip_id);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_id TEXT NOT NULL REFERENCES days(id) ON DELETE CASCADE,
  stop_id TEXT REFERENCES stops(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  storage_backend TEXT NOT NULL DEFAULT 'd1', -- 'r2' | 'd1'
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  byte_size INTEGER NOT NULL DEFAULT 0,
  width INTEGER,
  height INTEGER,
  caption TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  taken_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_photos_day ON photos(day_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_photos_trip ON photos(trip_id);

CREATE TABLE IF NOT EXISTS photo_blobs (
  storage_key TEXT PRIMARY KEY,
  data BLOB NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
