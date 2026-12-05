import { PRODUCT } from '@/config/product';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Laptop, Link as LinkIcon, MapPin, Monitor, Info } from 'lucide-react';
import { useTotems } from '@/agenda/hooks/useTotems';
import { useAuth } from '@/contexts/AuthContext';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';

export function TotemCreatePage() {
  const navigate = useNavigate();
  const { createTotem } = useTotems();
  const { currentUser } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    location: '',
    deviceId: '',
    slug: '',
  });

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (formData.name && !formData.slug) {
      const autoSlug = formData.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      setFormData((prev) => ({ ...prev, slug: autoSlug }));
    }
  }, [formData.name, formData.slug]);

  const companyId = String((currentUser as any)?.company || '').trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!companyId) {
      alert(`${T.business} não encontrado na sessão. Faça login novamente.`);
      return;
    }

    setLoading(true);
    try {
      await createTotem({
        name: formData.name,
        location: formData.location,
        deviceId: formData.deviceId || undefined,
        slug: formData.slug,
        companyId,
        status: 'offline',
      });

      navigate(`${PRODUCT.basePath}/totens`);
    } catch (error) {
      appLogger.error('Erro ao criar totem (agenda):', error);
      alert('Erro ao criar totem. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const frontendUrl = import.meta.env.VITE_FRONTEND_URL || window.location.origin;

  // Classes utilitárias para consistência
  const inputBaseClass = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 transition-all placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 disabled:bg-slate-50 disabled:text-slate-500";
  const labelBaseClass = "block text-sm font-semibold text-slate-700 mb-1.5 ml-1";
  const helperTextClass = "text-slate-500 text-xs mt-1.5 ml-1 flex items-center gap-1";

  return (
    <div className="min-h-full bg-transparent py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        
        {/* Header com Navegação */}
        <div className="flex flex-col gap-4 mb-8">
          <button
            onClick={() => navigate(`${PRODUCT.basePath}/totens`)}
            className="group flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-600 transition-colors w-fit"
          >
            <div className="p-2 bg-white rounded-lg border border-slate-200 group-hover:border-indigo-100 group-hover:bg-indigo-50 transition-all">
              <ArrowLeft className="w-4 h-4" />
            </div>
            Voltar para listagem
          </button>
          
          <div className="flex flex-col">
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Novo Totem
            </h1>
            <p className="text-slate-500 text-base mt-1 leading-relaxed">
              Configure uma nova estação de atendimento para seus clientes.
            </p>
          </div>
        </div>

        {/* Card Principal */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden transition-shadow hover:shadow-md">
          
          {/* Header do Card */}
          <div className="px-8 py-6 border-b border-slate-100 bg-white">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Monitor className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Informações Técnicas</h2>
                <p className="text-sm text-slate-500 font-medium">Defina os detalhes de identificação do hardware</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-8">
            
            {/* Grid de Inputs */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Nome do Totem */}
              <div className="md:col-span-2">
                <label htmlFor="name" className={labelBaseClass}>
                  Nome de Identificação *
                </label>
                <input
                  id="name"
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className={inputBaseClass}
                  placeholder="Ex: Totem Recepção Principal"
                />
                <div className={helperTextClass}>
                  <Info className="w-3.5 h-3.5 text-indigo-500" />
                  Nome interno para facilitar sua gestão no painel.
                </div>
              </div>

              {/* Localização */}
              <div>
                <label htmlFor="location" className={labelBaseClass}>
                  Localização Física *
                </label>
                <div className="relative group">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                  <input
                    id="location"
                    type="text"
                    required
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className={`${inputBaseClass} pl-11`}
                    placeholder="Ex: Térreo, Hall de Entrada"
                  />
                </div>
                <p className={helperTextClass}>Onde o totem está instalado fisicamente.</p>
              </div>

              {/* ID do Dispositivo */}
              <div>
                <label htmlFor="deviceId" className={labelBaseClass}>
                  ID do Hardware
                  <span className="text-slate-400 font-normal text-xs ml-1">(opcional)</span>
                </label>
                <div className="relative group">
                  <Laptop className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                  <input
                    id="deviceId"
                    type="text"
                    value={formData.deviceId}
                    onChange={(e) => setFormData({ ...formData, deviceId: e.target.value })}
                    className={`${inputBaseClass} pl-11 font-mono text-sm`}
                    placeholder="Ex: TOTEM-RECEP-01"
                  />
                </div>
                <p className={helperTextClass}>Número de patrimônio ou identificador único.</p>
              </div>

              {/* Slug da URL */}
              <div className="md:col-span-2">
                <label htmlFor="slug" className={labelBaseClass}>
                  Endereço Amigável (URL) *
                </label>
                <div className="relative group">
                  <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                  <input
                    id="slug"
                    type="text"
                    required
                    pattern="[a-z0-9\-]+"
                    value={formData.slug}
                    onChange={(e) => {
                      const value = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
                      setFormData({ ...formData, slug: value });
                    }}
                    className={`${inputBaseClass} pl-11 font-mono text-sm tracking-tight`}
                    placeholder="Ex: totem-entrada-sul"
                  />
                </div>

                {formData.slug && companyId && (
                  <div className="mt-4 p-4 bg-indigo-50/50 rounded-xl border border-indigo-100/50 animate-in fade-in slide-in-from-top-1">
                    <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest mb-1.5 ml-1">URL de acesso público</p>
                    <div className="bg-white/60 p-2.5 rounded-lg border border-white shadow-inner">
                      <code className="text-xs text-indigo-700 font-mono break-all leading-relaxed">
                        {frontendUrl}/totem/<span className="font-bold">{encodeURIComponent(companyId)}</span>/<span className="font-bold">{encodeURIComponent(formData.slug)}</span>
                      </code>
                    </div>
                  </div>
                )}
                <p className={helperTextClass}>Apenas letras minúsculas, números e hífens.</p>
              </div>
            </div>

            {/* Ações do Formulário */}
            <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-slate-100">
              <button
                type="button"
                onClick={() => navigate(`${PRODUCT.basePath}/totens`)}
                className="flex-1 px-6 py-3.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl transition-all font-semibold text-sm border border-slate-200 active:scale-[0.98]"
              >
                Descartar alterações
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-all font-semibold text-sm shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100"
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    <span>Processando registro...</span>
                  </>
                ) : (
                  'Salvar e Ativar Totem'
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Footer/Suporte */}
        <div className="mt-8 text-center">
          <p className="text-slate-400 text-sm">
            Dúvidas sobre a configuração? <span className="text-indigo-500 font-medium cursor-pointer hover:underline">Consulte nossa central de ajuda.</span>
          </p>
        </div>

      </div>
    </div>
  );
}