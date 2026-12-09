import { useState } from 'react';
import { api, ApiError } from '../api/client';
import { SystemWindow } from '../ui/kit';

export default function Login({ hasPassword, onDone }: { hasPassword: boolean; onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/api/auth/login', { method: 'POST', json: { password: pw } });
      onDone();
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : 'Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="grid min-h-screen place-items-center px-4" style={{ paddingTop: 'var(--safe-top)' }}>
      <div className="w-full max-w-sm">
        <SystemWindow title="THE SYSTEM" id="login">
          {hasPassword ? (
            <form onSubmit={submit} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-px text-px-s text-text-2">Password</span>
                <input className="field" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
              </label>
              {err && <p className="font-mono text-sm text-warning" role="alert">[ SYSTEM ] {err}</p>}
              <button className="btn btn-primary" type="submit" disabled={busy || !pw}>Enter</button>
            </form>
          ) : (
            <p className="font-mono text-sm text-text">[ SYSTEM ] No password set yet. On the laptop run <code className="text-phosphor">python tasks.py set-password</code>, then reload.</p>
          )}
        </SystemWindow>
      </div>
    </main>
  );
}
