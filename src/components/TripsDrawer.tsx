import { useEffect, useId, useRef } from 'react';
import { Globe, Lock, LogIn, LogOut, Map, Plus, X } from 'lucide-react';
import type { TripSummary, User } from '../types';
import { useDialogLightDismissFallback } from '../lib/a11y';

interface TripsDrawerProps {
  open: boolean;
  user: User | null;
  trips: TripSummary[];
  currentSlug: string;
  onSelectSlug: (slug: string) => void;
  onCreateTrip: () => void;
  onOpenAuth: () => void;
  onLogout: () => Promise<void>;
  onClose: () => void;
}

export function TripsDrawer({
  open,
  user,
  trips,
  currentSlug,
  onSelectSlug,
  onCreateTrip,
  onOpenAuth,
  onLogout,
  onClose,
}: TripsDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useDialogLightDismissFallback(dialogRef, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h2 id={titleId} className="dialog-title">
          Mis viajes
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

      <div className="dialog-body">
        {user ? (
          <>
            <div
              className="alert-banner alert-info"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{user.display_name}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{user.email}</div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  await onLogout();
                  dialogRef.current?.close();
                }}
              >
                <LogOut size={13} /> Salir
              </button>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                dialogRef.current?.close();
                onCreateTrip();
              }}
            >
              <Plus size={15} /> Nuevo viaje
            </button>

            <div className="day-list">
              {trips.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`day-card${t.slug === currentSlug ? ' active' : ''}`}
                  onClick={() => {
                    onSelectSlug(t.slug);
                    dialogRef.current?.close();
                  }}
                >
                  <div className="day-num-badge">
                    <Map size={16} />
                  </div>
                  <div>
                    <div className="day-card-title">{t.title}</div>
                    <div className="day-card-meta">
                      <span>{t.day_count ?? 0} días</span>
                      <span>{t.photo_count ?? 0} fotos</span>
                      <span>/{t.slug}</span>
                    </div>
                  </div>
                  <span className="badge">
                    {t.is_public ? <Globe size={12} /> : <Lock size={12} />}
                  </span>
                </button>
              ))}
              {trips.length === 0 && (
                <div className="chronicle-empty">Todavía no creaste viajes en tu cuenta.</div>
              )}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Iniciá sesión para crear tus propios diarios de viaje, editar crónicas y subir fotos desde el celular.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                dialogRef.current?.close();
                onOpenAuth();
              }}
            >
              <LogIn size={15} /> Iniciar sesión / Crear cuenta
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
