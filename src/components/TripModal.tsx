import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Globe, Lock, Trash2, X } from 'lucide-react';
import type { TripSummary } from '../types';
import { api, API_BASE } from '../lib/api';
import { useDialogLightDismissFallback } from '../lib/a11y';

interface TripModalProps {
  open: boolean;
  editingTrip: TripSummary | null;
  onClose: () => void;
  onSaved: (slug: string) => Promise<void>;
  onDeleted?: () => Promise<void>;
}

export function TripModal({ open, editingTrip, onClose, onSaved, onDeleted }: TripModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [accentColor, setAccentColor] = useState('#dc2626');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useDialogLightDismissFallback(dialogRef, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCopied(false);
    if (editingTrip) {
      setTitle(editingTrip.title);
      setSlug(editingTrip.slug);
      setSubtitle(editingTrip.subtitle || '');
      setStartDate(editingTrip.start_date || '');
      setEndDate(editingTrip.end_date || '');
      setIsPublic(editingTrip.is_public);
      setAccentColor(editingTrip.accent_color || '#dc2626');
    } else {
      setTitle('');
      setSlug('');
      setSubtitle('');
      setStartDate('');
      setEndDate('');
      setIsPublic(true);
      setAccentColor('#dc2626');
    }
  }, [open, editingTrip]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        subtitle: subtitle.trim(),
        start_date: startDate || null,
        end_date: endDate || null,
        is_public: isPublic,
        accent_color: accentColor,
      };
      const res = editingTrip
        ? await api.updateTrip(editingTrip.id, payload)
        : await api.createTrip(payload);
      await onSaved(res.trip.slug);
      dialogRef.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el viaje.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTrip) return;
    if (!window.confirm(`¿Eliminar "${editingTrip.title}" y todos sus días y fotos?`)) return;
    setSaving(true);
    try {
      await api.deleteTrip(editingTrip.id);
      dialogRef.current?.close();
      await onDeleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el viaje.');
    } finally {
      setSaving(false);
    }
  };

  const shareUrl = editingTrip ? `${API_BASE}/t/${editingTrip.slug}` : '';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h2 id={titleId} className="dialog-title">
          {editingTrip ? 'Configuración del viaje' : 'Crear nuevo viaje'}
        </h2>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar"
        >
          <X size={18} />
        </button>
      </div>

      <form className="dialog-body" onSubmit={handleSubmit}>
        {error && (
          <div className="alert-banner alert-error" role="alert">
            {error}
          </div>
        )}

        <div className="field">
          <label htmlFor="trip-title-input">Título del viaje</label>
          <span id="trip-title-hint" className="hint">
            Ej: Japón 2027 · Patagonia en auto · Europa 2026
          </span>
          <input
            id="trip-title-input"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-describedby="trip-title-hint"
            data-error="trip-title-err"
          />
          <div id="trip-title-err" className="error-msg">
            <span role="img" aria-label="Error">❌</span> Ingresá un nombre para el viaje.
          </div>
        </div>

        <div className="field">
          <label htmlFor="trip-subtitle-input">Subtítulo / Resumen</label>
          <input
            id="trip-subtitle-input"
            type="text"
            maxLength={160}
            placeholder="Ej: 26 días de Tokio a Hiroshima y Alpes Nevados"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="trip-start">Fecha de inicio</label>
            <input
              id="trip-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="trip-end">Fecha de fin</label>
            <input
              id="trip-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="trip-slug">Slug compartible (opcional)</label>
            <span className="hint">Solo minúsculas y guiones (ej: japon-2027)</span>
            <input
              id="trip-slug"
              type="text"
              pattern="[a-z0-9\-]*"
              placeholder="auto-generado"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              data-error="trip-slug-err"
            />
            <div id="trip-slug-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Usá solo letras minúsculas, números y guiones.
            </div>
          </div>

          <div className="field">
            <label htmlFor="trip-accent">Color de ruta</label>
            <span className="hint">Acento principal en el mapa</span>
            <input
              id="trip-accent"
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              style={{ height: 42, padding: 4 }}
            />
          </div>
        </div>

        <div className="field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            <span>
              {isPublic ? <Globe size={14} style={{ verticalAlign: '-2px' }} /> : <Lock size={14} style={{ verticalAlign: '-2px' }} />}{' '}
              {isPublic
                ? 'Público: cualquiera con el enlace puede ver este diario'
                : 'Privado: solo visible cuando iniciás sesión'}
            </span>
          </label>
        </div>

        {editingTrip && (
          <div className="alert-banner alert-info" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Link compartible (con preview WhatsApp):
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {shareUrl}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        )}

        <div className="dialog-footer" style={{ justifyContent: 'space-between' }}>
          {editingTrip ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleDelete}
              disabled={saving}
            >
              <Trash2 size={14} /> Eliminar viaje
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando…' : editingTrip ? 'Guardar' : 'Crear viaje'}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
