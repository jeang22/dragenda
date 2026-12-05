import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { getAgendaProfessionals } from '@/agenda/services/agendaProfessionals.service';
import { getAgendaServices } from '@/agenda/services/agendaServices.service';
import { getAgendaClients, saveAgendaClients, type AgendaClient, type AgendaClientOrigin } from '@/agenda/services/agendaClients.service';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { InputGroup, SectionTitle, fmtDateOnly, fmtDateTime, fmtPhone, newNowIso, normalizePhone, originLabel, toIsoFromDateInput } from './ClientsPage.shared';

// --- Componente Principal ---

export function ClientsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clients, setClients] = useState<AgendaClient[]>([]);
  const [query, setQuery] = useState('');

  const PAGE_SIZE = 15;
  const [page, setPage] = useState(1);

  const [isCreating, setIsCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftOrigin, setDraftOrigin] = useState<AgendaClientOrigin>('atendimento');

  const [draftEmail, setDraftEmail] = useState('');
  const [draftBirthDate, setDraftBirthDate] = useState('');
  const [draftGender, setDraftGender] = useState<NonNullable<AgendaClient['gender']> | ''>('');
  const [draftCpf, setDraftCpf] = useState('');
  const [draftAddress, setDraftAddress] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftPreferences, setDraftPreferences] = useState('');
  const [draftAllergies, setDraftAllergies] = useState('');
  const [draftLgpdConsent, setDraftLgpdConsent] = useState(false);
  const [draftMarketingOptOut, setDraftMarketingOptOut] = useState(false);

  const [editingPhone, setEditingPhone] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<any>(null);

  const [serviceNameById, setServiceNameById] = useState<Map<string, string>>(new Map());
  const [professionalNameById, setProfessionalNameById] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const [rawClients, services, professionals] = await Promise.all([
          getAgendaClients(),
          getAgendaServices(),
          getAgendaProfessionals(),
        ]);
        if (!alive) return;

        setClients(rawClients);

        const sMap = new Map<string, string>();
        for (const s of services) sMap.set(String(s.id), String(s.name));
        setServiceNameById(sMap);

        const pMap = new Map<string, string>();
        for (const p of professionals) pMap.set(String(p.id), String(p.name));
        setProfessionalNameById(pMap);
      } catch (e: any) {
        appLogger.error(e);
        toast.error(String(e?.message || 'Falha ao carregar clientes'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const persist = async (next: AgendaClient[]) => {
    setSaving(true);
    try {
      await saveAgendaClients(next);
      setClients(next);
      toast.success('Clientes salvos com sucesso.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar clientes'));
    } finally {
      setSaving(false);
    }
  };

  const onCreate = async () => {
    const name = String(draftName || '').trim();
    const phone = normalizePhone(draftPhone);
    if (!name) return toast.error('O nome do cliente é obrigatório.');
    if (!phone) return toast.error('O telefone (WhatsApp) é obrigatório.');
    if (phone.length < 10) return toast.error('Formato de telefone inválido.');

    const now = newNowIso();
    const idx = clients.findIndex((c) => normalizePhone(c.phone) === phone);

    const payload: Partial<AgendaClient> = {
      phone,
      name,
      originLast: draftOrigin,
      updatedAt: now,
      lastInteractionAt: now,
      email: draftEmail.trim() || null,
      birthDate: toIsoFromDateInput(draftBirthDate),
      gender: draftGender || null,
      cpf: String(draftCpf || '').replace(/\D+/g, '').trim() || null,
      address: draftAddress.trim() || null,
      notes: draftNotes.trim() || null,
      preferences: draftPreferences.trim() || null,
      allergies: draftAllergies.trim() || null,
      lgpd: {
        consent: !!draftLgpdConsent,
        consentAt: draftLgpdConsent ? now : null,
        consentOrigin: draftLgpdConsent ? draftOrigin : null,
        marketingOptOut: !!draftMarketingOptOut,
      },
    };

    let next: AgendaClient[];
    if (idx >= 0) {
      const current = clients[idx];
      next = clients.map((c, i) => {
        if (i !== idx) return c;
        return {
          ...c,
          name: payload.name || c.name,
          originLast: payload.originLast || c.originLast,
          updatedAt: now,
          lastInteractionAt: now,
          email: payload.email ?? c.email ?? null,
          birthDate: payload.birthDate ?? c.birthDate ?? null,
          gender: payload.gender ?? c.gender ?? null,
          cpf: payload.cpf ?? c.cpf ?? null,
          address: payload.address ?? c.address ?? null,
          notes: payload.notes ?? c.notes ?? null,
          preferences: payload.preferences ?? c.preferences ?? null,
          allergies: payload.allergies ?? c.allergies ?? null,
          lgpd: payload.lgpd || c.lgpd,
        } as AgendaClient;
      });
      toast.success('Cliente existente atualizado.');
    } else {
      const created: AgendaClient = {
        phone,
        name,
        originFirst: draftOrigin,
        originLast: draftOrigin,
        createdAt: now,
        updatedAt: now,
        lastInteractionAt: now,
        lastVisitAt: null,
        serviceHistory: [],
        professionalKeys: [],
        reviews: [],
        email: payload.email ?? null,
        birthDate: payload.birthDate ?? null,
        gender: payload.gender ?? null,
        cpf: payload.cpf ?? null,
        address: payload.address ?? null,
        notes: payload.notes ?? null,
        preferences: payload.preferences ?? null,
        allergies: payload.allergies ?? null,
        lgpd: payload.lgpd,
      };
      next = [created, ...clients];
    }

    await persist(next);
    setIsCreating(false);
    setDraftName('');
    setDraftPhone('');
    setDraftOrigin('atendimento');
    setDraftEmail('');
    setDraftBirthDate('');
    setDraftGender('');
    setDraftCpf('');
    setDraftAddress('');
    setDraftNotes('');
    setDraftPreferences('');
    setDraftAllergies('');
    setDraftLgpdConsent(false);
    setDraftMarketingOptOut(false);
  };

  const startEdit = (c: AgendaClient) => {
    setEditingPhone(c.phone);
    setEditDraft({
      phone: c.phone,
      name: c.name || '',
      originLast: c.originLast,
      email: c.email || '',
      birthDate: fmtDateOnly(c.birthDate || null),
      gender: c.gender || '',
      cpf: c.cpf || '',
      address: c.address || '',
      notes: c.notes || '',
      preferences: c.preferences || '',
      allergies: c.allergies || '',
      lgpdConsent: !!c.lgpd?.consent,
      marketingOptOut: !!c.lgpd?.marketingOptOut,
    });
  };

  const cancelEdit = () => {
    setEditingPhone(null);
    setEditDraft(null);
  };

  const saveEdit = async () => {
    if (!editingPhone || !editDraft) return;
    const name = String(editDraft.name || '').trim();
    if (!name) return toast.error('O nome do cliente é obrigatório.');
    const now = newNowIso();

    const next = clients.map((c) => {
      if (normalizePhone(c.phone) !== normalizePhone(editingPhone)) return c;
      const originLast = (String(editDraft.originLast || '').trim() as AgendaClientOrigin) || c.originLast;
      const consent = !!editDraft.lgpdConsent;
      return {
        ...c,
        name,
        originLast,
        updatedAt: now,
        lastInteractionAt: now,
        email: String(editDraft.email || '').trim() || null,
        birthDate: toIsoFromDateInput(String(editDraft.birthDate || '').trim()),
        gender: (String(editDraft.gender || '').trim() as any) || null,
        cpf: String(editDraft.cpf || '').replace(/\D+/g, '').trim() || null,
        address: String(editDraft.address || '').trim() || null,
        notes: String(editDraft.notes || '').trim() || null,
        preferences: String(editDraft.preferences || '').trim() || null,
        allergies: String(editDraft.allergies || '').trim() || null,
        lgpd: {
          consent,
          consentAt: consent ? (c.lgpd?.consentAt || now) : null,
          consentOrigin: consent ? (c.lgpd?.consentOrigin || originLast) : null,
          marketingOptOut: !!editDraft.marketingOptOut,
        },
      } as AgendaClient;
    });

    await persist(next);
    cancelEdit();
  };

  const filtered = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return clients;
    const qDigits = q.replace(/\D+/g, '');
    return clients.filter((c) => {
      const name = String(c.name || '').toLowerCase();
      const aliases = (Array.isArray((c as any).aliases) ? ((c as any).aliases as any[]) : [])
        .map((a) => String(a || '').trim())
        .filter(Boolean);
      const aliasesHit = aliases.some((a) => a.toLowerCase().includes(q));
      const phone = String(c.phone || '').replace(/\D+/g, '');
      return (name && name.includes(q)) || aliasesHit || (qDigits && phone.includes(qDigits));
    });
  }, [clients, query]);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  }, [filtered.length]);

  const pageClients = useMemo(() => {
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page, totalPages]);

  useEffect(() => {
    setPage(1);
  }, [query]);

  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages]);

  const rows = useMemo(() => {
    return pageClients.map((c) => {
      const lastServices = [...(c.serviceHistory || [])]
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .map((e) => {
          const sid = String(e.serviceKey || '').trim();
          if (!sid) return null;
          return serviceNameById.get(sid) || sid;
        })
        .filter(Boolean) as string[];

      const lastServicePreview = Array.from(new Set(lastServices)).slice(0, 3);

      const profPreview = (c.professionalKeys || [])
        .map((id) => professionalNameById.get(id) || id)
        .slice(0, 3);

      const reviewsCount = Array.isArray(c.reviews) ? c.reviews.length : 0;
      const avgRating = reviewsCount
        ? Math.round(((c.reviews || []).reduce((acc, r) => acc + Number(r.rating || 0), 0) / reviewsCount) * 10) / 10
        : null;

      return {
        client: c,
        lastServicePreview,
        profPreview,
        reviewsCount,
        avgRating,
      };
    });
  }, [pageClients, professionalNameById, serviceNameById]);

  // --- Styles ---
  const inputClassName = "w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all outline-none";
  const selectClassName = "w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all outline-none appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%22%200%22%2020%22%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%2364748B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px] bg-no-repeat bg-[right_0.75rem_center]";
  const textAreaClassName = "w-full min-h-[84px] rounded-xl border border-slate-200 px-3.5 py-3 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all outline-none resize-y";
  const btnPrimary = "min-h-[44px] px-6 rounded-xl text-sm font-semibold transition-all duration-200 shadow-md flex items-center justify-center gap-2 whitespace-nowrap bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-indigo-200 active:scale-95 disabled:opacity-70 disabled:pointer-events-none";
  const btnSecondary = "min-h-[44px] px-6 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 text-sm font-semibold transition-all duration-200 flex items-center justify-center gap-2 whitespace-nowrap active:scale-95 disabled:opacity-70 disabled:pointer-events-none";

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 md:p-8 lg:p-10 font-sans text-slate-900">
      <div className="mx-auto w-full max-w-7xl space-y-6 sm:space-y-10">
        
        {/* --- Header Section --- */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 w-full">
          <div className="space-y-1 sm:space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Base de Clientes
            </h1>
            <p className="text-sm sm:text-base text-slate-500 max-w-2xl leading-relaxed">
              Gerencie seus contatos, visualize histórico de atendimentos e preferências. 
              <span className="hidden sm:inline"> O CRM salva automaticamente novos contatos vindos de qualquer canal.</span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row w-full md:w-auto items-stretch sm:items-center gap-3">
            <div className="relative group w-full sm:w-72">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              </div>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-h-[44px] sm:min-h-[48px] w-full rounded-xl sm:rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm outline-none transition-all placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 shadow-sm"
                placeholder="Buscar por nome ou telefone..."
              />
            </div>
            
            <button
              type="button"
              onClick={() => setIsCreating((v) => !v)}
              className={isCreating ? btnSecondary : btnPrimary}
            >
              {isCreating ? (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                  Cancelar
                </>
              ) : (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                  Novo Cliente
                </>
              )}
            </button>
          </div>
        </div>

        {/* --- Create Form (Drawer/Card) --- */}
        <div className={`transition-all duration-500 ease-in-out overflow-hidden w-full ${isCreating ? 'max-h-[3000px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 md:p-8 shadow-xl shadow-slate-200/50 w-full">
            <div className="flex items-center gap-3 mb-6 sm:mb-8 border-b border-slate-100 pb-4 sm:pb-6">
              <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 flex-shrink-0">
                <svg width="24" height="24" className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" x2="20" y1="8" y2="14"/><line x1="23" x2="17" y1="11" y2="11"/></svg>
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-slate-900">Novo Cadastro</h2>
                <p className="text-xs sm:text-sm text-slate-500">Preencha os dados abaixo para registrar um novo cliente.</p>
              </div>
            </div>

            <div className="space-y-6 sm:space-y-8 w-full">
              {/* Nível 1 */}
              <div className="w-full">
                <SectionTitle>Identificação Básica</SectionTitle>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 w-full">
                   <div className="md:col-span-5 w-full">
                    <InputGroup label="Nome Completo" subLabel="*">
                      <input
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className={inputClassName}
                        placeholder="Ex: Ana Silva"
                      />
                    </InputGroup>
                  </div>
                  <div className="md:col-span-4 w-full">
                    <InputGroup label="WhatsApp" subLabel="*">
                      <input
                        value={draftPhone}
                        onChange={(e) => setDraftPhone(e.target.value)}
                        className={inputClassName}
                        placeholder="(00) 00000-0000"
                        inputMode="tel"
                      />
                    </InputGroup>
                  </div>
                  <div className="md:col-span-3 w-full">
                    <InputGroup label="Origem">
                      <select
                        value={draftOrigin}
                        onChange={(e) => setDraftOrigin(e.target.value as any)}
                        className={selectClassName}
                      >
                        <option value="totem_checkin">Totem</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="site_booking">Site</option>
                        <option value="atendimento">Atendimento</option>
                        <option value="importacao">Importação</option>
                        <option value="ai_booking">IA</option>
                      </select>
                    </InputGroup>
                  </div>
                </div>
              </div>

              {/* Nível 2/3 */}
              <div className="bg-slate-50/60 rounded-2xl p-4 sm:p-6 border border-slate-100 w-full">
                 <SectionTitle>Detalhes Adicionais (Opcional)</SectionTitle>
                 <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 w-full">
                    <div className="w-full">
                      <InputGroup label="Email">
                        <input value={draftEmail} onChange={(e) => setDraftEmail(e.target.value)} className={inputClassName} placeholder="email@exemplo.com" inputMode="email" />
                      </InputGroup>
                    </div>
                    <div className="w-full">
                      <InputGroup label="Data de Nascimento">
                        <input type="date" value={draftBirthDate} onChange={(e) => setDraftBirthDate(e.target.value)} className={inputClassName} />
                      </InputGroup>
                    </div>
                    <div className="w-full">
                      <InputGroup label="Gênero">
                        <select value={draftGender} onChange={(e) => setDraftGender(e.target.value as any)} className={selectClassName}>
                          <option value="">Selecione...</option>
                          <option value="male">Masculino</option>
                          <option value="female">Feminino</option>
                          <option value="other">Outro</option>
                          <option value="unspecified">Prefere não informar</option>
                        </select>
                      </InputGroup>
                    </div>
                    
                    <div className="md:col-span-1 w-full">
                      <InputGroup label="CPF">
                        <input value={draftCpf} onChange={(e) => setDraftCpf(e.target.value)} className={inputClassName} inputMode="numeric" placeholder="000.000.000-00" />
                      </InputGroup>
                    </div>
                    <div className="md:col-span-2 w-full">
                       <InputGroup label="Endereço">
                        <input value={draftAddress} onChange={(e) => setDraftAddress(e.target.value)} className={inputClassName} placeholder="Rua, Número - Bairro" />
                      </InputGroup>
                    </div>

                    <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 pt-2 w-full">
                       <div className="w-full">
                         <InputGroup label="Observações Gerais">
                          <textarea value={draftNotes} onChange={(e) => setDraftNotes(e.target.value)} className={textAreaClassName} placeholder="Notas internas sobre o cliente..." />
                         </InputGroup>
                       </div>
                       <div className="w-full">
                         <InputGroup label="Preferências">
                          <textarea value={draftPreferences} onChange={(e) => setDraftPreferences(e.target.value)} className={textAreaClassName} placeholder="Ex: Prefere horários pela manhã..." />
                         </InputGroup>
                       </div>
                       <div className="w-full">
                         <InputGroup label="Alergias / Restrições">
                          <textarea value={draftAllergies} onChange={(e) => setDraftAllergies(e.target.value)} className={textAreaClassName} placeholder="Ex: Alergia a látex..." />
                         </InputGroup>
                       </div>
                    </div>
                 </div>
              </div>

              {/* LGPD */}
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
                 <div>
                    <h4 className="text-sm font-bold text-amber-900 flex items-center gap-2">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                      Privacidade e LGPD
                    </h4>
                    <p className="text-xs text-amber-800 mt-1">Ao marcar, a data e origem do consentimento serão registradas.</p>
                 </div>
                 <div className="flex flex-col sm:flex-row gap-3 sm:gap-6 w-full md:w-auto">
                    <label className="flex items-center gap-3 cursor-pointer group min-h-[44px] sm:min-h-0">
                      <div className="relative flex items-center flex-shrink-0">
                        <input type="checkbox" className="peer h-6 w-6 sm:h-5 sm:w-5 cursor-pointer appearance-none rounded-md border border-amber-400 checked:bg-amber-600 checked:border-amber-600 transition-all" checked={draftLgpdConsent} onChange={(e) => setDraftLgpdConsent(e.target.checked)} />
                        <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 sm:w-3.5 sm:h-3.5 pointer-events-none opacity-0 peer-checked:opacity-100 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                      </div>
                      <span className="text-sm font-medium text-amber-900 group-hover:text-amber-700">Consentimento de Dados</span>
                    </label>

                    <label className="flex items-center gap-3 cursor-pointer group min-h-[44px] sm:min-h-0">
                      <div className="relative flex items-center flex-shrink-0">
                        <input type="checkbox" className="peer h-6 w-6 sm:h-5 sm:w-5 cursor-pointer appearance-none rounded-md border border-amber-400 checked:bg-amber-600 checked:border-amber-600 transition-all" checked={draftMarketingOptOut} onChange={(e) => setDraftMarketingOptOut(e.target.checked)} />
                        <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 sm:w-3.5 sm:h-3.5 pointer-events-none opacity-0 peer-checked:opacity-100 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                      </div>
                      <span className="text-sm font-medium text-amber-900 group-hover:text-amber-700">Não enviar Marketing</span>
                    </label>
                 </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100 w-full">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void onCreate()}
                  className={`${btnPrimary} w-full sm:w-auto px-8`}
                >
                  {saving ? 'Salvando Registro...' : 'Salvar Novo Cliente'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* --- List Section --- */}
        <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col w-full">
          {loading ? (
             <div className="p-8 sm:p-12 text-center w-full">
               <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-slate-100 border-t-indigo-600 mb-4"></div>
               <div className="text-sm font-medium text-slate-500">Carregando carteira de clientes...</div>
             </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 sm:p-16 text-center flex flex-col items-center justify-center text-slate-500 w-full">
               <div className="h-16 w-16 bg-slate-50 rounded-full flex items-center justify-center mb-4 flex-shrink-0">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-slate-300"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
               </div>
               <p className="text-lg font-medium text-slate-900">Nenhum cliente encontrado</p>
               <p className="text-sm mt-1">Tente ajustar sua busca ou adicione um novo cliente.</p>
            </div>
          ) : (
            <div className="w-full overflow-x-auto custom-scrollbar">
              <div className="min-w-[800px] w-full">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/50">
                      <th className="px-4 sm:px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400">Cliente</th>
                      <th className="px-4 sm:px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400">Origem</th>
                      <th className="px-4 sm:px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400">Última Visita</th>
                      <th className="px-4 sm:px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400">Serviços Recentes</th>
                      <th className="px-4 sm:px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400">{T.professionals}</th>
                      <th className="px-4 sm:px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 text-center">Avaliação</th>
                      <th className="px-4 sm:px-6 py-4 text-xs font-bold uppercase tracking-wider text-slate-400 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {rows.map((r) => (
                      <tr key={r.client.phone} className="group hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 sm:px-6 py-4 align-top">
                          <div className="min-w-[150px]">
                             <div className="font-semibold text-slate-900 text-sm group-hover:text-indigo-700 transition-colors truncate">{r.client.name || 'Sem nome'}</div>
                             {Array.isArray((r.client as any).aliases) && ((r.client as any).aliases as any[]).length > 0 && (
                               <div className="mt-1 flex flex-wrap gap-1.5 max-w-[260px]">
                                 {((r.client as any).aliases as any[])
                                   .map((a) => String(a || '').trim())
                                   .filter(Boolean)
                                   .filter((a) => a.toLowerCase() !== String(r.client.name || '').trim().toLowerCase())
                                   .slice(0, 3)
                                   .map((a) => (
                                     <span
                                       key={a}
                                       className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-500/10 max-w-[100px] truncate"
                                       title="Dependente/alias"
                                     >
                                       {a}
                                     </span>
                                   ))}
                                 {((r.client as any).aliases as any[])
                                   .map((a) => String(a || '').trim())
                                   .filter(Boolean)
                                   .filter((a) => a.toLowerCase() !== String(r.client.name || '').trim().toLowerCase()).length > 3 && (
                                   <span className="text-[10px] font-medium text-slate-400">
                                     +{((r.client as any).aliases as any[])
                                       .map((a) => String(a || '').trim())
                                       .filter(Boolean)
                                       .filter((a) => a.toLowerCase() !== String(r.client.name || '').trim().toLowerCase()).length - 3}
                                   </span>
                                 )}
                               </div>
                             )}
                             <div className="text-xs text-slate-500 font-mono mt-0.5 whitespace-nowrap">{fmtPhone(r.client.phone)}</div>
                          </div>
                        </td>
                        <td className="px-4 sm:px-6 py-4 align-top">
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-[10px] sm:text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-500/10 whitespace-nowrap">
                            {originLabel(r.client.originLast)}
                          </span>
                        </td>
                        <td className="px-4 sm:px-6 py-4 align-top">
                           <div className="text-xs sm:text-sm text-slate-600 whitespace-nowrap">{fmtDateTime(r.client.lastVisitAt)}</div>
                        </td>
                        <td className="px-4 sm:px-6 py-4 align-top">
                          {r.lastServicePreview.length === 0 ? (
                            <span className="text-slate-300 text-sm">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5 max-w-[150px] sm:max-w-[200px]">
                              {r.lastServicePreview.map((s) => (
                                <span key={s} className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-1 text-[10px] sm:text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-600/10 truncate max-w-full">
                                  {s}
                               </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 sm:px-6 py-4 align-top">
                          {r.client.professionalKeys.length === 0 ? (
                             <span className="text-slate-300 text-sm">—</span>
                          ) : (
                            <div className="flex flex-col gap-1 min-w-[100px]">
                               {r.profPreview.length > 0 && (
                                 <div className="flex flex-wrap gap-1">
                                    {r.profPreview.map((p) => (
                                      <span key={p} className="text-[10px] sm:text-xs text-slate-600 bg-white border border-slate-100 rounded px-1.5 py-0.5 truncate max-w-[100px]">
                                        {p}
                                      </span>
                                    ))}
                                 </div>
                               )}
                               {r.client.professionalKeys.length > 3 && (
                                 <span className="text-[10px] text-slate-400">+{r.client.professionalKeys.length - 3} outros</span>
                               )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 sm:px-6 py-4 align-top text-center">
                          {r.reviewsCount === 0 ? (
                            <span className="text-slate-300 text-sm">—</span>
                          ) : (
                            <div className="flex flex-col items-center">
                               <div className="flex items-center gap-1">
                                  <span className="font-bold text-slate-900 text-sm">{r.avgRating ?? '-'}</span>
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-amber-400"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                               </div>
                               <span className="text-[10px] text-slate-400 whitespace-nowrap">{r.reviewsCount} rev</span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 sm:px-6 py-4 align-top text-right">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => (editingPhone === r.client.phone ? cancelEdit() : startEdit(r.client))}
                            className="group/btn min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-xl sm:rounded-lg border border-slate-200 bg-white text-slate-400 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50 transition-all disabled:opacity-50"
                            title="Editar Cliente"
                          >
                             {editingPhone === r.client.phone ? (
                                <svg width="20" height="20" className="sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                             ) : (
                                <svg width="20" height="20" className="sm:w-4 sm:h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                             )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-3 px-4 sm:px-6 py-4 border-t border-slate-100 bg-white w-full">
                <div className="text-xs text-slate-500 font-medium text-center sm:text-left">
                  Mostrando <span className="font-semibold text-slate-700">{rows.length}</span> de{' '}
                  <span className="font-semibold text-slate-700">{filtered.length}</span> clientes
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:pointer-events-none flex-1 sm:flex-none"
                  >
                    Anterior
                  </button>

                  <div className="text-sm font-semibold text-slate-700 px-2 sm:px-3">
                    {page} / {totalPages}
                  </div>

                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:pointer-events-none flex-1 sm:flex-none"
                  >
                    Próxima
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* --- Edit Form Section (Appears below list for focus) --- */}
        {editingPhone && editDraft && (
           <div className="fixed inset-0 z-[100] p-0 sm:p-4 md:p-6 bg-slate-900/40 backdrop-blur-sm flex items-end sm:items-center justify-center animate-fade-in">
              <div className="animate-sheet-in bg-white w-full max-w-4xl rounded-t-3xl sm:rounded-3xl shadow-2xl p-4 sm:p-6 md:p-8 max-h-[90vh] sm:max-h-[85vh] overflow-y-auto custom-scrollbar border border-white/20 flex flex-col">
                 <div className="flex items-center justify-between mb-4 sm:mb-6 flex-shrink-0">
                    <div>
                       <h2 className="text-lg sm:text-xl font-bold text-slate-900">Editar Cliente</h2>
                       <p className="text-xs sm:text-sm text-slate-500">Editando dados de <span className="font-semibold text-slate-700">{editDraft.name}</span></p>
                    </div>
                    <button onClick={cancelEdit} className="h-11 w-11 sm:h-10 sm:w-10 flex items-center justify-center bg-slate-100 rounded-full hover:bg-slate-200 text-slate-500 transition-colors flex-shrink-0">
                       <svg width="24" height="24" className="w-5 h-5 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                 </div>

                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 flex-1 w-full">
                    <div className="w-full">
                      <InputGroup label="Nome Completo">
                        <input
                          value={editDraft.name}
                          onChange={(e) => setEditDraft((d: any) => ({ ...d, name: e.target.value }))}
                          className={inputClassName}
                        />
                      </InputGroup>
                    </div>
                    <div className="w-full">
                      <InputGroup label="Telefone (Chave Única)">
                        <input
                          value={fmtPhone(editDraft.phone)}
                          readOnly
                          className={`${inputClassName} bg-slate-100 text-slate-500 cursor-not-allowed border-transparent`}
                        />
                      </InputGroup>
                    </div>
                    
                    <div className="md:col-span-2 w-full">
                      <InputGroup label="Última Origem">
                        <select
                          value={editDraft.originLast}
                          onChange={(e) => setEditDraft((d: any) => ({ ...d, originLast: e.target.value }))}
                          className={selectClassName}
                        >
                          <option value="totem_checkin">Totem (Check-in)</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="site_booking">Site</option>
                          <option value="atendimento">Atendimento</option>
                          <option value="importacao">Importação</option>
                          <option value="ai_booking">IA</option>
                          <option value="totem_booking">Totem (Agendamento)</option>
                          <option value="totem_review">Totem (Avaliação)</option>
                        </select>
                      </InputGroup>
                    </div>

                    <div className="md:col-span-2 h-px bg-slate-100 my-1 sm:my-2 w-full" />

                    <div className="w-full">
                      <InputGroup label="Email">
                         <input value={editDraft.email} onChange={(e) => setEditDraft((d: any) => ({ ...d, email: e.target.value }))} className={inputClassName} inputMode="email" />
                      </InputGroup>
                    </div>
                    <div className="w-full">
                      <InputGroup label="Data de Nascimento">
                         <input type="date" value={editDraft.birthDate} onChange={(e) => setEditDraft((d: any) => ({ ...d, birthDate: e.target.value }))} className={inputClassName} />
                      </InputGroup>
                    </div>
                    <div className="w-full">
                      <InputGroup label="Gênero">
                        <select value={editDraft.gender} onChange={(e) => setEditDraft((d: any) => ({ ...d, gender: e.target.value }))} className={selectClassName}>
                          <option value="">—</option>
                          <option value="male">Masculino</option>
                          <option value="female">Feminino</option>
                          <option value="other">Outro</option>
                          <option value="unspecified">Prefere não informar</option>
                        </select>
                      </InputGroup>
                    </div>
                    <div className="w-full">
                      <InputGroup label="CPF">
                         <input value={editDraft.cpf} onChange={(e) => setEditDraft((d: any) => ({ ...d, cpf: e.target.value }))} className={inputClassName} inputMode="numeric" />
                      </InputGroup>
                    </div>
                    <div className="md:col-span-2 w-full">
                       <InputGroup label="Endereço">
                          <input value={editDraft.address} onChange={(e) => setEditDraft((d: any) => ({ ...d, address: e.target.value }))} className={inputClassName} />
                       </InputGroup>
                    </div>
                     
                    <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                       <div className="w-full">
                         <InputGroup label="Obs">
                            <textarea value={editDraft.notes} onChange={(e) => setEditDraft((d: any) => ({ ...d, notes: e.target.value }))} className={textAreaClassName} />
                         </InputGroup>
                       </div>
                       <div className="w-full">
                         <InputGroup label="Preferências">
                            <textarea value={editDraft.preferences} onChange={(e) => setEditDraft((d: any) => ({ ...d, preferences: e.target.value }))} className={textAreaClassName} />
                         </InputGroup>
                       </div>
                       <div className="w-full">
                         <InputGroup label="Alergias">
                            <textarea value={editDraft.allergies} onChange={(e) => setEditDraft((d: any) => ({ ...d, allergies: e.target.value }))} className={textAreaClassName} />
                         </InputGroup>
                       </div>
                    </div>

                    <div className="md:col-span-2 rounded-2xl bg-amber-50/50 p-4 border border-amber-100 flex flex-col sm:flex-row gap-3 sm:gap-6 sm:items-center w-full">
                       <span className="text-sm font-bold text-amber-900">LGPD:</span>
                       <label className="flex items-center gap-3 sm:gap-2 cursor-pointer min-h-[44px] sm:min-h-0">
                          <input type="checkbox" className="h-6 w-6 sm:h-4 sm:w-4 rounded text-amber-600 focus:ring-amber-500" checked={!!editDraft.lgpdConsent} onChange={(e) => setEditDraft((d: any) => ({ ...d, lgpdConsent: e.target.checked }))} />
                          <span className="text-sm text-amber-900 select-none">Consentimento</span>
                       </label>
                       <label className="flex items-center gap-3 sm:gap-2 cursor-pointer min-h-[44px] sm:min-h-0">
                          <input type="checkbox" className="h-6 w-6 sm:h-4 sm:w-4 rounded text-amber-600 focus:ring-amber-500" checked={!!editDraft.marketingOptOut} onChange={(e) => setEditDraft((d: any) => ({ ...d, marketingOptOut: e.target.checked }))} />
                          <span className="text-sm text-amber-900 select-none">Opt-out Marketing</span>
                       </label>
                    </div>
                 </div>

                 <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row justify-end gap-3 flex-shrink-0 w-full pt-4 sm:pt-0 border-t border-slate-100 sm:border-0">
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="min-h-[44px] w-full sm:w-auto rounded-xl px-6 text-sm font-medium text-slate-600 hover:bg-slate-50 border border-slate-200"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveEdit()}
                      className="min-h-[44px] w-full sm:w-auto rounded-xl bg-slate-900 px-8 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-70"
                    >
                      {saving ? 'Salvando...' : 'Salvar Alterações'}
                    </button>
                 </div>
              </div>
           </div>
        )}

      </div>
    </div>
  );
}