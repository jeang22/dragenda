import { useEffect, useMemo, useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';

export function AgendaGoogleReviewPage() {
  const { companyId = '' } = useParams();
  const location = useLocation();
  const [redirecting, setRedirecting] = useState(false);

  const googleUrl = useMemo(() => {
    try {
      const p = new URLSearchParams(location.search || '');
      return String(p.get('url') || '').trim();
    } catch {
      return '';
    }
  }, [location.search]);

  useEffect(() => {
    if (!googleUrl) return;
    
    // Auto-redireciona após 3 segundos
    const timer = setTimeout(() => {
      setRedirecting(true);
      window.location.assign(googleUrl);
    }, 3000);

    return () => clearTimeout(timer);
  }, [googleUrl]);

  const handleRedirect = () => {
    if (!googleUrl) return;
    setRedirecting(true);
    window.location.assign(googleUrl);
  };

  if (!googleUrl) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
        <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-8 text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Obrigado!</h2>
          <p className="text-gray-600">Sua avaliação foi enviada com sucesso.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-8 text-center">
        <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <ExternalLink size={40} className="text-blue-600" />
        </div>

        <h2 className="text-2xl font-bold text-gray-900 mb-3">
          Que tal nos avaliar no Google também?
        </h2>
        <p className="text-gray-600 mb-8">
          Sua avaliação no Google nos ajuda muito e leva apenas alguns segundos!
        </p>

        <button
          onClick={handleRedirect}
          disabled={redirecting}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold py-4 rounded-lg transition-colors mb-4"
        >
          {redirecting ? 'Redirecionando...' : 'Avaliar no Google'}
        </button>

        <p className="text-sm text-gray-500">
          {redirecting ? 'Você será redirecionado automaticamente...' : 'Redirecionamento automático em 3 segundos'}
        </p>
      </div>
    </div>
  );
}
