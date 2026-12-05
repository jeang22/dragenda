import { authThemeClass } from '@/shared/uiMode';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ModernInput } from '@/components/ModernInput';
import { apiCall } from '@/utils/api';
import { PRODUCT } from '@/config/product';

export function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const token = useMemo(() => {
    const sp = new URLSearchParams(location.search || '');
    return String(sp.get('token') || '').trim();
  }, [location.search]);

  const loginHref = PRODUCT.loginPath;

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!token) {
      setError('Link inválido. Solicite uma nova recuperação de senha.');
      return;
    }

    const p = String(password || '');
    const c = String(confirmPassword || '');

    if (p.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (p !== c) {
      setError('As senhas não conferem.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await apiCall<{ success: boolean; message?: string }>({
        endpoint: '/auth/password/reset',
        method: 'POST',
        data: { token, password: p },
      });

      setMessage(typeof response?.message === 'string' && response.message ? response.message : 'Senha redefinida com sucesso.');
      setPassword('');
      setConfirmPassword('');
    } catch (e: any) {
      const backendMessage = String(e?.response?.data?.message || '').trim();
      setError(backendMessage || 'Não foi possível redefinir sua senha.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`${authThemeClass()} flex min-h-[100dvh] w-full flex-col items-center justify-center bg-white px-6 py-12 text-slate-900`}>
      <div className="w-full max-w-md space-y-6">
        <header className="space-y-2 text-center">
          <h1 className="text-2xl sm:text-3xl font-bold">Criar nova senha</h1>
          <p className="text-sm sm:text-base text-slate-500">Digite e confirme sua nova senha.</p>
        </header>

        <form className="space-y-5" onSubmit={onSubmit}>
          <ModernInput
            label="Nova senha"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-14 md:h-12 text-base md:text-sm rounded-xl border-slate-200 bg-slate-50 focus:border-blue-500"
          />

          <ModernInput
            label="Confirmar nova senha"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full h-14 md:h-12 text-base md:text-sm rounded-xl border-slate-200 bg-slate-50 focus:border-blue-500"
          />

          {error && <p className="rounded-lg bg-red-50 p-4 text-sm text-red-500 text-center">{error}</p>}
          {message && <p className="rounded-lg bg-green-50 p-4 text-sm text-green-700 text-center">{message}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full h-14 items-center justify-center rounded-full bg-blue-600 px-6 text-base font-bold text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-blue-700 hover:shadow-blue-600/30 active:scale-[0.98] disabled:opacity-70 disabled:shadow-none disabled:active:scale-100"
          >
            {isSubmitting ? 'Salvando...' : 'Salvar nova senha'}
          </button>

          <div className="flex items-center justify-center gap-4 pt-1 text-center">
            <Link to="/forgot-password" className="text-sm font-medium text-slate-600 hover:underline">
              Reenviar link
            </Link>
            <span className="text-slate-300">•</span>
            <Link to={loginHref} className="text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline">
              Ir para o login
            </Link>
          </div>

          {message && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigate(loginHref, { replace: true })}
                className="flex w-full h-14 items-center justify-center rounded-full border border-slate-200 bg-white px-6 text-base font-bold text-slate-600 transition-all hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98]"
              >
                Voltar ao login
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
