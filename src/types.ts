export type TransportMode =
  | 'flight'
  | 'shinkansen'
  | 'train'
  | 'bus'
  | 'ferry'
  | 'car'
  | 'walk';

export type StopCategory =
  | 'sight'
  | 'food'
  | 'hotel'
  | 'tcg'
  | 'transport'
  | 'nature'
  | 'shopping';

export interface User {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  role: string;
}

export interface TripSummary {
  id: string;
  user_id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  cover_photo_id: string | null;
  cover_url: string | null;
  start_date: string | null;
  end_date: string | null;
  is_public: boolean;
  accent_color: string;
  day_count?: number;
  photo_count?: number;
  author_name?: string;
}

export interface Stop {
  id: string;
  day_id: string;
  trip_id: string;
  name: string;
  category: StopCategory;
  notes: string;
  lat: number;
  lng: number;
  transport_to_here: TransportMode;
  visited_at: string | null;
  sort_order: number;
}

export interface Photo {
  id: string;
  trip_id: string;
  day_id: string;
  stop_id: string | null;
  storage_key: string;
  storage_backend: 'r2' | 'd1';
  mime_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  caption: string;
  lat: number | null;
  lng: number | null;
  taken_at: string | null;
  sort_order: number;
  url: string;
}

export interface TripDay {
  id: string;
  trip_id: string;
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
  stops: Stop[];
  photos: Photo[];
}

export interface TripDetailResponse {
  trip: TripSummary;
  days: TripDay[];
  is_owner: boolean;
}

export interface HealthInfo {
  ok: boolean;
  app: string;
  storage: 'r2' | 'd1';
  r2_enabled: boolean;
  registration_enabled?: boolean;
}

export type MapStyleId = 'auto' | 'liberty' | 'dark' | 'positron' | 'bright';
export type ThemePreference = 'system' | 'light' | 'dark';
