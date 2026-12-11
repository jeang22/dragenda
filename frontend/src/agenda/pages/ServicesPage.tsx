import { useAgendaUi } from '@/agenda/ui/AgendaUiContext';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { getAgendaProfessionals } from '@/agenda/services/agendaProfessionals.service';
import { type AgendaService, getAgendaServices, saveAgendaServices, uploadAgendaServiceImage } from '@/agenda/services/agendaServices.service';
import { getAgendaStockProducts } from '@/agenda/services/agendaStock.service';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { Icons, moneyToNumber, newId, percentToNumber } from './ServicesPage.shared';

export function ServicesPage() {
  const { currentUser } = useAuth();
  const companyId = String((currentUser as any)?.company || (currentUser as any)?.companyId || '').trim();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [list, setList] = useState<AgendaService[]>([]);
  const [professionals, setProfessionals] = useState<Array<{ id: string; name: string }>>([]);
  const [stockProducts, setStockProducts] = useState<Array<{ id: string; name: string }>>([]);

  const [isCreating, setIsCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftCategoryMode, setDraftCategoryMode] = useState<'select' | 'create'>('select');
  const [draftNewCategory, setDraftNewCategory] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftDuration, setDraftDuration] = useState('');
  const [draftPrice, setDraftPrice] = useState('');
  const [draftEnabledProfessionals, setDraftEnabledProfessionals] = useState<Record<string, boolean>>({});
  const [draftDepositEnabled, setDraftDepositEnabled] = useState(false);
  const [draftQuoteOnly, setDraftQuoteOnly] = useState(false);
  const { profile } = useAgendaUi();
  const showQuoteOnly = profile.key !== 'barbearia';
  const [draftDepositType, setDraftDepositType] = useState<'percent' | 'fixed'>('percent');
  const [draftDepositValue, setDraftDepositValue] = useState('');
  const [draftChannelSite, setDraftChannelSite] = useState(true);
  const [draftChannelTotem, setDraftChannelTotem] = useState(true);
  const [draftChannelAi, setDraftChannelAi] = useState(true);
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [draftConsumables, setDraftConsumables] = useState<Record<string, string>>({});
  const [uploadingImage, setUploadingImage] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<any>(null);
  const [editCategoryMode, setEditCategoryMode] = useState<'select' | 'create'>('select');
  const [editNewCategory, setEditNewCategory] = useState('');

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const s of list) {
      const value = String((s as any)?.category || '').trim();
      if (value) set.add(value);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [list]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const [services, profs, products] = await Promise.all([getAgendaServices(), getAgendaProfessionals(), getAgendaStockProducts()]);
        if (!alive) return;
        setList(services);
        setProfessionals(
          profs
            .filter((p: any) => p?.active !== false)
            .map((p: any) => ({ id: String(p.id), name: String(p.name) }))
        );
        setStockProducts(
          products
            .filter((p: any) => p?.active !== false)
            .filter((p: any) => p?.usedInServices === true || String(p.type || '').trim() === 'service_consumable')
            .map((p: any) => ({ id: String(p.id), name: String(p.name) }))
        );
      } catch (e: any) {
        appLogger.error(e);
        toast.error(String(e?.message || 'Falha ao carregar serviços'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const persist = async (next: AgendaService[]) => {
    setSaving(true);
    try {
      await saveAgendaServices(next);
      setList(next);
      toast.success('Serviços salvos.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar'));
    } finally {
      setSaving(false);
    }
  };

  const createValidationError = useMemo(() => {
    if (!draftName.trim()) return 'Nome é obrigatório.';
    const categoryValue = (draftCategoryMode === 'create' ? draftNewCategory : draftCategory).trim();
    if (!categoryValue) return 'Categoria é obrigatória.';
    if (!draftImageUrl.trim()) return 'Imagem do serviço é obrigatória.';
    const duration = Number(String(draftDuration || '').trim());
    if (!Number.isFinite(duration) || duration <= 0) return 'Duração (min) inválida.';
    const price = moneyToNumber(draftPrice);
    if (price == null || price < 0) return 'Preço inválido.';
    const enabledIds = Object.entries(draftEnabledProfessionals)
      .filter(([_, v]) => !!v)
      .map(([k]) => k);
      if (enabledIds.length === 0) return `Selecione ao menos 1 ${T.professionalLower} habilitado.`;

    if (draftDepositEnabled) {
      const dv = draftDepositType === 'fixed' ? moneyToNumber(draftDepositValue) : percentToNumber(draftDepositValue);
      if (dv == null || dv <= 0) return 'Valor do sinal inválido.';
      if (draftDepositType === 'percent' && dv > 100) return 'Sinal (%) deve ficar entre 0 e 100.';
    }

    if (!draftChannelSite && !draftChannelTotem && !draftChannelAi) return 'Marque ao menos 1 canal (site/totem/IA).';
    return null;
  }, [
    draftName,
    draftCategory,
    draftCategoryMode,
    draftNewCategory,
    draftImageUrl,
    draftDescription,
    draftDuration,
    draftPrice,
    draftEnabledProfessionals,
    draftDepositEnabled,
    draftDepositType,
    draftDepositValue,
    draftChannelSite,
    draftChannelTotem,
    draftChannelAi,
  ]);

  const onCreate = async () => {
    if (createValidationError) {
      toast.error(createValidationError);
      return;
    }

    const categoryValue = (draftCategoryMode === 'create' ? draftNewCategory : draftCategory).trim();
    const durationMinutes = Math.max(1, Math.round(Number(draftDuration)));
    const price = Math.max(0, moneyToNumber(draftPrice) || 0);
    const enabledProfessionalIds = Object.entries(draftEnabledProfessionals)
      .filter(([_, v]) => !!v)
      .map(([k]) => k);

    const deposit: AgendaService['deposit'] = draftDepositEnabled
      ? {
          enabled: true,
          type: draftDepositType,
          value:
            draftDepositType === 'fixed'
              ? Math.max(0, moneyToNumber(draftDepositValue) || 0)
              : Math.max(0, percentToNumber(draftDepositValue) || 0),
        }
      : { enabled: false };

    const consumables = Object.entries(draftConsumables)
      .map(([productId, qtyRaw]) => ({ productId, quantity: Number(String(qtyRaw || '').replace(',', '.')) }))
      .filter((c) => !!c.productId && Number.isFinite(c.quantity) && c.quantity > 0)
      .map((c) => ({ productId: c.productId, quantity: c.quantity }));

    const next: AgendaService[] = [
      {
        id: newId(),
        name: draftName.trim(),
        category: categoryValue,
        description: draftDescription.trim() || null,
        durationMinutes,
        price,
        imageUrl: draftImageUrl.trim(),
          consumables: consumables.length > 0 ? consumables : undefined,
        enabledProfessionalIds,
        deposit,
        channels: { site: draftChannelSite, totem: draftChannelTotem, ai: draftChannelAi },
        quoteOnly: draftQuoteOnly,
        active: true,
      },
      ...list,
    ];

    await persist(next);
    setIsCreating(false);
    setDraftName('');
    setDraftCategory('');
    setDraftCategoryMode('select');
    setDraftNewCategory('');
    setDraftDescription('');
    setDraftDuration('');
    setDraftPrice('');
    setDraftImageUrl('');
    setDraftEnabledProfessionals({});
    setDraftDepositEnabled(false);
    setDraftQuoteOnly(false);
    setDraftDepositType('percent');
    setDraftDepositValue('');
    setDraftChannelSite(true);
    setDraftChannelTotem(true);
    setDraftChannelAi(true);
    setDraftConsumables({});
  };

  const toggleActive = async (id: string) => {
    const next = list.map((s) => (s.id === id ? { ...s, active: !s.active } : s));
    await persist(next);
  };

  const startEdit = (s: AgendaService) => {
    const existingCategory = String((s as any)?.category || '').trim();
    if (existingCategory && categories.includes(existingCategory)) {
      setEditCategoryMode('select');
      setEditNewCategory('');
    } else {
      setEditCategoryMode('create');
      setEditNewCategory(existingCategory);
    }
    setEditingId(s.id);
    setEditDraft({
      id: s.id,
      name: s.name,
      category: existingCategory,
      description: (s as any)?.description || '',
      durationMinutes: String(s.durationMinutes || ''),
      price: String(s.price || ''),
      imageUrl: String((s as any)?.imageUrl || ''),
        consumables: Array.isArray((s as any)?.consumables) ? (s as any).consumables : [],
      enabledProfessionalIds: Array.isArray(s.enabledProfessionalIds) ? s.enabledProfessionalIds : [],
      depositEnabled: Boolean((s.deposit as any)?.enabled),
      quoteOnly: s.quoteOnly === true,
      depositType: (s.deposit as any)?.type === 'fixed' ? 'fixed' : 'percent',
      depositValue: (s.deposit as any)?.enabled ? String((s.deposit as any)?.value ?? '') : '',
      channels: {
        site: s.channels?.site ?? true,
        totem: s.channels?.totem ?? true,
        ai: s.channels?.ai ?? true,
      },
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const editValidationError = useMemo(() => {
    if (!editingId || !editDraft) return null;
    if (!String(editDraft.name || '').trim()) return 'Nome é obrigatório.';
    const categoryValue = (editCategoryMode === 'create' ? editNewCategory : String(editDraft.category || '')).trim();
    if (!categoryValue) return 'Categoria é obrigatória.';
    if (!String(editDraft.imageUrl || '').trim()) return 'Imagem do serviço é obrigatória.';
    const duration = Number(String(editDraft.durationMinutes || '').trim());
    if (!Number.isFinite(duration) || duration <= 0) return 'Duração (min) inválida.';
    const price = moneyToNumber(String(editDraft.price || ''));
    if (price == null || price < 0) return 'Preço inválido.';
    const enabledIds = Array.isArray(editDraft.enabledProfessionalIds)
      ? editDraft.enabledProfessionalIds.map((x: any) => String(x || '').trim()).filter(Boolean)
      : [];
      if (enabledIds.length === 0) return `Selecione ao menos 1 ${T.professionalLower} habilitado.`;

    if (editDraft.depositEnabled) {
      const dv = editDraft.depositType === 'fixed' ? moneyToNumber(String(editDraft.depositValue || '')) : percentToNumber(String(editDraft.depositValue || ''));
      if (dv == null || dv <= 0) return 'Valor do sinal inválido.';
      if (editDraft.depositType === 'percent' && dv > 100) return 'Sinal (%) deve ficar entre 0 e 100.';
    }
    if (!editDraft.channels?.site && !editDraft.channels?.totem && !editDraft.channels?.ai) return 'Marque ao menos 1 canal (site/totem/IA).';
    return null;
  }, [editingId, editDraft, editCategoryMode, editNewCategory]);

  const onSaveEdit = async () => {
    if (!editingId || !editDraft) return;
    if (editValidationError) {
      toast.error(editValidationError);
      return;
    }

    const categoryValue = (editCategoryMode === 'create' ? editNewCategory : String(editDraft.category || '')).trim();
    const durationMinutes = Math.max(1, Math.round(Number(editDraft.durationMinutes)));
    const price = Math.max(0, moneyToNumber(String(editDraft.price || '')) || 0);
    const enabledProfessionalIds = Array.isArray(editDraft.enabledProfessionalIds)
      ? editDraft.enabledProfessionalIds.map((x: any) => String(x || '').trim()).filter(Boolean)
      : [];

    const deposit: AgendaService['deposit'] = editDraft.depositEnabled
      ? {
          enabled: true,
          type: editDraft.depositType === 'fixed' ? 'fixed' : 'percent',
          value:
            editDraft.depositType === 'fixed'
              ? Math.max(0, moneyToNumber(String(editDraft.depositValue || '')) || 0)
              : Math.max(0, percentToNumber(String(editDraft.depositValue || '')) || 0),
        }
      : { enabled: false };

    const consumables = Array.isArray(editDraft.consumables)
      ? editDraft.consumables
          .map((c: any) => ({
            productId: String(c?.productId || '').trim(),
            quantity: Number(String(c?.quantity ?? '').replace(',', '.')),
          }))
          .filter((c: any) => !!c.productId && Number.isFinite(c.quantity) && c.quantity > 0)
      : [];

    const next = list.map((s) => {
      if (s.id !== editingId) return s;
      return {
        ...s,
        name: String(editDraft.name || '').trim(),
        category: categoryValue,
        description: String(editDraft.description || '').trim() || null,
        durationMinutes,
        price,
        imageUrl: String(editDraft.imageUrl || '').trim(),
        consumables: consumables.length > 0 ? consumables : undefined,
        enabledProfessionalIds,
        deposit,
        quoteOnly: !!editDraft.quoteOnly,
        channels: {
          site: !!editDraft.channels?.site,
          totem: !!editDraft.channels?.totem,
          ai: !!editDraft.channels?.ai,
        },
      } satisfies AgendaService;
    });

    await persist(next);
    cancelEdit();
  };

  const formatBRL = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number.isFinite(v) ? v : 0);

  const profById = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of professionals) m.set(p.id, p.name);
    return m;
  }, [professionals]);

  const onUploadDraftImage = async (file: File) => {
    if (!companyId) {
      toast.error(`${T.business} inválido (companyId).`);
      return;
    }
    setUploadingImage(true);
    try {
      const resp = await uploadAgendaServiceImage(companyId, file);
      const url = String((resp as any)?.url || '').trim();
      if (!url) throw new Error(String((resp as any)?.message || 'Upload falhou'));
      setDraftImageUrl(url);
      toast.success('Imagem enviada.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro no upload'));
    } finally {
      setUploadingImage(false);
    }
  };

  const onUploadEditImage = async (file: File) => {
    if (!companyId) {
      toast.error(`${T.business} inválido (companyId).`);
      return;
    }
    setUploadingImage(true);
    try {
      const resp = await uploadAgendaServiceImage(companyId, file);
      const url = String((resp as any)?.url || '').trim();
      if (!url) throw new Error(String((resp as any)?.message || 'Upload falhou'));
      setEditDraft((d: any) => ({ ...d, imageUrl: url }));
      toast.success('Imagem enviada.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro no upload'));
    } finally {
      setUploadingImage(false);
    }
  };

  // --- Classes Utilitárias (Tailwind) ---
  const inputClass = "min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition-all focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";
  const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500";
  const btnPrimary = "min-h-[44px] rounded-xl bg-slate-900 px-6 py-2 flex items-center justify-center text-sm font-medium text-white shadow-sm transition-all hover:bg-slate-800 hover:shadow-md active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed";
  const btnSecondary = "min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 flex items-center justify-center text-sm font-medium text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 active:bg-slate-100 disabled:opacity-60";

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 md:p-8 font-sans text-slate-900">
      <div className="mx-auto w-full max-w-7xl space-y-6 sm:space-y-8">
        
        {/* --- Header --- */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between w-full">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Serviços</h1>
            <p className="mt-1 sm:mt-2 text-sm sm:text-base text-slate-500 max-w-xl">
              Gerencie seu catálogo de serviços, configure preços, {T.professionalsLower} habilitados e regras de agendamento.
            </p>
          </div>
          <button
            onClick={() => setIsCreating((v) => !v)}
            className={`${btnPrimary} w-full md:w-auto flex items-center gap-2`}
          >
            {isCreating ? <Icons.X /> : <Icons.Plus />}
            {isCreating ? 'Cancelar' : 'Novo Serviço'}
          </button>
        </div>

        {/* --- Formulário de Criação (Drawer/Card) --- */}
        <div className={`overflow-hidden transition-all duration-300 ease-in-out w-full ${isCreating ? 'max-h-[3000px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 md:p-8 shadow-xl shadow-slate-200/50 w-full">
            <h2 className="mb-4 sm:mb-6 text-base sm:text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3 sm:pb-4">Cadastrar Novo Serviço</h2>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 w-full">
              
              {/* Coluna Principal */}
              <div className="md:col-span-8 space-y-4 sm:space-y-6 w-full">
                {/* Dados Básicos */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                  <div className="md:col-span-2">
                    <label className={labelClass}>Nome do Serviço</label>
                    <input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className={inputClass}
                      placeholder="Ex: Escova + Hidratação"
                    />
                  </div>
                  
                  <div>
                    <label className={labelClass}>Categoria</label>
                    {categories.length > 0 && draftCategoryMode === 'select' ? (
                      <div className="relative">
                        <select
                          value={draftCategory}
                          onChange={(e) => {
                            if (e.target.value === '__new__') {
                              setDraftCategoryMode('create');
                              setDraftCategory('');
                            } else {
                              setDraftCategory(e.target.value);
                            }
                          }}
                          className={`${inputClass} appearance-none pr-10`}
                        >
                          <option value="">Selecione...</option>
                          {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                          <option value="__new__" className="font-semibold text-indigo-600">+ Nova categoria</option>
                        </select>
                        <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          value={draftNewCategory}
                          onChange={(e) => setDraftNewCategory(e.target.value)}
                          className={inputClass}
                          placeholder="Nova Categoria"
                        />
                        {categories.length > 0 && (
                          <button onClick={() => setDraftCategoryMode('select')} className={`${btnSecondary} flex-shrink-0 px-3`} type="button">Voltar</button>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className={labelClass}>Duração (minutos)</label>
                    <input
                      value={draftDuration}
                      onChange={(e) => setDraftDuration(e.target.value)}
                      className={inputClass}
                      placeholder="Ex: 30"
                      inputMode="numeric"
                    />
                  </div>

                  <div className="md:col-span-2">
                     <label className={labelClass}>Descrição (Opcional)</label>
                     <textarea
                       value={draftDescription}
                       onChange={(e) => setDraftDescription(e.target.value)}
                       className={`${inputClass} min-h-[100px] sm:min-h-[120px] resize-none`}
                       placeholder="Detalhes que aparecerão no site de agendamento..."
                     />
                  </div>
                </div>

                {/* Preço e Sinal */}
                <div className="rounded-2xl bg-slate-50 p-4 sm:p-6 border border-slate-100 w-full">
                   <h3 className="mb-3 sm:mb-4 text-sm font-bold text-slate-900">Financeiro</h3>
                   <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                      <div>
                        <label className={labelClass}>Preço Total (R$)</label>
                        <input
                          value={draftPrice}
                          onChange={(e) => setDraftPrice(e.target.value)}
                          className={inputClass}
                          placeholder="0,00"
                          inputMode="decimal"
                        />
                      </div>
                      
                      <div className="md:col-span-2 flex flex-col justify-center sm:justify-end">
                         <div className="flex items-center gap-3 mb-2 min-h-[44px] sm:min-h-0">
                            <input 
                              type="checkbox" 
                              id="draftDeposit"
                              checked={draftDepositEnabled}
                              onChange={(e) => setDraftDepositEnabled(e.target.checked)}
                              className="h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            <label htmlFor="draftDeposit" className="text-sm font-medium text-slate-700 cursor-pointer select-none">Exigir sinal antecipado?</label>
                         </div>
                         {showQuoteOnly ? (
                            <label className="flex items-center gap-3 mb-2 min-h-[44px] sm:min-h-0 cursor-pointer">
                               <input type="checkbox" checked={draftQuoteOnly} onChange={(e) => setDraftQuoteOnly(e.target.checked)} className="h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900" />
                               <span className="text-sm font-medium text-slate-700 select-none">Preço sob orçamento</span>
                            </label>
                         ) : null}
                         
                         {draftDepositEnabled && (
                            <div className="flex gap-2 animate-in fade-in slide-in-from-top-2 w-full">
                               <select
                                 value={draftDepositType}
                                 onChange={(e) => setDraftDepositType(e.target.value as any)}
                                 className={`${inputClass} w-24 sm:w-1/3 flex-shrink-0`}
                               >
                                 <option value="percent">%</option>
                                 <option value="fixed">R$</option>
                               </select>
                               <input
                                  value={draftDepositValue}
                                  onChange={(e) => setDraftDepositValue(e.target.value)}
                                  className={`${inputClass} flex-1`}
                                  placeholder="Valor do sinal"
                                  inputMode="decimal"
                               />
                            </div>
                         )}
                      </div>
                   </div>
                </div>
              </div>

              {/* Coluna Lateral (Mídia e Configs) */}
              <div className="md:col-span-4 space-y-4 sm:space-y-6 w-full">
                
                {/* Upload Imagem */}
                <div className="w-full">
                  <label className={labelClass}>Imagem de Capa</label>
                  <div className="group relative mt-1 flex h-40 sm:h-48 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 transition-colors hover:border-slate-400 hover:bg-slate-100">
                    {draftImageUrl ? (
                      <img src={draftImageUrl} alt="Preview" className="h-full w-full rounded-2xl object-cover" />
                    ) : (
                      <div className="flex flex-col items-center justify-center pb-6 pt-5 text-slate-400">
                        <Icons.Image />
                        <p className="mt-2 text-xs font-medium">Clique para enviar</p>
                      </div>
                    )}
                    <input 
                       type="file" 
                       className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                       accept="image/*"
                       disabled={uploadingImage}
                       onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void onUploadDraftImage(f);
                          e.currentTarget.value = '';
                       }}
                    />
                    {uploadingImage && (
                       <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-white/80">
                          <div className="h-6 w-6 sm:h-5 sm:w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
                       </div>
                    )}
                  </div>
                </div>

                {/* Profissionais */}
                <div className="rounded-2xl border border-slate-200 p-4 w-full">
                   <label className={labelClass}>{T.professionals} habilitados</label>
                   <div className="mt-2 max-h-[160px] sm:max-h-[140px] overflow-y-auto space-y-1 sm:space-y-2 pr-2 custom-scrollbar">
                      {professionals.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum {T.professionalLower} cadastrado.</p>
                      ) : (
                         professionals.map((p) => (
                            <label key={p.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors min-h-[44px] sm:min-h-0">
                               <input
                                 type="checkbox"
                                 checked={!!draftEnabledProfessionals[p.id]}
                                 onChange={(e) => setDraftEnabledProfessionals(prev => ({ ...prev, [p.id]: e.target.checked }))}
                                 className="h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                               />
                               <span className="text-sm text-slate-700 select-none">{p.name}</span>
                            </label>
                         ))
                      )}
                   </div>
                </div>

                {/* Canais */}
                <div className="rounded-2xl border border-slate-200 p-4 w-full">
                   <label className={labelClass}>Visibilidade</label>
                   <div className="mt-2 flex flex-wrap gap-2 sm:gap-3">
                      {[
                        { id: 'site', label: 'Site', state: draftChannelSite, set: setDraftChannelSite },
                        { id: 'totem', label: 'Totem', state: draftChannelTotem, set: setDraftChannelTotem },
                        { id: 'ai', label: 'IA', state: draftChannelAi, set: setDraftChannelAi },
                      ].map((channel) => (
                         <label key={channel.id} className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl sm:rounded-full border px-4 py-2 sm:px-3 sm:py-1.5 text-sm sm:text-xs font-medium transition-all min-h-[44px] sm:min-h-0 flex-1 sm:flex-none ${channel.state ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                            <input 
                              type="checkbox" 
                              checked={channel.state} 
                              onChange={(e) => channel.set(e.target.checked)} 
                              className="hidden" 
                            />
                            {channel.label}
                         </label>
                      ))}
                   </div>
                </div>

              </div>

              {/* Estoque (Full Width Bottom) */}
              <div className="md:col-span-12 rounded-2xl border border-slate-200 p-4 sm:p-5 bg-slate-50/50 w-full">
                 <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-3 gap-1">
                    <label className={`${labelClass} mb-0`}>Consumo de Estoque (Opcional)</label>
                    <span className="text-xs sm:text-[10px] text-slate-500 sm:text-slate-400">Baixa automática ao realizar check-in</span>
                 </div>
                 {stockProducts.length === 0 ? (
                    <p className="text-sm text-slate-500">Cadastre produtos do tipo "Consumível" no estoque para utilizar esta função.</p>
                 ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                       {stockProducts.map((p) => (
                          <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 min-h-[52px]">
                             <span className="text-sm font-medium text-slate-700 truncate">{p.name}</span>
                             <div className="w-24 sm:w-20 flex-shrink-0">
                                <input
                                  value={draftConsumables[p.id] ?? ''}
                                  onChange={(e) => setDraftConsumables(prev => ({ ...prev, [p.id]: e.target.value }))}
                                  className="h-10 sm:h-8 w-full rounded-lg border border-slate-200 px-2 text-center text-sm sm:text-xs outline-none focus:border-slate-900"
                                  placeholder="Qtd"
                                  inputMode="decimal"
                                />
                             </div>
                          </div>
                       ))}
                    </div>
                 )}
              </div>

              {/* Footer Actions */}
              <div className="md:col-span-12 flex flex-col sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-4 sm:pt-6 gap-4">
                 {createValidationError ? (
                    <div className="text-sm sm:text-xs text-red-500 font-medium text-center sm:text-left">{createValidationError}</div>
                 ) : (
                    <div className="hidden sm:block"></div>
                 )}
                 <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                    <button onClick={() => setIsCreating(false)} className={`${btnSecondary} w-full sm:w-auto`} disabled={saving}>Cancelar</button>
                    <button onClick={() => void onCreate()} className={`${btnPrimary} w-full sm:w-auto`} disabled={saving || !!createValidationError}>
                       {saving ? 'Salvando...' : 'Cadastrar Serviço'}
                    </button>
                 </div>
              </div>

            </div>
          </div>
        </div>

        {/* --- Lista de Serviços --- */}
        <div className="space-y-4 w-full">
          {loading ? (
             <div className="flex flex-col gap-4">
               {[1,2,3].map(i => <div key={i} className="h-28 sm:h-24 w-full animate-pulse rounded-2xl bg-slate-200/50" />)}
             </div>
          ) : list.length === 0 ? (
             <div className="flex h-64 flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-slate-50 text-center px-4">
                <div className="mb-4 rounded-full bg-slate-100 p-4 text-slate-400"><Icons.Plus /></div>
                <h3 className="text-lg font-medium text-slate-900">Nenhum serviço encontrado</h3>
                <p className="text-sm text-slate-500 mt-1">Comece cadastrando seu primeiro serviço.</p>
             </div>
          ) : (
             <div className="grid grid-cols-1 gap-4 w-full">
               {list.map((s) => (
                 <div key={s.id} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:shadow-md hover:border-slate-300 w-full">
                   
                   {/* Linha Principal (View Mode) */}
                   <div className="flex flex-col sm:flex-row sm:items-center p-4 gap-4 w-full">
                      
                      <div className="flex items-start gap-4 flex-1 min-w-0">
                        {/* Imagem */}
                        <div className="h-16 w-16 sm:h-16 sm:w-16 flex-shrink-0 overflow-hidden rounded-xl bg-slate-100 border border-slate-100">
                          {s.imageUrl ? (
                             <img src={s.imageUrl} alt={s.name} className="h-full w-full object-cover" />
                          ) : (
                             <div className="flex h-full w-full items-center justify-center text-slate-300"><Icons.Image /></div>
                          )}
                        </div>

                        {/* Infos */}
                        <div className="flex-1 min-w-0">
                           <div className="flex items-center flex-wrap gap-2 mb-1">
                              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 truncate max-w-[120px] sm:max-w-full">
                                 {s.category}
                              </span>
                              {!s.active && <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-600">Inativo</span>}
                           </div>
                           <h3 className="text-base font-bold text-slate-900 truncate leading-tight">{s.name}</h3>
                           <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm text-slate-500">
                              <span className="flex items-center gap-1">⏱ {s.durationMinutes} min</span>
                              <span className="font-semibold text-slate-900">{formatBRL(s.price)}</span>
                              {s.deposit && (s.deposit as any).enabled && (
                                 <span className="text-[11px] sm:text-xs text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded font-medium">
                                    Sinal: {(s.deposit as any).type === 'fixed' ? formatBRL((s.deposit as any).value) : `${(s.deposit as any).value}%`}
                                 </span>
                              )}
                           </div>
                        </div>
                      </div>

                      {/* Ações */}
                      <div className="flex items-center gap-2 pt-3 sm:pt-0 border-t border-slate-100 sm:border-0 w-full sm:w-auto">
                         <button
                           onClick={() => void toggleActive(s.id)}
                           className={`min-h-[44px] sm:min-h-[36px] flex-1 sm:flex-none px-4 sm:px-3 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold transition-colors ${s.active ? 'bg-slate-50 text-slate-600 hover:bg-slate-100' : 'bg-green-50 text-green-700 hover:bg-green-100'}`}
                         >
                           {s.active ? 'Desativar' : 'Ativar'}
                         </button>
                         <button
                           onClick={() => editingId === s.id ? cancelEdit() : startEdit(s)}
                           className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] flex-shrink-0 flex items-center justify-center rounded-xl sm:rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                           aria-label={editingId === s.id ? "Cancelar edição" : "Editar serviço"}
                         >
                            {editingId === s.id ? <Icons.X /> : <Icons.Edit />}
                         </button>
                      </div>
                   </div>

                   {/* Modo Edição (Expandable) */}
                   {editingId === s.id && editDraft && (
                      <div className="border-t border-slate-100 bg-slate-50/80 p-4 sm:p-6 animate-in slide-in-from-top-2 fade-in duration-200">
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                            
                            {/* Form Edição - Esquerda */}
                            <div className="space-y-4">
                               <div>
                                  <label className={labelClass}>Nome</label>
                                  <input 
                                    value={editDraft.name} 
                                    onChange={(e) => setEditDraft((d: any) => ({ ...d, name: e.target.value }))}
                                    className={inputClass} 
                                  />
                               </div>
                               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-3">
                                  <div>
                                     <label className={labelClass}>Preço (R$)</label>
                                     <input 
                                       value={editDraft.price} 
                                       onChange={(e) => setEditDraft((d: any) => ({ ...d, price: e.target.value }))}
                                       className={inputClass}
                                       inputMode="decimal" 
                                     />
                                  </div>
                                  <div>
                                     <label className={labelClass}>Duração (min)</label>
                                     <input 
                                       value={editDraft.durationMinutes} 
                                       onChange={(e) => setEditDraft((d: any) => ({ ...d, durationMinutes: e.target.value }))}
                                       className={inputClass}
                                       inputMode="numeric" 
                                     />
                                  </div>
                               </div>
                               <div>
                                 <label className={labelClass}>Categoria</label>
                                 {categories.length > 0 && editCategoryMode === 'select' ? (
                                    <select
                                       value={editDraft.category}
                                       onChange={(e) => {
                                          if (e.target.value === '__new__') {
                                             setEditCategoryMode('create');
                                             setEditNewCategory('');
                                          } else {
                                             setEditDraft((d: any) => ({ ...d, category: e.target.value }));
                                          }
                                       }}
                                       className={inputClass}
                                    >
                                       {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                                       <option value="__new__">+ Nova categoria</option>
                                    </select>
                                 ) : (
                                    <div className="flex gap-2">
                                       <input value={editNewCategory} onChange={(e) => setEditNewCategory(e.target.value)} className={inputClass} placeholder="Nome da categoria" />
                                       <button onClick={() => setEditCategoryMode('select')} className={`${btnSecondary} px-3`} type="button">Voltar</button>
                                    </div>
                                 )}
                               </div>
                               
                               {/* Edit Image */}
                               <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-3 sm:p-4 bg-white rounded-xl sm:rounded-2xl border border-slate-200">
                                  <div className="h-24 w-full sm:h-16 sm:w-20 bg-slate-100 rounded-lg overflow-hidden flex-shrink-0 relative">
                                     <img src={editDraft.imageUrl} className="h-full w-full object-cover" />
                                     {uploadingImage && (
                                       <div className="absolute inset-0 flex items-center justify-center bg-white/60">
                                          <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
                                       </div>
                                     )}
                                  </div>
                                  <div className="flex-1 w-full">
                                     <label className="block text-xs font-semibold text-slate-900 mb-1.5">Trocar Imagem de Capa</label>
                                     <div className="relative">
                                       <input 
                                          type="file" 
                                          accept="image/*"
                                          disabled={uploadingImage}
                                          onChange={(e) => {
                                             const f = e.target.files?.[0];
                                             if (f) void onUploadEditImage(f);
                                             e.currentTarget.value = '';
                                          }}
                                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                       />
                                       <button type="button" className={`${btnSecondary} w-full sm:w-auto h-9 sm:h-8 text-xs bg-slate-50 border-slate-200 hover:bg-slate-100`}>
                                         Escolher arquivo...
                                       </button>
                                     </div>
                                  </div>
                               </div>
                            </div>

                            {/* Form Edição - Direita */}
                            <div className="space-y-4">
                               <div className="rounded-xl sm:rounded-2xl bg-white border border-slate-200 p-4 max-h-[220px] overflow-y-auto custom-scrollbar">
                                <label className={`${labelClass} mb-3`}>{T.professionals} habilitados</label>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-2">
                                     {professionals.map((p) => (
                                        <label key={p.id} className="flex items-center gap-3 sm:gap-2 min-h-[32px] sm:min-h-0">
                                           <input 
                                             type="checkbox"
                                             checked={Array.isArray(editDraft.enabledProfessionalIds) && editDraft.enabledProfessionalIds.includes(p.id)}
                                             onChange={(e) => {
                                                const checked = e.target.checked;
                                                setEditDraft((d: any) => {
                                                   const prev = Array.isArray(d.enabledProfessionalIds) ? d.enabledProfessionalIds : [];
                                                   const next = checked ? Array.from(new Set([...prev, p.id])) : prev.filter((x: any) => x !== p.id);
                                                   return { ...d, enabledProfessionalIds: next };
                                                });
                                             }}
                                             className="h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                                           />
                                           <span className="text-sm text-slate-700 select-none">{p.name}</span>
                                        </label>
                                     ))}
                                  </div>
                               </div>

                               <div className="grid grid-cols-3 gap-2 sm:gap-3">
                                  {['site', 'totem', 'ai'].map((ch) => (
                                     <label key={ch} className="flex flex-col items-center justify-center p-3 sm:p-2 bg-white border border-slate-200 rounded-xl cursor-pointer hover:border-slate-300 transition-colors">
                                        <span className="text-xs font-bold uppercase text-slate-500 mb-2 sm:mb-1">{ch}</span>
                                        <input 
                                          type="checkbox"
                                          checked={!!editDraft.channels?.[ch]}
                                          onChange={(e) => setEditDraft((d: any) => ({ ...d, channels: { ...d.channels, [ch]: e.target.checked } }))}
                                          className="h-5 w-5 sm:h-4 sm:w-4 rounded-md border-slate-300 text-slate-900 focus:ring-slate-900"
                                        />
                                     </label>
                                  ))}
                               </div>
                               {showQuoteOnly ? (
                                  <label className="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer">
                                     <input type="checkbox" checked={!!editDraft.quoteOnly} onChange={(e) => setEditDraft((d: any) => ({ ...d, quoteOnly: e.target.checked }))} className="mt-0.5 h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900" />
                                     <span className="text-sm text-slate-700"><b>Preço sob orçamento</b><br /><span className="text-xs text-slate-500">No modo misto, o site pede ideia, fotos, tamanho e local em vez de agendar direto.</span></span>
                                  </label>
                               ) : null}
                            </div>
                         </div>

                         <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between border-t border-slate-200/60 pt-4 sm:pt-4 gap-4">
                            {editValidationError ? (
                               <div className="text-sm sm:text-xs text-red-600 font-semibold text-center sm:text-left">{editValidationError}</div>
                            ) : (
                               <div className="hidden sm:block"></div>
                            )}
                            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                               <button onClick={cancelEdit} className={`${btnSecondary} w-full sm:w-auto bg-white`}>Cancelar</button>
                               <button onClick={() => void onSaveEdit()} className={`${btnPrimary} w-full sm:w-auto`} disabled={saving || !!editValidationError}>
                                  {saving ? 'Salvando...' : 'Salvar Alterações'}
                               </button>
                            </div>
                         </div>
                      </div>
                   )}
                 </div>
               ))}
             </div>
          )}
        </div>
      </div>
    </div>
  );
}