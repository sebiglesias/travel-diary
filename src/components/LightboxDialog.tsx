import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Trash2, X } from 'lucide-react';
import type { Photo } from '../types';
import { useDialogLightDismissFallback } from '../lib/a11y';
import { formatBytes } from '../lib/image';

interface LightboxDialogProps {
  photos: Photo[];
  initialIndex: number;
  open: boolean;
  isOwner: boolean;
  onClose: () => void;
  onDeletePhoto?: (photoId: string) => Promise<void>;
}

export function LightboxDialog({
  photos,
  initialIndex,
  open,
  isOwner,
  onClose,
  onDeletePhoto,
}: LightboxDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [index, setIndex] = useState(initialIndex);
  const [deleting, setDeleting] = useState(false);

  useDialogLightDismissFallback(dialogRef, onClose);

  useEffect(() => {
    setIndex(initialIndex);
  }, [initialIndex, photos]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open || photos.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        setIndex((i) => (i > 0 ? i - 1 : photos.length - 1));
      } else if (e.key === 'ArrowRight') {
        setIndex((i) => (i < photos.length - 1 ? i + 1 : 0));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, photos.length]);

  const current = photos[index];

  const handleDelete = async () => {
    if (!current || !onDeletePhoto) return;
    setDeleting(true);
    try {
      await onDeletePhoto(current.id);
      if (photos.length <= 1) {
        dialogRef.current?.close();
      } else {
        setIndex((i) => Math.max(0, i - 1));
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="lightbox-dialog"
      aria-labelledby="lightbox-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="lightbox-body">
        <div
          className="dialog-header"
          style={{ background: '#0b0e15', borderColor: 'rgba(255,255,255,0.12)' }}
        >
          <h2 id="lightbox-title" className="dialog-title" style={{ color: '#fff' }}>
            Foto {photos.length > 0 ? `${index + 1} / ${photos.length}` : ''}
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {isOwner && current && onDeletePhoto && (
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={handleDelete}
                disabled={deleting}
              >
                <Trash2 size={14} /> {deleting ? 'Borrando…' : 'Borrar'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', border: 'none' }}
              onClick={() => dialogRef.current?.close()}
              aria-label="Cerrar galería"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {current && (
          <>
            <div className="lightbox-stage">
              {photos.length > 1 && (
                <button
                  type="button"
                  className="lightbox-nav prev"
                  onClick={() => setIndex((i) => (i > 0 ? i - 1 : photos.length - 1))}
                  aria-label="Foto anterior"
                >
                  <ChevronLeft size={22} />
                </button>
              )}

              <img
                src={current.url}
                alt={current.caption || `Foto ${index + 1}`}
                decoding="async"
              />

              {photos.length > 1 && (
                <button
                  type="button"
                  className="lightbox-nav next"
                  onClick={() => setIndex((i) => (i < photos.length - 1 ? i + 1 : 0))}
                  aria-label="Foto siguiente"
                >
                  <ChevronRight size={22} />
                </button>
              )}
            </div>

            <div className="lightbox-meta">
              {current.caption && (
                <p style={{ margin: 0, fontSize: '0.96rem', color: '#fff' }}>{current.caption}</p>
              )}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.78rem', color: '#a1a1aa' }}>
                {current.taken_at && (
                  <span>
                    📅 {new Date(current.taken_at).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                )}
                {current.lat != null && current.lng != null && (
                  <span>
                    <MapPin size={12} style={{ verticalAlign: '-2px' }} /> {current.lat.toFixed(4)},{' '}
                    {current.lng.toFixed(4)}
                  </span>
                )}
                <span>
                  {current.mime_type.replace('image/', '').toUpperCase()} · {formatBytes(current.byte_size)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
