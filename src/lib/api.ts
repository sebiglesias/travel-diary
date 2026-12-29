import type {
  HealthInfo,
  Photo,
  Stop,
  StopCategory,
  TransportMode,
  TripDay,
  TripDetailResponse,
  TripSummary,
  User,
} from '../types';

export const API_BASE = (
  import.meta.env.VITE_API_URL || 'https://travel-diary-api.sebo-iglesias96.workers.dev'
).replace(/\/+$/, '');

const TOKEN_KEY = 'travel_diary_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getStoredToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Error ${res.status}`);
  }
  return data as T;
}

export const api = {
  health: () => request<HealthInfo>('/api/health'),

  me: () => request<{ user: User | null }>('/api/auth/me'),

  register: async (payload: { email: string; password: string; display_name: string }) => {
    const res = await request<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    return res;
  },

  login: async (payload: { email: string; password: string }) => {
    const res = await request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(res.token);
    return res;
  },

  logout: async () => {
    try {
      await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },

  featuredTrip: () =>
    request<{ trip: { slug: string; title: string; subtitle: string } | null }>(
      '/api/public/featured'
    ),

  listTrips: () => request<{ trips: TripSummary[] }>('/api/trips'),

  getTripBySlug: (slug: string) =>
    request<TripDetailResponse>(`/api/trips/by-slug/${encodeURIComponent(slug)}`),

  createTrip: (payload: {
    title: string;
    subtitle?: string;
    description?: string;
    slug?: string;
    start_date?: string | null;
    end_date?: string | null;
    is_public?: boolean;
    accent_color?: string;
  }) =>
    request<{ trip: TripSummary }>('/api/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTrip: (
    id: string,
    payload: Partial<{
      title: string;
      subtitle: string;
      description: string;
      slug: string;
      start_date: string | null;
      end_date: string | null;
      is_public: boolean;
      cover_photo_id: string | null;
      accent_color: string;
    }>
  ) =>
    request<{ trip: TripSummary }>(`/api/trips/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTrip: (id: string) =>
    request<{ ok: boolean }>(`/api/trips/${id}`, { method: 'DELETE' }),

  createDay: (
    tripId: string,
    payload: {
      day_number?: number;
      date?: string | null;
      title: string;
      summary?: string;
      chronicle?: string;
      base_city?: string;
      hotel?: string;
      transport_mode?: TransportMode;
      lat?: number | null;
      lng?: number | null;
      zoom?: number;
      pitch?: number;
      bearing?: number;
    }
  ) =>
    request<{ day: TripDay }>(`/api/trips/${tripId}/days`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDay: (
    dayId: string,
    payload: Partial<{
      day_number: number;
      date: string | null;
      title: string;
      summary: string;
      chronicle: string;
      base_city: string;
      hotel: string;
      transport_mode: TransportMode;
      lat: number | null;
      lng: number | null;
      zoom: number;
      pitch: number;
      bearing: number;
    }>
  ) =>
    request<{ day: TripDay }>(`/api/days/${dayId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteDay: (dayId: string) =>
    request<{ ok: boolean }>(`/api/days/${dayId}`, { method: 'DELETE' }),

  createStop: (
    dayId: string,
    payload: {
      name: string;
      category?: StopCategory;
      notes?: string;
      lat: number;
      lng: number;
      transport_to_here?: TransportMode;
      visited_at?: string | null;
    }
  ) =>
    request<{ stop: Stop }>(`/api/days/${dayId}/stops`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteStop: (stopId: string) =>
    request<{ ok: boolean }>(`/api/stops/${stopId}`, { method: 'DELETE' }),

  uploadPhoto: (
    dayId: string,
    blob: Blob,
    meta: {
      filename: string;
      caption?: string;
      lat?: number | null;
      lng?: number | null;
      taken_at?: string | null;
      width?: number | null;
      height?: number | null;
      stop_id?: string | null;
      apply_gps_to_day?: boolean;
    }
  ) => {
    const form = new FormData();
    form.append('file', blob, meta.filename);
    if (meta.caption) form.append('caption', meta.caption);
    if (meta.lat != null) form.append('lat', String(meta.lat));
    if (meta.lng != null) form.append('lng', String(meta.lng));
    if (meta.taken_at) form.append('taken_at', meta.taken_at);
    if (meta.width != null) form.append('width', String(meta.width));
    if (meta.height != null) form.append('height', String(meta.height));
    if (meta.stop_id) form.append('stop_id', meta.stop_id);
    if (meta.apply_gps_to_day) form.append('apply_gps_to_day', 'true');
    return request<{ photo: Photo }>(`/api/days/${dayId}/photos`, {
      method: 'POST',
      body: form,
    });
  },

  updatePhoto: (photoId: string, payload: { caption?: string; day_id?: string }) =>
    request<{ photo: Photo }>(`/api/photos/${photoId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deletePhoto: (photoId: string) =>
    request<{ ok: boolean }>(`/api/photos/${photoId}`, { method: 'DELETE' }),
};
