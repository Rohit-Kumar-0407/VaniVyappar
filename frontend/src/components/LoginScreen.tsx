import { useState, type FormEvent } from 'react';
import { useApp } from '../state/AppContext';
import { errorMessage } from '../utils/errors';

export function LoginScreen() {
  const { login } = useApp();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(phone.trim(), pin.trim());
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <div className="login-card">
        <div className="brand-mark" aria-hidden="true">
          V
        </div>
        <h1>VaniVyappar</h1>
        <p className="muted">Voice-first business operations. Review before every write.</p>
        <form aria-label="Login" onSubmit={handleSubmit}>
          <label htmlFor="phone">Phone number</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="username"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            required
          />
          <label htmlFor="pin">PIN</label>
          <input
            id="pin"
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            required
          />
          {error ? (
            <p className="alert" role="alert">
              {error}
            </p>
          ) : null}
          <button className="button button--primary" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="hint">Demo credentials: 9999999999 / 1234</p>
      </div>
    </main>
  );
}
