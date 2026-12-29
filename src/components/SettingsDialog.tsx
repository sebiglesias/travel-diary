import { useEffect, useId, useRef, useState } from 'react';
import { Cloud, Download, RefreshCw, X } from 'lucide-react';
import type { HealthInfo, MapStyleId, ThemePreference, TripDay, TripSummary } from '../types';
import { useDialogLightDismissFallback } from '../lib/a11y';
import { exportStoryCard } from '../lib/storyCard';

interface SettingsDialogProps {
  open: boolean;
  themePref: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  mapStyle: MapStyleId;
  health: HealthInfo | null;
  pendingOfflineCount: number;
  trip: TripSummary | null;
  days: TripDay[];
  selectedDay: TripDay | null;
  onChangeTheme: (pref: ThemePreference) => void;
  onChangeMapStyle: (style: MapStyleId) => void;
  onSyncOffline: () => Promise<void>;
  onClose: () => void;
}

export function SettingsDialog({
  open,
  themePref,
  resolvedTheme,
  mapStyle,
  health,
  pendingOfflineCount,
  trip,
  days,
  selectedDay,
  onChangeTheme,
  onChangeMapStyle,
  onSyncOffline,
  onClose,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [exporting, setExporting] = useState(false);

  useDialogLightDismissFallback(dialogRef, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleExportCard = async (onlyDay: boolean) => {
    if (!trip) return;
    setExporting(true);
    try {
      await exportStoryCard(trip, days, onlyDay ? selectedDay : null);
    } finally {
      setExporting(false);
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
          Ajustes y herramientas
        </h2>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar ajustes"
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body">
        <div className="field">
          <label>Tema de color</label>
          <span className="hint">
            Sigue el tema del sistema por defecto (actualmente {resolvedTheme === 'dark' ? 'oscuro' : 'claro'}).
          </span>
          <div className="segmented" role="group" aria-label="Preferencia de tema">
            <button
              type="button"
              className={themePref === 'system' ? 'active' : ''}
              onClick={() => onChangeTheme('system')}
            >
              Sistema ({resolvedTheme === 'dark' ? 'Oscuro' : 'Claro'})
            </button>
            <button
              type="button"
              className={themePref === 'light' ? 'active' : ''}
              onClick={() => onChangeTheme('light')}
            >
              Claro
            </button>
            <button
              type="button"
              className={themePref === 'dark' ? 'active' : ''}
              onClick={() => onChangeTheme('dark')}
            >
              Oscuro
            </button>
          </div>
        </div>

        <div className="field">
          <label>Estilo del mapa vectorial (OpenFreeMap)</label>
          <div className="segmented" role="group" aria-label="Estilo del mapa">
            {(
              [
                ['auto', 'Auto'],
                ['liberty', 'Liberty'],
                ['bright', 'Bright'],
                ['positron', 'Positron'],
                ['dark', 'Dark'],
              ] as [MapStyleId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={mapStyle === id ? 'active' : ''}
                onClick={() => onChangeMapStyle(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {trip && (
          <div className="field">
            <label>Exportar tarjeta 9:16 (Instagram Stories / WhatsApp)</label>
            <span className="hint">
              Genera una imagen vertical 1080×1920 con la silueta de la ruta, foto destacada y el link público.
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={exporting}
                onClick={() => handleExportCard(false)}
              >
                <Download size={14} /> {exporting ? 'Generando…' : 'Tarjeta del viaje'}
              </button>
              {selectedDay && (
                <button
                  type="button"
                  className="btn"
                  disabled={exporting}
                  onClick={() => handleExportCard(true)}
                >
                  <Download size={14} /> Tarjeta del Día {selectedDay.day_number}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="field">
          <label>Sincronización offline (IndexedDB)</label>
          <div className="alert-banner alert-info" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span>
              {pendingOfflineCount > 0
                ? `${pendingOfflineCount} elemento(s) pendiente(s) de subir.`
                : 'Todo sincronizado con la nube.'}
            </span>
            {pendingOfflineCount > 0 && (
              <button type="button" className="btn btn-sm btn-primary" onClick={onSyncOffline}>
                <RefreshCw size={13} /> Sincronizar
              </button>
            )}
          </div>
        </div>

        <div className="field">
          <label>Backend Cloudflare</label>
          <div className="alert-banner alert-info" style={{ fontSize: '0.78rem' }}>
            <Cloud size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            API: <strong>{health?.ok ? 'Online' : 'Sin conexión'}</strong> · Storage fotos:{' '}
            <strong>
              {health?.r2_enabled
                ? 'Cloudflare R2 (activo)'
                : 'D1 Fallback activo (habilitá R2 en Cloudflare Dashboard para 10 GB gratis)'}
            </strong>
          </div>
        </div>
      </div>
    </dialog>
  );
}
