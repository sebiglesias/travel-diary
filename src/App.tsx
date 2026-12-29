import { useCallback, useEffect, useState } from 'react';
import {
  Compass,
  FolderOpen,
  LogIn,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Settings,
  User as UserIcon,
} from 'lucide-react';
import type {
  HealthInfo,
  MapStyleId,
  Photo,
  Stop,
  ThemePreference,
  TripDay,
  TripSummary,
  User,
} from './types';
import { api, API_BASE } from './lib/api';
import {
  applyThemePreference,
  getResolvedTheme,
  getThemePreference,
  subscribeThemeChanges,
} from './lib/theme';
import { initAriaFormSync } from './lib/a11y';
import {
  cacheTripOffline,
  flushOfflineQueue,
  getCachedTripOffline,
  listOfflineTasks,
} from './lib/offline';
import { MapCanvas } from './components/MapCanvas';
import { TripSidebar } from './components/TripSidebar';
import { LightboxDialog } from './components/LightboxDialog';
import { DayEditorDialog } from './components/DayEditorDialog';
import { TripModal } from './components/TripModal';
import { AuthDialog } from './components/AuthDialog';
import { SettingsDialog } from './components/SettingsDialog';
import { TripsDrawer } from './components/TripsDrawer';

function getSlugFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('t') || params.get('trip');
  if (q) return q.trim();

  const hashMatch = window.location.hash.match(/#\/?t\/([a-z0-9-]+)/i);
  if (hashMatch) return hashMatch[1];

  const pathMatch = window.location.pathname.match(/\/t\/([a-z0-9-]+)/i);
  if (pathMatch) return pathMatch[1];

  return null;
}

function setSlugInUrl(slug: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set('t', slug);
  window.history.replaceState({}, '', url.toString());
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [myTrips, setMyTrips] = useState<TripSummary[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);

  const [slug, setSlug] = useState<string>(() => getSlugFromUrl() || '');
  const [trip, setTrip] = useState<TripSummary | null>(null);
  const [days, setDays] = useState<TripDay[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [focusStop, setFocusStop] = useState<Stop | null>(null);
  const [fitTrigger, setFitTrigger] = useState(0);

  // Theme & Map style
  const [themePref, setThemePref] = useState<ThemePreference>(() => getThemePreference());
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    getResolvedTheme(getThemePreference())
  );
  const [mapStyle, setMapStyle] = useState<MapStyleId>(() => {
    try {
      return (localStorage.getItem('travel_diary_map_style') as MapStyleId) || 'auto';
    } catch {
      return 'auto';
    }
  });

  // Modals
  const [authOpen, setAuthOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tripsOpen, setTripsOpen] = useState(false);
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<TripSummary | null>(null);
  const [dayEditorOpen, setDayEditorOpen] = useState(false);
  const [editingDay, setEditingDay] = useState<TripDay | null>(null);
  const [pickingLocation, setPickingLocation] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Lightbox
  const [lightboxPhotos, setLightboxPhotos] = useState<Photo[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Play Journey mode
  const [isPlaying, setIsPlaying] = useState(false);

  // Offline queue + toast
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const refreshOfflineCount = useCallback(async () => {
    const tasks = await listOfflineTasks();
    setPendingOfflineCount(tasks.length);
  }, []);

  const loadTrip = useCallback(
    async (targetSlug: string, keepDayId?: string) => {
      if (!targetSlug) return;
      setLoading(true);
      setLoadError(null);
      try {
        const data = await api.getTripBySlug(targetSlug);
        setTrip(data.trip);
        setDays(data.days);
        setIsOwner(data.is_owner);
        setSlug(data.trip.slug);
        setSlugInUrl(data.trip.slug);
        document.title = `${data.trip.title} — Travel Diary`;
        cacheTripOffline(data.trip.slug, data);

        setSelectedDayId((prev) => {
          const desired = keepDayId || prev;
          if (desired && data.days.some((d) => d.id === desired)) return desired;
          // Prefer first day inside destination (non-flight) or first day
          return data.days[0]?.id ?? null;
        });
      } catch (err) {
        // Offline cache fallback
        const cached = await getCachedTripOffline(targetSlug);
        if (cached) {
          setTrip(cached.trip);
          setDays(cached.days);
          setIsOwner(cached.is_owner);
          setSelectedDayId((prev) => prev || cached.days[0]?.id || null);
          notify('Mostrando copia offline guardada en tu dispositivo.');
        } else {
          setLoadError(err instanceof Error ? err.message : 'No se pudo cargar el viaje.');
        }
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  const loadUserTrips = useCallback(async () => {
    try {
      const res = await api.listTrips();
      setMyTrips(res.trips);
    } catch {
      setMyTrips([]);
    }
  }, []);

  // Boot app
  useEffect(() => {
    initAriaFormSync();
    refreshOfflineCount();

    const unsubTheme = subscribeThemeChanges(() => {
      const pref = getThemePreference();
      setThemePref(pref);
      setResolvedTheme(getResolvedTheme(pref));
    });

    (async () => {
      const [healthRes, meRes] = await Promise.all([
        api.health().catch(() => null),
        api.me().catch(() => ({ user: null })),
      ]);
      if (healthRes) setHealth(healthRes);
      if (meRes.user) {
        setUser(meRes.user);
        loadUserTrips();
      }

      const initialSlug = getSlugFromUrl();
      if (initialSlug) {
        await loadTrip(initialSlug);
      } else {
        const featured = await api.featuredTrip().catch(() => ({ trip: null }));
        if (featured.trip?.slug) {
          await loadTrip(featured.trip.slug);
        } else {
          setLoading(false);
        }
      }
    })();

    return unsubTheme;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-flush offline queue when browser reconnects
  const handleSyncOffline = useCallback(async () => {
    const res = await flushOfflineQueue();
    await refreshOfflineCount();
    if (res.synced > 0) {
      notify(`Sincronizados ${res.synced} cambio(s) offline.`);
      if (slug) await loadTrip(slug, selectedDayId || undefined);
    } else if (res.failed > 0) {
      notify('Algunos elementos no pudieron sincronizarse. Reintentá más tarde.');
    }
  }, [refreshOfflineCount, notify, slug, loadTrip, selectedDayId]);

  useEffect(() => {
    const onOnline = () => {
      handleSyncOffline();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [handleSyncOffline]);

  // Play Journey timer
  useEffect(() => {
    if (!isPlaying || days.length === 0) return;
    const timer = setInterval(() => {
      setSelectedDayId((curr) => {
        const idx = days.findIndex((d) => d.id === curr);
        const nextIdx = idx >= 0 && idx < days.length - 1 ? idx + 1 : 0;
        if (nextIdx === 0 && idx === days.length - 1) {
          setIsPlaying(false);
        }
        return days[nextIdx].id;
      });
    }, 3200);
    return () => clearInterval(timer);
  }, [isPlaying, days]);

  const handleThemeChange = (pref: ThemePreference) => {
    applyThemePreference(pref);
    setThemePref(pref);
    setResolvedTheme(getResolvedTheme(pref));
  };

  const handleMapStyleChange = (next: MapStyleId) => {
    setMapStyle(next);
    try {
      localStorage.setItem('travel_diary_map_style', next);
    } catch {
      // ignore
    }
  };

  const handleShareTrip = async () => {
    if (!trip) return;
    const shareUrl = `${API_BASE}/t/${trip.slug}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: trip.title,
          text: trip.subtitle || 'Mirá mi diario de viaje interactivo en el mapa',
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('Link compartible copiado al portapapeles.');
    } catch {
      notify(shareUrl);
    }
  };

  const selectedDay = days.find((d) => d.id === selectedDayId) || null;

  return (
    <div className="app-shell">
      <MapCanvas
        days={days}
        selectedDayId={selectedDayId}
        focusStop={focusStop}
        accentColor={trip?.accent_color || '#dc2626'}
        resolvedTheme={resolvedTheme}
        mapStyle={mapStyle}
        pickingLocation={pickingLocation}
        fitTrigger={fitTrigger}
        onSelectDay={(id) => {
          setFocusStop(null);
          setSelectedDayId(id);
        }}
        onPickLocation={(coords) => {
          setPickedCoords(coords);
          setPickingLocation(false);
          setDayEditorOpen(true);
          notify(`Ubicación fijada: ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`);
        }}
        onCancelPick={() => {
          setPickingLocation(false);
          setDayEditorOpen(true);
        }}
      />

      {/* Floating top-right controls */}
      <div className="top-controls">
        {pendingOfflineCount > 0 && (
          <button type="button" className="glass-pill warning" onClick={handleSyncOffline}>
            <RefreshCw size={14} /> {pendingOfflineCount} offline
          </button>
        )}

        {days.length > 1 && (
          <>
            <button
              type="button"
              className="glass-pill"
              onClick={() => setFitTrigger((n) => n + 1)}
              title="Ver ruta completa"
            >
              <Maximize2 size={14} />
              <span className="hide-mobile">Ruta</span>
            </button>

            <button
              type="button"
              className={`glass-pill${isPlaying ? ' primary' : ''}`}
              onClick={() => {
                if (!isPlaying && days.length > 0 && !selectedDayId) {
                  setSelectedDayId(days[0].id);
                }
                setIsPlaying((p) => !p);
              }}
              title="Reproducir viaje"
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span className="hide-mobile">{isPlaying ? 'Pausar' : 'Reproducir'}</span>
            </button>
          </>
        )}

        <button
          type="button"
          className="glass-pill"
          onClick={() => (user ? setTripsOpen(true) : setAuthOpen(true))}
        >
          {user ? <FolderOpen size={14} /> : <LogIn size={14} />}
          <span>{user ? 'Mis viajes' : 'Entrar'}</span>
        </button>

        <button
          type="button"
          className="glass-icon-btn"
          onClick={() => setSettingsOpen(true)}
          aria-label="Ajustes de tema, mapa y exportación"
          title="Ajustes"
        >
          <Settings size={17} />
        </button>
      </div>

      {/* Main Sidebar / Mobile Bottom Sheet */}
      {trip ? (
        <TripSidebar
          trip={trip}
          days={days}
          selectedDayId={selectedDayId}
          isOwner={isOwner}
          onSelectDay={(id) => {
            setIsPlaying(false);
            setFocusStop(null);
            setSelectedDayId(id);
          }}
          onFocusStop={(stop) => setFocusStop(stop)}
          onOpenLightbox={(photos, idx) => {
            setLightboxPhotos(photos);
            setLightboxIndex(idx);
            setLightboxOpen(true);
          }}
          onAddDay={() => {
            setEditingDay(null);
            setPickedCoords(null);
            setDayEditorOpen(true);
          }}
          onEditDay={(day) => {
            setEditingDay(day);
            setPickedCoords(null);
            setDayEditorOpen(true);
          }}
          onEditTrip={() => {
            setEditingTrip(trip);
            setTripModalOpen(true);
          }}
          onShareTrip={handleShareTrip}
          onOpenTrips={() => setTripsOpen(true)}
          onFitRoute={() => setFitTrigger((n) => n + 1)}
        />
      ) : (
        <aside className="trip-panel sheet-half">
          <div className="panel-header">
            <span className="brand-chip">
              <Compass size={14} /> Travel Diary
            </span>
            <h1 className="trip-title">Tu diario sobre el mapa</h1>
          </div>
          <div className="panel-body">
            {loading ? (
              <p className="trip-subtitle">Cargando diario de viaje…</p>
            ) : loadError ? (
              <div className="alert-banner alert-error">{loadError}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p className="trip-subtitle">
                  Creá tu primer viaje para trazar la ruta, escribir crónicas día por día y subir
                  fotos geolocalizadas.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    if (user) {
                      setEditingTrip(null);
                      setTripModalOpen(true);
                    } else {
                      setAuthOpen(true);
                    }
                  }}
                >
                  <UserIcon size={15} /> {user ? 'Crear mi primer viaje' : 'Iniciar sesión para empezar'}
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Play Mode floating HUD */}
      {isPlaying && selectedDay && (
        <div className="play-hud" role="status" aria-live="polite">
          <span>
            <strong>Día {selectedDay.day_number}:</strong> {selectedDay.base_city || selectedDay.title}
          </span>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setIsPlaying(false)}>
            <Pause size={13} /> Detener
          </button>
        </div>
      )}

      {/* Dialogs */}
      <LightboxDialog
        photos={lightboxPhotos}
        initialIndex={lightboxIndex}
        open={lightboxOpen}
        isOwner={isOwner}
        onClose={() => setLightboxOpen(false)}
        onDeletePhoto={async (photoId) => {
          await api.deletePhoto(photoId);
          setLightboxPhotos((prev) => prev.filter((p) => p.id !== photoId));
          if (slug) await loadTrip(slug, selectedDayId || undefined);
          notify('Foto eliminada.');
        }}
      />

      {trip && (
        <DayEditorDialog
          open={dayEditorOpen}
          tripId={trip.id}
          allDays={days}
          editingDay={editingDay}
          pickedCoords={pickedCoords}
          onRequestMapPick={() => setPickingLocation(true)}
          onClose={() => setDayEditorOpen(false)}
          onSaved={async (dayId) => {
            await refreshOfflineCount();
            if (navigator.onLine && slug) {
              await loadTrip(slug, dayId || selectedDayId || undefined);
            }
          }}
          onNotify={notify}
        />
      )}

      <TripModal
        open={tripModalOpen}
        editingTrip={editingTrip}
        onClose={() => setTripModalOpen(false)}
        onSaved={async (newSlug) => {
          await loadUserTrips();
          await loadTrip(newSlug);
          notify('Viaje guardado.');
        }}
        onDeleted={async () => {
          await loadUserTrips();
          const featured = await api.featuredTrip().catch(() => ({ trip: null }));
          if (featured.trip?.slug) await loadTrip(featured.trip.slug);
          else {
            setTrip(null);
            setDays([]);
          }
          notify('Viaje eliminado.');
        }}
      />

      <AuthDialog
        open={authOpen}
        registrationEnabled={Boolean(health?.registration_enabled)}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={async (authedUser) => {
          setUser(authedUser);
          await loadUserTrips();
          if (slug) await loadTrip(slug, selectedDayId || undefined);
          notify(`¡Bienvenido, ${authedUser.display_name}!`);
        }}
      />

      <SettingsDialog
        open={settingsOpen}
        themePref={themePref}
        resolvedTheme={resolvedTheme}
        mapStyle={mapStyle}
        health={health}
        pendingOfflineCount={pendingOfflineCount}
        trip={trip}
        days={days}
        selectedDay={selectedDay}
        onChangeTheme={handleThemeChange}
        onChangeMapStyle={handleMapStyleChange}
        onSyncOffline={handleSyncOffline}
        onClose={() => setSettingsOpen(false)}
      />

      <TripsDrawer
        open={tripsOpen}
        user={user}
        trips={myTrips}
        currentSlug={slug}
        onSelectSlug={(nextSlug) => loadTrip(nextSlug)}
        onCreateTrip={() => {
          setEditingTrip(null);
          setTripModalOpen(true);
        }}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={async () => {
          await api.logout();
          setUser(null);
          setMyTrips([]);
          setIsOwner(false);
          notify('Sesión cerrada.');
        }}
        onClose={() => setTripsOpen(false)}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
