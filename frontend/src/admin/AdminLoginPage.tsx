import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { adminApi, errorMessage, getAdminToken, setAdminToken } from './adminApi';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (getAdminToken()) return <Navigate to="/admin/empresas" replace />;

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const { data } = await adminApi.post('/login', { email: form.get('email'), password: form.get('password') });
      setAdminToken(data.token);
      navigate('/admin/empresas', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível entrar.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center bg-slate-50 p-4">
      <form onSubmit={onSubmit} className="ui-surface w-full max-w-sm p-6 space-y-4 shadow-raised">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Administração</h1>
          <p className="text-sm text-slate-500">Acesso restrito ao super admin do Studio Time.</p>
        </div>
        {error && <div className="ui-alert ui-alert-error" role="alert">{error}</div>}
        <label className="block">
          <span className="ui-label">E-mail</span>
          <input className="ui-field" name="email" type="email" autoComplete="username" required />
        </label>
        <label className="block">
          <span className="ui-label">Senha</span>
          <input className="ui-field" name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="ui-btn ui-btn-primary w-full" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  );
}
