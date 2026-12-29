import { useState } from 'react';
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Edit3,
  Globe,
  Hotel,
  List,
  Lock,
  MapPin,
  Plus,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { Photo, Stop, TripDay, TripSummary } from '../types';
import { STOP_CATEGORY_META, totalTripKm, TRANSPORT_META } from '../lib/geo';

interface TripSidebarProps {
  trip: TripSummary;
  days: TripDay[];
  selectedDayId: string | null;
  isOwner: boolean;
  onSelectDay: (dayId: string | null) => void;
  onFocusStop: (stop: Stop) => void;
  onOpenLightbox: (photos: Photo[], index: number) => void;
  onAddDay: () => void;
  onEditDay: (day: TripDay) => void;
  onEditTrip: () => void;
  onShareTrip: () => void;
  onOpenTrips: () => void;
  onFitRoute: () => void;
}

function formatDateShort(iso: string | null): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
}

export function TripSidebar({
  trip,
  days,
  selectedDayId,
  isOwner,
  onSelectDay,
  onFocusStop,
  onOpenLightbox,
  onAddDay,
  onEditDay,
  onEditTrip,
  onShareTrip,
  onOpenTrips,
  onFitRoute,
}: TripSidebarProps) {
  const [sheetSize, setSheetSize] = useState<'peek' | 'half' | 'full'>('half');
  const [viewMode, setViewMode] = useState<'detail' | 'list'>('detail');

  const selectedIndex = days.findIndex((d) => d.id === selectedDayId);
  const selectedDay = selectedIndex >= 0 ? days[selectedIndex] : null;
  const totalPhotos = days.reduce((sum, d) => sum + d.photos.length, 0);
  const km = totalTripKm(days);

  const cycleSheet = () => {
    setSheetSize((prev) => (prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'peek'));
  };

  const goPrev = () => {
    if (days.length === 0) return;
    const prevIdx = selectedIndex > 0 ? selectedIndex - 1 : days.length - 1;
    onSelectDay(days[prevIdx].id);
    setViewMode('detail');
  };

  const goNext = () => {
    if (days.length === 0) return;
    const nextIdx = selectedIndex >= 0 && selectedIndex < days.length - 1 ? selectedIndex + 1 : 0;
    onSelectDay(days[nextIdx].id);
    setViewMode('detail');
  };

  return (
    <>
      <aside className={`trip-panel sheet-${sheetSize}`} aria-label="Itinerario y diario del viaje">
        <button
          type="button"
          className="sheet-handle-bar"
          onClick={cycleSheet}
          aria-label="Cambiar altura del panel"
        >
          <span className="sheet-handle-pill" />
        </button>

        <header className="panel-header">
          <div className="panel-brand-row">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 4px' }}
              onClick={onOpenTrips}
            >
              <span className="brand-chip">
                <Compass size={14} /> Travel Diary
              </span>
            </button>
            <span className="badge" title={trip.is_public ? 'Viaje público' : 'Viaje privado'}>
              {trip.is_public ? <Globe size={12} /> : <Lock size={12} />}
              {trip.is_public ? 'Público' : 'Privado'}
            </span>
          </div>

          <h1 className="trip-title">{trip.title}</h1>
          {trip.subtitle && <p className="trip-subtitle">{trip.subtitle}</p>}

          <div className="trip-stats">
            <span>
              <Calendar size={12} style={{ verticalAlign: '-2px' }} /> {days.length} días
            </span>
            <span>
              <Camera size={12} style={{ verticalAlign: '-2px' }} /> {totalPhotos} fotos
            </span>
            {km > 0 && <span>~{km.toLocaleString('es-AR')} km</span>}
          </div>

          <div className="trip-action-row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setViewMode((m) => (m === 'list' ? 'detail' : 'list'));
                if (viewMode === 'detail') onFitRoute();
              }}
            >
              <List size={14} />
              {viewMode === 'list' ? 'Ver día' : 'Todos los días'}
            </button>

            <button type="button" className="btn btn-sm" onClick={onShareTrip}>
              <Share2 size={14} /> Compartir
            </button>

            {isOwner && (
              <>
                <button type="button" className="btn btn-sm btn-primary" onClick={onAddDay}>
                  <Plus size={14} /> Día
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={onEditTrip}
                  aria-label="Editar viaje"
                >
                  <Edit3 size={14} />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Horizontal quick day pills */}
        {days.length > 0 && (
          <nav className="day-strip scroll-area" aria-label="Selector rápido de días">
            {days.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`day-pill${d.id === selectedDayId ? ' active' : ''}`}
                onClick={() => {
                  onSelectDay(d.id);
                  setViewMode('detail');
                }}
              >
                <span>D{d.day_number}</span>
                {d.base_city && <span style={{ opacity: 0.8 }}>· {d.base_city.split(' ')[0]}</span>}
                {d.photos.length > 0 && <Camera size={11} />}
              </button>
            ))}
          </nav>
        )}

        <div className="panel-body scroll-area">
          {days.length === 0 ? (
            <div className="chronicle-empty">
              <p style={{ marginTop: 0 }}>Este viaje todavía no tiene días cargados.</p>
              {isOwner && (
                <button type="button" className="btn btn-primary" onClick={onAddDay}>
                  <Plus size={15} /> Agregar primer día
                </button>
              )}
            </div>
          ) : viewMode === 'list' || !selectedDay ? (
            <div className="day-list">
              {days.map((day) => {
                const tr = TRANSPORT_META[day.transport_mode];
                return (
                  <button
                    key={day.id}
                    type="button"
                    className={`day-card${day.id === selectedDayId ? ' active' : ''}`}
                    onClick={() => {
                      onSelectDay(day.id);
                      setViewMode('detail');
                    }}
                  >
                    <div className="day-num-badge">{day.day_number}</div>
                    <div>
                      <div className="day-card-title">{day.title}</div>
                      <div className="day-card-meta">
                        {day.date && <span>{formatDateShort(day.date)}</span>}
                        {day.base_city && <span>{day.base_city}</span>}
                        {tr && <span>{tr.emoji} {tr.label}</span>}
                      </div>
                    </div>
                    {day.photos.length > 0 && (
                      <span className="badge">
                        <Camera size={11} /> {day.photos.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="day-detail-header">
                <div className="day-nav-row">
                  <span className="brand-chip">
                    Día {selectedDay.day_number}
                    {selectedDay.date ? ` · ${formatDateShort(selectedDay.date)}` : ''}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={goPrev}
                      aria-label="Día anterior"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={goNext}
                      aria-label="Día siguiente"
                    >
                      <ChevronRight size={15} />
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onEditDay(selectedDay)}
                      >
                        <Edit3 size={13} /> Editar
                      </button>
                    )}
                  </div>
                </div>

                <h2 className="day-detail-title">{selectedDay.title}</h2>

                <div className="meta-badges">
                  {selectedDay.base_city && (
                    <span className="badge">
                      <MapPin size={12} /> {selectedDay.base_city}
                    </span>
                  )}
                  <span className="badge">
                    {TRANSPORT_META[selectedDay.transport_mode]?.emoji}{' '}
                    {TRANSPORT_META[selectedDay.transport_mode]?.label}
                  </span>
                  {selectedDay.hotel && (
                    <span className="badge">
                      <Hotel size={12} /> {selectedDay.hotel}
                    </span>
                  )}
                </div>
              </div>

              {selectedDay.summary && (
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  {selectedDay.summary}
                </p>
              )}

              {/* Photos */}
              <section aria-label="Fotos del día">
                <div className="section-label">
                  <span>Fotos ({selectedDay.photos.length})</span>
                  {isOwner && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 6px', color: 'var(--accent)' }}
                      onClick={() => onEditDay(selectedDay)}
                    >
                      + Subir fotos
                    </button>
                  )}
                </div>
                {selectedDay.photos.length > 0 ? (
                  <div className="photo-grid">
                    {selectedDay.photos.map((photo, idx) => (
                      <button
                        key={photo.id}
                        type="button"
                        className="photo-thumb-btn"
                        onClick={() => onOpenLightbox(selectedDay.photos, idx)}
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || `Foto ${idx + 1} del día ${selectedDay.day_number}`}
                          loading="lazy"
                          decoding="async"
                        />
                        {photo.caption && (
                          <span className="photo-thumb-caption">{photo.caption}</span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="chronicle-empty" style={{ padding: 12 }}>
                    Todavía no hay fotos en este día.
                    {isOwner && ' Tocá "Editar" para subir fotos (se comprimen a WebP y leen GPS/fecha automáticamente).'}
                  </div>
                )}
              </section>

              {/* Chronicle */}
              <section aria-label="Crónica del día">
                <div className="section-label">
                  <span>Crónica</span>
                </div>
                {selectedDay.chronicle ? (
                  <p className="chronicle-text">{selectedDay.chronicle}</p>
                ) : (
                  <div className="chronicle-empty">
                    <Sparkles size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                    Aún sin crónica escrita.
                  </div>
                )}
              </section>

              {/* Stops */}
              {selectedDay.stops.length > 0 && (
                <section aria-label="Paradas del día">
                  <div className="section-label">
                    <span>Paradas ({selectedDay.stops.length})</span>
                  </div>
                  <div className="stop-list">
                    {selectedDay.stops.map((stop) => (
                      <div key={stop.id} className="stop-item">
                        <button
                          type="button"
                          className="stop-jump"
                          onClick={() => onFocusStop(stop)}
                        >
                          <div className="stop-name">
                            {STOP_CATEGORY_META[stop.category]?.emoji || '📍'} {stop.name}
                          </div>
                          {stop.notes && <div className="stop-notes">{stop.notes}</div>}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onFocusStop(stop)}
                          aria-label={`Zoom a ${stop.name}`}
                        >
                          <MapPin size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </aside>

      {isOwner && (
        <button
          type="button"
          className="mobile-fab"
          onClick={() => (selectedDay ? onEditDay(selectedDay) : onAddDay())}
          aria-label={selectedDay ? 'Editar día y subir fotos' : 'Agregar día'}
          title={selectedDay ? 'Editar día y subir fotos' : 'Agregar día'}
        >
          {selectedDay ? <Camera size={22} /> : <Plus size={24} />}
        </button>
      )}
    </>
  );
}
