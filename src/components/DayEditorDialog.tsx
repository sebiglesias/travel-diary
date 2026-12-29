import { useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crosshair,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type { StopCategory, TransportMode, TripDay } from '../types';
import { api } from '../lib/api';
import { useDialogLightDismissFallback } from '../lib/a11y';
import { extractPhotoExif, matchDayByDate, type PhotoExif } from '../lib/exif';
import { compressPhotoToWebP, formatBytes, type CompressedPhoto } from '../lib/image';
import {
  searchPlaces,
  STOP_CATEGORY_META,
  TRANSPORT_META,
  type GeocodeResult,
} from '../lib/geo';
import { enqueueOfflineTask } from '../lib/offline';

interface PendingPhotoItem {
  localId: string;
  previewUrl: string;
  compressed: CompressedPhoto;
  exif: PhotoExif;
  caption: string;
  targetDayId: string;
  suggestedDay: TripDay | null;
  status: 'ready' | 'uploading' | 'done' | 'queued' | 'error';
  error?: string;
}

interface DayEditorDialogProps {
  open: boolean;
  tripId: string;
  allDays: TripDay[];
  editingDay: TripDay | null;
  pickedCoords: { lat: number; lng: number } | null;
  onRequestMapPick: () => void;
  onClose: () => void;
  onSaved: (dayId?: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function DayEditorDialog({
  open,
  tripId,
  allDays,
  editingDay,
  pickedCoords,
  onRequestMapPick,
  onClose,
  onSaved,
  onNotify,
}: DayEditorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dayNumber, setDayNumber] = useState<number>(allDays.length + 1);
  const [date, setDate] = useState('');
  const [title, setTitle] = useState('');
  const [baseCity, setBaseCity] = useState('');
  const [hotel, setHotel] = useState('');
  const [transportMode, setTransportMode] = useState<TransportMode>('train');
  const [summary, setSummary] = useState('');
  const [chronicle, setChronicle] = useState('');
  const [lat, setLat] = useState<string>('');
  const [lng, setLng] = useState<string>('');

  // Location search
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<GeocodeResult[]>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);

  // Photos
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhotoItem[]>([]);

  // Quick stop add
  const [stopQuery, setStopQuery] = useState('');
  const [stopResults, setStopResults] = useState<GeocodeResult[]>([]);
  const [stopCategory, setStopCategory] = useState<StopCategory>('sight');
  const [stopNotes, setStopNotes] = useState('');

  useDialogLightDismissFallback(dialogRef, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Populate form when opening for a day or creating new
  useEffect(() => {
    if (!open) return;
    setError(null);
    setPlaceResults([]);
    setStopResults([]);
    if (editingDay) {
      setDayNumber(editingDay.day_number);
      setDate(editingDay.date || '');
      setTitle(editingDay.title);
      setBaseCity(editingDay.base_city || '');
      setHotel(editingDay.hotel || '');
      setTransportMode(editingDay.transport_mode || 'train');
      setSummary(editingDay.summary || '');
      setChronicle(editingDay.chronicle || '');
      setLat(editingDay.lat != null ? String(editingDay.lat) : '');
      setLng(editingDay.lng != null ? String(editingDay.lng) : '');
    } else {
      const nextNum =
        allDays.length > 0 ? Math.max(...allDays.map((d) => d.day_number)) + 1 : 1;
      setDayNumber(nextNum);
      setDate('');
      setTitle('');
      setBaseCity('');
      setHotel('');
      setTransportMode('train');
      setSummary('');
      setChronicle('');
      setLat('');
      setLng('');
    }
    setPendingPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
    });
  }, [open, editingDay, allDays]);

  // Apply coordinates picked directly from map
  useEffect(() => {
    if (pickedCoords) {
      setLat(String(pickedCoords.lat));
      setLng(String(pickedCoords.lng));
    }
  }, [pickedCoords]);

  const handlePlaceSearch = async () => {
    if (placeQuery.trim().length < 2) return;
    setSearchingPlace(true);
    try {
      const results = await searchPlaces(placeQuery);
      setPlaceResults(results);
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleStopSearch = async () => {
    if (stopQuery.trim().length < 2) return;
    const results = await searchPlaces(stopQuery);
    setStopResults(results);
  };

  const handleAddStopFromResult = async (res: GeocodeResult) => {
    if (!editingDay) return;
    try {
      await api.createStop(editingDay.id, {
        name: res.name,
        category: stopCategory,
        notes: stopNotes,
        lat: res.lat,
        lng: res.lng,
      });
      setStopQuery('');
      setStopNotes('');
      setStopResults([]);
      await onSaved(editingDay.id);
      onNotify(`Parada "${res.name}" agregada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo agregar la parada.');
    }
  };

  const handleDeleteStop = async (stopId: string) => {
    try {
      await api.deleteStop(stopId);
      await onSaved(editingDay?.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la parada.');
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setProcessingPhotos(true);
    setError(null);
    const items: PendingPhotoItem[] = [];

    for (const file of Array.from(files)) {
      try {
        const [exif, compressed] = await Promise.all([
          extractPhotoExif(file),
          compressPhotoToWebP(file),
        ]);
        const suggestedDay = matchDayByDate(allDays, exif.takenDate);

        // If the day has no coordinates yet and the first photo has EXIF GPS, pre-fill!
        if (!lat && !lng && exif.lat != null && exif.lng != null) {
          setLat(String(exif.lat));
          setLng(String(exif.lng));
          onNotify('Ubicación GPS detectada desde el EXIF de tu foto.');
        }

        items.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          previewUrl: URL.createObjectURL(compressed.blob),
          compressed,
          exif,
          caption: '',
          targetDayId: editingDay?.id || suggestedDay?.id || '',
          suggestedDay,
          status: 'ready',
        });
      } catch {
        onNotify(`No se pudo procesar ${file.name}.`);
      }
    }

    setPendingPhotos((prev) => [...prev, ...items]);
    setProcessingPhotos(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);

    const payload = {
      day_number: Number(dayNumber) || 1,
      date: date || null,
      title: title.trim(),
      base_city: baseCity.trim(),
      hotel: hotel.trim(),
      transport_mode: transportMode,
      summary: summary.trim(),
      chronicle: chronicle.trim(),
      lat: lat !== '' ? Number(lat) : null,
      lng: lng !== '' ? Number(lng) : null,
    };

    try {
      let dayId = editingDay?.id;

      if (!navigator.onLine) {
        if (editingDay) {
          await enqueueOfflineTask({
            id: `off-${Date.now()}-day`,
            type: 'update_day',
            dayId: editingDay.id,
            payload,
            createdAt: new Date().toISOString(),
            label: `Edición Día ${payload.day_number}: ${payload.title}`,
          });
          for (const item of pendingPhotos) {
            await enqueueOfflineTask({
              id: `off-${Date.now()}-${item.localId}`,
              type: 'upload_photo',
              dayId: item.targetDayId || editingDay.id,
              blob: item.compressed.blob,
              meta: {
                filename: item.compressed.filename,
                caption: item.caption,
                lat: item.exif.lat,
                lng: item.exif.lng,
                taken_at: item.exif.takenAt,
                width: item.compressed.width,
                height: item.compressed.height,
                apply_gps_to_day: true,
              },
              createdAt: new Date().toISOString(),
              label: `Foto ${item.compressed.filename} (Día ${payload.day_number})`,
            });
          }
          onNotify('Sin conexión: cambios y fotos guardados en cola offline.');
          dialogRef.current?.close();
          await onSaved(editingDay.id);
          return;
        } else {
          await enqueueOfflineTask({
            id: `off-${Date.now()}-newday`,
            type: 'create_day',
            tripId,
            payload,
            createdAt: new Date().toISOString(),
            label: `Nuevo Día ${payload.day_number}: ${payload.title}`,
          });
          onNotify('Sin conexión: nuevo día guardado en cola offline.');
          dialogRef.current?.close();
          await onSaved();
          return;
        }
      }

      if (editingDay) {
        await api.updateDay(editingDay.id, payload);
        dayId = editingDay.id;
      } else {
        const created = await api.createDay(tripId, payload);
        dayId = created.day.id;
      }

      // Upload queued WebP photos sequentially
      let uploadedCount = 0;
      for (const item of pendingPhotos) {
        const destDayId = item.targetDayId || dayId!;
        setPendingPhotos((list) =>
          list.map((p) => (p.localId === item.localId ? { ...p, status: 'uploading' } : p))
        );
        try {
          await api.uploadPhoto(destDayId, item.compressed.blob, {
            filename: item.compressed.filename,
            caption: item.caption,
            lat: item.exif.lat,
            lng: item.exif.lng,
            taken_at: item.exif.takenAt,
            width: item.compressed.width,
            height: item.compressed.height,
            apply_gps_to_day: true,
          });
          uploadedCount++;
          setPendingPhotos((list) =>
            list.map((p) => (p.localId === item.localId ? { ...p, status: 'done' } : p))
          );
        } catch (uploadErr) {
          setPendingPhotos((list) =>
            list.map((p) =>
              p.localId === item.localId
                ? {
                    ...p,
                    status: 'error',
                    error: uploadErr instanceof Error ? uploadErr.message : 'Error al subir',
                  }
                : p
            )
          );
        }
      }

      await onSaved(dayId);
      onNotify(
        uploadedCount > 0
          ? `Día guardado y ${uploadedCount} foto(s) WebP subidas.`
          : 'Día guardado correctamente.'
      );
      dialogRef.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el día.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDay = async () => {
    if (!editingDay) return;
    if (!window.confirm(`¿Eliminar el Día ${editingDay.day_number} ("${editingDay.title}") y sus fotos?`)) {
      return;
    }
    setSaving(true);
    try {
      await api.deleteDay(editingDay.id);
      await onSaved();
      onNotify('Día eliminado.');
      dialogRef.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el día.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h2 id={titleId} className="dialog-title">
          {editingDay ? `Editar Día ${editingDay.day_number}` : 'Nuevo día en el diario'}
        </h2>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar editor"
        >
          <X size={18} />
        </button>
      </div>

      <form className="dialog-body" onSubmit={handleSubmit}>
        {!navigator.onLine && (
          <div className="alert-banner alert-info">
            <WifiOff size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Estás sin conexión: tus cambios y fotos WebP se guardarán en IndexedDB y se subirán
            automáticamente al volver la señal.
          </div>
        )}

        {error && (
          <div className="alert-banner alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="field-row">
          <div className="field">
            <label htmlFor="day-num">Número de día</label>
            <input
              id="day-num"
              type="number"
              min={1}
              max={365}
              required
              value={dayNumber}
              onChange={(e) => setDayNumber(Number(e.target.value))}
              data-error="day-num-err"
            />
            <div id="day-num-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Ingresá un número de día mayor a 0.
            </div>
          </div>

          <div className="field">
            <label htmlFor="day-date">Fecha</label>
            <input
              id="day-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="day-title">Título del día</label>
          <span id="day-title-hint" className="hint">
            Ej: Fushimi Inari al amanecer y tarde en Gion
          </span>
          <input
            id="day-title"
            type="text"
            required
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-describedby="day-title-hint"
            data-error="day-title-err"
          />
          <div id="day-title-err" className="error-msg">
            <span role="img" aria-label="Error">❌</span> Escribí un título para este día.
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="day-city">Ciudad / Base</label>
            <input
              id="day-city"
              type="text"
              placeholder="Ej: Kioto"
              value={baseCity}
              onChange={(e) => setBaseCity(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="day-transport">Transporte principal al llegar</label>
            <select
              id="day-transport"
              value={transportMode}
              onChange={(e) => setTransportMode(e.target.value as TransportMode)}
            >
              {Object.entries(TRANSPORT_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.emoji} {meta.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="day-hotel">Alojamiento (opcional)</label>
          <input
            id="day-hotel"
            type="text"
            placeholder="Ej: Onyado Nono Kyoto"
            value={hotel}
            onChange={(e) => setHotel(e.target.value)}
          />
        </div>

        {/* Location picker */}
        <div className="field">
          <label htmlFor="place-search">Ubicación en el mapa</label>
          <span className="hint">
            Buscá una ciudad o templo, elegí un punto en el mapa o dejá que el EXIF de una foto la detecte.
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              id="place-search"
              type="search"
              placeholder="Buscar lugar (ej: Shibuya, Shirakawa-go…)"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handlePlaceSearch();
                }
              }}
            />
            <button
              type="button"
              className="btn"
              onClick={handlePlaceSearch}
              disabled={searchingPlace}
              aria-label="Buscar lugar"
            >
              {searchingPlace ? <Loader2 size={15} /> : <Search size={15} />}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                dialogRef.current?.close();
                onRequestMapPick();
              }}
              title="Elegir punto tocando el mapa"
            >
              <Crosshair size={15} />
            </button>
          </div>

          {placeResults.length > 0 && (
            <div className="geocode-results">
              {placeResults.map((res, idx) => (
                <button
                  key={`${res.lat}-${res.lng}-${idx}`}
                  type="button"
                  className="geocode-option"
                  onClick={() => {
                    setLat(String(res.lat));
                    setLng(String(res.lng));
                    if (!baseCity) setBaseCity(res.city || res.name);
                    setPlaceResults([]);
                    setPlaceQuery('');
                  }}
                >
                  <MapPin size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  {res.label}
                </button>
              ))}
            </div>
          )}

          <div className="field-row" style={{ marginTop: 4 }}>
            <input
              type="number"
              step="any"
              placeholder="Latitud (ej: 35.6895)"
              aria-label="Latitud"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
            />
            <input
              type="number"
              step="any"
              placeholder="Longitud (ej: 139.6917)"
              aria-label="Longitud"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
            />
          </div>
        </div>

        {/* Chronicle */}
        <div className="field">
          <label htmlFor="day-chronicle">Crónica del día</label>
          <span className="hint">
            Contá qué hiciste, qué comiste, anécdotas o tips — podés editarlo hoy o días después.
          </span>
          <textarea
            id="day-chronicle"
            value={chronicle}
            onChange={(e) => setChronicle(e.target.value)}
            placeholder="Arrancamos temprano con un café de konbini camino a…"
          />
        </div>

        {/* Multi-photo EXIF + WebP uploader */}
        <div className="field">
          <label htmlFor="photo-upload-input">
            <Camera size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Subir fotos (auto-WebP + lectura EXIF GPS/fecha)
          </label>
          <label className="upload-box" htmlFor="photo-upload-input">
            <Upload size={20} />
            <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>
              {processingPhotos
                ? 'Leyendo EXIF y comprimiendo a WebP…'
                : 'Elegir una o varias fotos del celular / computadora'}
            </span>
            <span className="hint">
              Se comprimen automáticamente a ~200–350 KB WebP antes de subir.
            </span>
            <input
              id="photo-upload-input"
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          {pendingPhotos.length > 0 && (
            <div className="upload-queue-list">
              {pendingPhotos.map((item) => (
                <div key={item.localId} className="upload-item">
                  <img src={item.previewUrl} alt="Vista previa" />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <input
                      type="text"
                      placeholder="Epígrafe opcional…"
                      value={item.caption}
                      onChange={(e) =>
                        setPendingPhotos((list) =>
                          list.map((p) =>
                            p.localId === item.localId ? { ...p, caption: e.target.value } : p
                          )
                        )
                      }
                      style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                    />
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span>
                        {formatBytes(item.compressed.originalBytes)} →{' '}
                        <strong>{formatBytes(item.compressed.compressedBytes)}</strong> WebP
                      </span>
                      {item.exif.lat != null && item.exif.lng != null && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0 4px', fontSize: '0.72rem', color: 'var(--accent)' }}
                          onClick={() => {
                            setLat(String(item.exif.lat));
                            setLng(String(item.exif.lng));
                            onNotify('Ubicación del día actualizada con GPS de la foto.');
                          }}
                        >
                          📍 Usar GPS ({item.exif.lat.toFixed(3)}, {item.exif.lng.toFixed(3)})
                        </button>
                      )}
                      {item.suggestedDay && item.suggestedDay.id !== editingDay?.id && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0 4px', fontSize: '0.72rem', color: 'var(--ok)' }}
                          onClick={() =>
                            setPendingPhotos((list) =>
                              list.map((p) =>
                                p.localId === item.localId
                                  ? { ...p, targetDayId: item.suggestedDay!.id }
                                  : p
                              )
                            )
                          }
                        >
                          📅 EXIF coincide con Día {item.suggestedDay.day_number} (
                          {item.targetDayId === item.suggestedDay.id ? 'asignada' : 'mover'})
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      URL.revokeObjectURL(item.previewUrl);
                      setPendingPhotos((list) => list.filter((p) => p.localId !== item.localId));
                    }}
                    aria-label="Quitar foto de la cola"
                  >
                    {item.status === 'done' ? <Check size={15} /> : <X size={15} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Stops section (when editing an existing day) */}
        {editingDay && (
          <div className="field">
            <label htmlFor="stop-search">Paradas destacadas del día ({editingDay.stops.length})</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <select
                value={stopCategory}
                onChange={(e) => setStopCategory(e.target.value as StopCategory)}
                style={{ width: 'auto', minWidth: 130 }}
                aria-label="Categoría de parada"
              >
                {Object.entries(STOP_CATEGORY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.emoji} {v.label}
                  </option>
                ))}
              </select>
              <input
                id="stop-search"
                type="search"
                placeholder="Buscar parada (ej: Hareruya, Fushimi Inari…)"
                value={stopQuery}
                onChange={(e) => setStopQuery(e.target.value)}
                style={{ flex: 1, minWidth: 160 }}
              />
              <button type="button" className="btn" onClick={handleStopSearch}>
                <Plus size={14} /> Buscar
              </button>
            </div>

            {stopResults.length > 0 && (
              <div className="geocode-results">
                {stopResults.map((res, idx) => (
                  <button
                    key={`${res.lat}-${res.lng}-${idx}`}
                    type="button"
                    className="geocode-option"
                    onClick={() => handleAddStopFromResult(res)}
                  >
                    + {res.label}
                  </button>
                ))}
              </div>
            )}

            {editingDay.stops.length > 0 && (
              <div className="stop-list" style={{ marginTop: 6 }}>
                {editingDay.stops.map((s) => (
                  <div key={s.id} className="stop-item">
                    <span style={{ fontSize: '0.84rem' }}>
                      {STOP_CATEGORY_META[s.category]?.emoji || '📍'} {s.name}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleDeleteStop(s.id)}
                      aria-label={`Eliminar ${s.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="dialog-footer" style={{ justifyContent: 'space-between' }}>
          {editingDay ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDeleteDay}
              disabled={saving}
            >
              <Trash2 size={14} /> Borrar día
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn"
              onClick={() => dialogRef.current?.close()}
              disabled={saving}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || processingPhotos}>
              {saving ? 'Guardando…' : editingDay ? 'Guardar cambios' : 'Crear día'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
