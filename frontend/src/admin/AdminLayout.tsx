import { Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { getAdminToken, setAdminToken } from './adminApi';

const LINKS = [
  { to: '/admin/empresas', label: 'Empresas' },
  { to: '/admin/planos', label: 'Planos' },
  { to: '/admin/cupons', label: 'Cupons' },
  { to: '/admin/ia', label: 'IA' },
];

export function AdminLayout() {
  const navigate = useNavigate();
  if (!getAdminToken()) return <Navigate to="/admin/login" replace />;
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-[rgb(var(--surface))] border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-4">
          <span className="font-semibold text-slate-900">Studio Time · Admin</span>
          <nav className="flex gap-1 flex-1" aria-label="Administração">
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) => `ui-btn ui-btn-sm ${isActive ? 'ui-btn-secondary' : 'ui-btn-ghost'}`}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <button
            className="ui-btn ui-btn-sm ui-btn-ghost"
            onClick={() => {
              setAdminToken(null);
              navigate('/admin/login', { replace: true });
            }}
          >
            Sair
          </button>
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4">
        <Outlet />
      </main>
    </div>
  );
}
