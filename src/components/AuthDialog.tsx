import { useEffect, useId, useRef, useState } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import type { User } from '../types';
import { api } from '../lib/api';
import { useDialogLightDismissFallback } from '../lib/a11y';

interface AuthDialogProps {
  open: boolean;
  registrationEnabled?: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => Promise<void>;
}

export function AuthDialog({
  open,
  registrationEnabled = false,
  onClose,
  onAuthenticated,
}: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useDialogLightDismissFallback(dialogRef, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, display_name: displayName });
      await onAuthenticated(res.user);
      dialogRef.current?.close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setLoading(false);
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
          {mode === 'login' ? 'Iniciar sesión en Travel Diary' : 'Crear cuenta'}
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
        {registrationEnabled && (
          <div className="segmented" role="tablist" aria-label="Modo de acceso">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              <LogIn size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
            >
              <UserPlus size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Crear cuenta
            </button>
          </div>
        )}

        {error && (
          <div className="alert-banner alert-error" role="alert">
            {error}
          </div>
        )}

        {mode === 'register' && (
          <div className="field">
            <label htmlFor="auth-name">Tu nombre</label>
            <input
              id="auth-name"
              type="text"
              required
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              data-error="auth-name-err"
            />
            <div id="auth-name-err" className="error-msg">
              <span role="img" aria-label="Error">❌</span> Ingresá tu nombre para mostrar en tus diarios.
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-email">Email</label>
          <span id="auth-email-hint" className="hint">
            Formato: tu@email.com
          </span>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby="auth-email-hint"
            data-error="auth-email-err"
          />
          <div id="auth-email-err" className="error-msg">
            <span role="img" aria-label="Error">❌</span> Ingresá un email válido con el formato tu@email.com.
          </div>
        </div>

        <div className="field">
          <label htmlFor="auth-password">Contraseña</label>
          <span id="auth-password-hint" className="hint">
            Mínimo 6 caracteres. La sesión queda abierta 90 días en este dispositivo.
          </span>
          <input
            id="auth-password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="auth-password-hint"
            data-error="auth-pass-err"
          />
          <div id="auth-pass-err" className="error-msg">
            <span role="img" aria-label="Error">❌</span> La contraseña debe tener al menos 6 caracteres.
          </div>
        </div>

        <div className="dialog-footer">
          <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Ingresando…' : mode === 'login' ? 'Ingresar' : 'Crear cuenta'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
