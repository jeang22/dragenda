import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  type AgendaProfessional,
  getAgendaProfessionals,
  saveAgendaProfessionals,
  uploadAgendaProfessionalPhoto,
} from '@/agenda/services/agendaProfessionals.service';
import { getAgendaServices } from '@/agenda/services/agendaServices.service';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { ContractType } from './ProfessionalsPage.types';

const MAX_WORKS = 12;
import { Icons, WEEKDAYS, moneyToNumber, newId, parseCsv, percentToNumber } from './ProfessionalsPage.shared';

export function ProfessionalsPage() {
  const { currentUser } = useAuth();
  const companyId = String((currentUser as any)?.company || (currentUser as any)?.companyId || '').trim();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [list, setList] = useState<AgendaProfessional[]>([]);

  const [isCreating, setIsCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftSpecialty, setDraftSpecialty] = useState('');
  const [draftServicesCsv, setDraftServicesCsv] = useState('');
  const [services, setServices] = useState<Array<{ id: string; name: string }>>([]);
  const [draftServiceMap, setDraftServiceMap] = useState<Record<string, boolean>>({});
  const [draftPhotoUrl, setDraftPhotoUrl] = useState('');
  const [draftContractType, setDraftContractType] = useState<ContractType>('commission_percent');
  const [draftCommissionPercent, setDraftCommissionPercent] = useState('');
  const [draftCommissionFixedValue, setDraftCommissionFixedValue] = useState('');
  const [draftFixedSalaryMonthly, setDraftFixedSalaryMonthly] = useState('');

  const [draftWorkingDays, setDraftWorkingDays] = useState<Record<number, { enabled: boolean; start: string; end: string }>>(() => {
    const obj: Record<number, { enabled: boolean; start: string; end: string }> = {};
    for (const d of WEEKDAYS) obj[d.id] = { enabled: d.id >= 1 && d.id <= 5, start: '09:00', end: '18:00' };
    return obj;
  });

  const [draftTimeOff, setDraftTimeOff] = useState<Array<{ startDate: string; endDate: string; reason: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<any>(null);

  const createValidationError = useMemo(() => {
    if (!draftName.trim()) return 'Nome é obrigatório.';
    if (!draftSpecialty.trim()) return 'Especialidade é obrigatória.';
    if (!draftPhotoUrl.trim()) return 'Foto é obrigatória.';

    const selectedServices = services.length
      ? Object.entries(draftServiceMap)
          .filter(([_, v]) => !!v)
          .map(([k]) => k)
      : parseCsv(draftServicesCsv);
    if (selectedServices.length === 0) return 'Selecione ao menos 1 serviço.';

    const wh = Object.entries(draftWorkingDays)
      .filter(([_, v]) => v.enabled)
      .map(([k, v]) => ({ weekday: Number(k), start: v.start, end: v.end }))
      .filter((w) => Number.isFinite(w.weekday) && w.start && w.end);
    if (wh.length === 0) return 'Informe ao menos 1 dia/horário de trabalho.';

    if (draftContractType === 'commission_percent' || draftContractType === 'commission_plus_fixed') {
      const pct = percentToNumber(draftCommissionPercent);
      const fixed = moneyToNumber(draftCommissionFixedValue);
      if ((pct == null || pct <= 0) && (fixed == null || fixed <= 0)) return 'Informe comissão (% ou R$).';
      if (pct != null && (pct < 0 || pct > 100)) return 'Comissão (%) deve ficar entre 0 e 100.';
    }

    if (draftContractType === 'fixed_salary' || draftContractType === 'commission_plus_fixed') {
      const salary = moneyToNumber(draftFixedSalaryMonthly);
      if (salary == null || salary <= 0) return 'Informe o salário fixo mensal (R$).';
    }

    return null;
  }, [
    draftName,
    draftSpecialty,
    draftPhotoUrl,
    draftServicesCsv,
    draftServiceMap,
    services,
    draftWorkingDays,
    draftContractType,
    draftCommissionPercent,
    draftCommissionFixedValue,
    draftFixedSalaryMonthly,
  ]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const [items, svc] = await Promise.all([getAgendaProfessionals(), getAgendaServices()]);
        if (!alive) return;
        setList(items);
        setServices(
          Array.isArray(svc)
            ? svc.filter((s: any) => s?.active !== false).map((s: any) => ({ id: String(s.id), name: String(s.name) }))
            : []
        );
      } catch (e: any) {
        appLogger.error(e);
            toast.error(String(e?.message || `Falha ao carregar ${T.professionalsLower}`));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const onUploadPhoto = async (file: File) => {
    if (!companyId) {
      toast.error('CompanyId não encontrado.');
      return;
    }
    setUploading(true);
    try {
      const resp = await uploadAgendaProfessionalPhoto(companyId, file);
      if (!resp?.success || !resp?.url) throw new Error(resp?.message || 'Upload falhou');
      setDraftPhotoUrl(resp.url);
      toast.success('Foto enviada com sucesso.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao enviar foto'));
      setDraftPhotoUrl('');
    } finally {
      setUploading(false);
    }
  };

  const persist = async (next: AgendaProfessional[]) => {
    setSaving(true);
    try {
      await saveAgendaProfessionals(next);
      setList(next);
      toast.success('Alterações salvas com sucesso.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar alterações'));
    } finally {
      setSaving(false);
    }
  };

  const onCreate = async () => {
    if (createValidationError) {
      toast.error(createValidationError);
      return;
    }

    const servicesSelected = services.length
      ? Object.entries(draftServiceMap)
          .filter(([_, v]) => !!v)
          .map(([k]) => k)
      : parseCsv(draftServicesCsv);
    const workingHours = Object.entries(draftWorkingDays)
      .filter(([_, v]) => v.enabled)
      .map(([k, v]) => ({ weekday: Number(k), start: v.start, end: v.end }))
      .filter((w) => Number.isFinite(w.weekday) && w.start && w.end);

    const commissionPercent = percentToNumber(draftCommissionPercent);
    const commissionFixedValue = moneyToNumber(draftCommissionFixedValue);
    const fixedSalaryMonthly = moneyToNumber(draftFixedSalaryMonthly);

    const timeOff = draftTimeOff
      .map((t) => ({ startDate: String(t.startDate || '').trim(), endDate: String(t.endDate || '').trim(), reason: t.reason?.trim() || null }))
      .filter((t) => !!t.startDate && !!t.endDate);

    const next: AgendaProfessional[] = [
      {
        id: newId(),
        name: draftName.trim(),
        specialty: draftSpecialty.trim(),
        photoUrl: draftPhotoUrl.trim(),
        active: true,
        services: servicesSelected,
        workingHours,
        timeOff: timeOff.length ? timeOff : undefined,
        contractType: draftContractType,
        commissionPercent,
        commissionFixedValue,
        fixedSalaryMonthly,
      },
      ...list,
    ];

    await persist(next);
    setIsCreating(false);
    setDraftName('');
    setDraftSpecialty('');
    setDraftServicesCsv('');
    setDraftServiceMap({});
    setDraftPhotoUrl('');
    setDraftContractType('commission_percent');
    setDraftCommissionPercent('');
    setDraftCommissionFixedValue('');
    setDraftFixedSalaryMonthly('');
    setDraftTimeOff([]);
  };

  const startEdit = (p: AgendaProfessional) => {
    setEditingId(p.id);
    setEditDraft({
      id: p.id,
      name: p.name,
      specialty: p.specialty,
      photoUrl: p.photoUrl,
      works: Array.isArray(p.works) ? p.works : [],
      servicesCsv: (p.services || []).join(', '),
      contractType: p.contractType || 'commission_percent',
      commissionPercent: p.commissionPercent != null ? String(p.commissionPercent) : '',
      commissionFixedValue: p.commissionFixedValue != null ? String(p.commissionFixedValue) : '',
      fixedSalaryMonthly: p.fixedSalaryMonthly != null ? String(p.fixedSalaryMonthly) : '',
      workingDays: (() => {
        const base: Record<number, { enabled: boolean; start: string; end: string }> = {};
        for (const d of WEEKDAYS) base[d.id] = { enabled: false, start: '09:00', end: '18:00' };
        for (const w of p.workingHours || []) {
          base[w.weekday] = { enabled: true, start: w.start, end: w.end };
        }
        return base;
      })(),
      timeOff: Array.isArray(p.timeOff) ? p.timeOff.map((t) => ({ startDate: t.startDate, endDate: t.endDate, reason: String(t.reason || '') })) : [],
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const onUploadEditWorks = async (files: File[]) => {
    if (!editingId || !companyId) return;
    const room = MAX_WORKS - (Array.isArray(editDraft?.works) ? editDraft.works.length : 0);
    if (room <= 0) return void toast.error(`Máximo de ${MAX_WORKS} trabalhos.`);
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of files.slice(0, room)) {
        const resp = await uploadAgendaProfessionalPhoto(companyId, file);
        if (!resp?.success || !resp?.url) throw new Error(resp?.message || 'Upload falhou');
        urls.push(resp.url);
      }
      setEditDraft((d: any) => ({ ...d, works: [...(Array.isArray(d.works) ? d.works : []), ...urls].slice(0, MAX_WORKS) }));
      toast.success('Trabalhos adicionados. Salve para publicar.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao enviar foto'));
    } finally {
      setUploading(false);
    }
  };

  const onUploadEditPhoto = async (file: File) => {
    if (!editingId) return;
    if (!companyId) {
      toast.error('CompanyId não encontrado.');
      return;
    }
    setUploading(true);
    try {
      const resp = await uploadAgendaProfessionalPhoto(companyId, file);
      if (!resp?.success || !resp?.url) throw new Error(resp?.message || 'Upload falhou');
      setEditDraft((d: any) => ({ ...d, photoUrl: resp.url }));
      toast.success('Foto atualizada com sucesso.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao enviar foto'));
    } finally {
      setUploading(false);
    }
  };

  const editValidationError = useMemo(() => {
    if (!editingId || !editDraft) return null;
    if (!String(editDraft.name || '').trim()) return 'Nome é obrigatório.';
    if (!String(editDraft.specialty || '').trim()) return 'Especialidade é obrigatória.';
    if (!String(editDraft.photoUrl || '').trim()) return 'Foto é obrigatória.';
    const services = parseCsv(String(editDraft.servicesCsv || ''));
    if (services.length === 0) return 'Informe ao menos 1 serviço (IDs/códigos).';

    const wh = Object.entries(editDraft.workingDays || {})
      .filter(([_, v]: any) => v?.enabled)
      .map(([k, v]: any) => ({ weekday: Number(k), start: String(v?.start || ''), end: String(v?.end || '') }))
      .filter((w: any) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end);
    if (wh.length === 0) return 'Informe ao menos 1 dia/horário de trabalho.';

    const ct: ContractType = editDraft.contractType;
    if (ct === 'commission_percent' || ct === 'commission_plus_fixed') {
      const pct = percentToNumber(String(editDraft.commissionPercent || ''));
      const fixed = moneyToNumber(String(editDraft.commissionFixedValue || ''));
      if ((pct == null || pct <= 0) && (fixed == null || fixed <= 0)) return 'Informe comissão (% ou R$).';
      if (pct != null && (pct < 0 || pct > 100)) return 'Comissão (%) deve ficar entre 0 e 100.';
    }
    if (ct === 'fixed_salary' || ct === 'commission_plus_fixed') {
      const salary = moneyToNumber(String(editDraft.fixedSalaryMonthly || ''));
      if (salary == null || salary <= 0) return 'Informe o salário fixo mensal (R$).';
    }
    return null;
  }, [editingId, editDraft]);

  const onSaveEdit = async () => {
    if (!editingId || !editDraft) return;
    if (editValidationError) {
      toast.error(editValidationError);
      return;
    }

    const services = parseCsv(String(editDraft.servicesCsv || ''));
    const workingHours = Object.entries(editDraft.workingDays || {})
      .filter(([_, v]: any) => v?.enabled)
      .map(([k, v]: any) => ({ weekday: Number(k), start: String(v?.start || '').trim(), end: String(v?.end || '').trim() }))
      .filter((w: any) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end);

    const ct: ContractType = editDraft.contractType;
    const commissionPercent = percentToNumber(String(editDraft.commissionPercent || ''));
    const commissionFixedValue = moneyToNumber(String(editDraft.commissionFixedValue || ''));
    const fixedSalaryMonthly = moneyToNumber(String(editDraft.fixedSalaryMonthly || ''));
    const timeOff = Array.isArray(editDraft.timeOff)
      ? editDraft.timeOff
          .map((t: any) => ({
            startDate: String(t?.startDate || '').trim(),
            endDate: String(t?.endDate || '').trim(),
            reason: t?.reason != null ? String(t.reason).trim() : null,
          }))
          .filter((t: any) => !!t.startDate && !!t.endDate)
      : [];

    const next = list.map((p) => {
      if (p.id !== editingId) return p;
      return {
        ...p,
        name: String(editDraft.name || '').trim(),
        specialty: String(editDraft.specialty || '').trim(),
        photoUrl: String(editDraft.photoUrl || '').trim(),
        works: Array.isArray(editDraft.works) ? editDraft.works : [],
        services,
        workingHours,
        timeOff: timeOff.length ? timeOff : undefined,
        contractType: ct,
        commissionPercent,
        commissionFixedValue,
        fixedSalaryMonthly,
      } satisfies AgendaProfessional;
    });

    await persist(next);
    cancelEdit();
  };

  const onToggleActive = async (id: string) => {
    const next = list.map((p) => (p.id === id ? { ...p, active: p.active === false ? true : false } : p));
    await persist(next);
  };

  // --- Styles ---
  const inputClass = "min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all outline-none";
  const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500";
  const sectionTitleClass = "text-sm sm:text-base font-bold text-slate-900 mb-4 pb-2 border-b border-slate-100";
  const btnPrimary = "min-h-[44px] inline-flex items-center justify-center rounded-xl bg-slate-900 px-6 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 hover:shadow-md transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed";
  const btnSecondary = "min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all active:scale-[0.98]";

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 md:p-8 font-sans text-slate-900">
      <div className="mx-auto w-full max-w-7xl space-y-6 sm:space-y-8">
        
        {/* --- Header --- */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6 w-full">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Equipe</h1>
            <p className="text-sm sm:text-base text-slate-500 max-w-2xl">
                     Gerencie seus {T.professionalsLower}, configure escalas de trabalho e regras de comissionamento.
            </p>
          </div>
          <button
            onClick={() => setIsCreating((v) => !v)}
            className={`${btnPrimary} w-full sm:w-auto gap-2`}
          >
             {isCreating ? <Icons.X /> : <Icons.Plus />}
                  {isCreating ? 'Cancelar Cadastro' : `Novo ${T.professional}`}
          </button>
        </div>

        {/* --- Create Drawer --- */}
        <div className={`overflow-hidden transition-all duration-300 ease-in-out w-full ${isCreating ? 'max-h-[5000px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 md:p-8 shadow-xl shadow-slate-200/50 w-full">
             
             <div className="flex items-center gap-3 mb-4 sm:mb-6 border-b border-slate-100 pb-4">
               <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0">
                  <Icons.User />
               </div>
               <h2 className="text-base sm:text-lg font-bold text-slate-900">Dados do {T.professional}</h2>
             </div>

             <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 w-full">
                
                {/* Esquerda: Foto + Info Básica */}
                <div className="lg:col-span-4 space-y-4 sm:space-y-6 w-full">
                   <div className="flex flex-col items-center justify-center p-4 sm:p-6 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors w-full">
                      <div className="relative h-28 w-28 sm:h-32 sm:w-32 mb-4">
                         {draftPhotoUrl ? (
                           <img src={draftPhotoUrl} alt="Preview" className="h-full w-full rounded-full object-cover shadow-md border-4 border-white" />
                         ) : (
                           <div className="h-full w-full rounded-full bg-slate-200 flex items-center justify-center text-slate-400">
                              <Icons.User />
                           </div>
                         )}
                         <div className="absolute bottom-0 right-0 p-2 sm:p-2.5 bg-indigo-600 rounded-full text-white shadow-lg cursor-pointer hover:bg-indigo-700 transition-colors">
                            <Icons.Upload />
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploading}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void onUploadPhoto(f);
                              }}
                              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                            />
                         </div>
                      </div>
                      <p className="text-xs sm:text-sm font-medium text-slate-600 text-center">
                         {uploading ? 'Enviando foto...' : 'Foto de Perfil (Obrigatória)'}
                      </p>
                      <p className="text-[10px] sm:text-xs text-slate-400 mt-1 text-center">Recomendado: 400x400px</p>
                   </div>

                   <div className="space-y-4 w-full">
                      <div>
                         <label className={labelClass}>Nome Completo</label>
                         <input value={draftName} onChange={(e) => setDraftName(e.target.value)} className={inputClass} placeholder="Ex: João Silva" />
                      </div>
                      <div>
                         <label className={labelClass}>Especialidade</label>
                         <input value={draftSpecialty} onChange={(e) => setDraftSpecialty(e.target.value)} className={inputClass} placeholder="Ex: Cabeleireiro" />
                      </div>
                   </div>
                </div>

                {/* Direita: Detalhes, Serviços, Horários */}
                <div className="lg:col-span-8 space-y-6 sm:space-y-8 w-full">
                   
                   {/* Serviços */}
                   <div className="w-full">
                      <h3 className={sectionTitleClass}>Serviços Habilitados</h3>
                      {services.length ? (
                         <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 max-h-[300px] sm:max-h-[240px] overflow-y-auto custom-scrollbar p-1 w-full">
                            {services.map((s) => (
                               <label key={s.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer transition-all min-h-[52px]">
                                  <div className="relative flex items-center flex-shrink-0">
                                     <input
                                       type="checkbox"
                                       checked={!!draftServiceMap[s.id]}
                                       onChange={(e) => setDraftServiceMap((prev) => ({ ...prev, [s.id]: e.target.checked }))}
                                       className="peer h-5 w-5 sm:h-5 sm:w-5 cursor-pointer appearance-none rounded-md border border-slate-300 checked:bg-indigo-600 checked:border-indigo-600 transition-all"
                                     />
                                     <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none opacity-0 peer-checked:opacity-100 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                  </div>
                                  <span className="text-sm font-medium text-slate-700 leading-tight">{s.name}</span>
                               </label>
                            ))}
                         </div>
                      ) : (
                         <input value={draftServicesCsv} onChange={(e) => setDraftServicesCsv(e.target.value)} className={inputClass} placeholder="IDs dos serviços separados por vírgula" />
                      )}
                   </div>

                   {/* Horários */}
                   <div className="w-full">
                      <h3 className={sectionTitleClass}>Horários de Atendimento</h3>
                      <div className="space-y-2 w-full">
                        {WEEKDAYS.map((d) => (
                           <div key={d.id} className={`flex flex-col sm:flex-row sm:items-center sm:justify-between p-3 gap-3 sm:gap-4 rounded-xl border transition-colors ${draftWorkingDays[d.id]?.enabled ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-100'}`}>
                              <label className="flex items-center gap-3 cursor-pointer select-none">
                                 <div className="relative flex items-center flex-shrink-0">
                                    <input
                                      type="checkbox"
                                      checked={!!draftWorkingDays[d.id]?.enabled}
                                      onChange={(e) => setDraftWorkingDays((prev) => ({ ...prev, [d.id]: { ...prev[d.id], enabled: e.target.checked } }))}
                                      className="peer h-6 w-6 sm:h-5 sm:w-5 appearance-none rounded-full border border-slate-300 checked:bg-green-500 checked:border-green-500 transition-all"
                                    />
                                    <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none opacity-0 peer-checked:opacity-100 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                 </div>
                                 <span className={`text-sm font-medium ${draftWorkingDays[d.id]?.enabled ? 'text-slate-900' : 'text-slate-400'}`}>{d.label}</span>
                              </label>

                              <div className={`flex items-center gap-2 transition-opacity w-full sm:w-auto ${draftWorkingDays[d.id]?.enabled ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                                 <div className="relative flex-1 sm:flex-none">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icons.Clock /></div>
                                    <input type="time" value={draftWorkingDays[d.id]?.start || '09:00'} onChange={(e) => setDraftWorkingDays((prev) => ({ ...prev, [d.id]: { ...prev[d.id], start: e.target.value } }))} className="min-h-[44px] sm:min-h-[36px] w-full sm:w-28 rounded-lg border border-slate-200 pl-9 pr-2 text-sm sm:text-xs font-medium text-slate-700 focus:border-indigo-500 outline-none" />
                                 </div>
                                 <span className="text-slate-400 text-sm">às</span>
                                 <div className="relative flex-1 sm:flex-none">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icons.Clock /></div>
                                    <input type="time" value={draftWorkingDays[d.id]?.end || '18:00'} onChange={(e) => setDraftWorkingDays((prev) => ({ ...prev, [d.id]: { ...prev[d.id], end: e.target.value } }))} className="min-h-[44px] sm:min-h-[36px] w-full sm:w-28 rounded-lg border border-slate-200 pl-9 pr-2 text-sm sm:text-xs font-medium text-slate-700 focus:border-indigo-500 outline-none" />
                                 </div>
                              </div>
                           </div>
                        ))}
                      </div>
                   </div>

                   {/* Contrato e Financeiro */}
                   <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 border border-slate-100 w-full">
                      <h3 className={sectionTitleClass}>Financeiro & Contrato</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 w-full">
                         <div className="w-full">
                            <label className={labelClass}>Tipo de Vínculo</label>
                            <div className="relative">
                              <select value={draftContractType} onChange={(e) => setDraftContractType(e.target.value as ContractType)} className={`${inputClass} appearance-none pr-10`}>
                                <option value="commission_percent">Comissão (%)</option>
                                <option value="fixed_salary">Salário Fixo</option>
                                <option value="commission_plus_fixed">Comissão + Fixo</option>
                              </select>
                              <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
                              </div>
                            </div>
                         </div>

                         {(draftContractType === 'commission_percent' || draftContractType === 'commission_plus_fixed') && (
                            <>
                               <div className="w-full">
                                  <label className={labelClass}>Comissão (%)</label>
                                  <input value={draftCommissionPercent} onChange={(e) => setDraftCommissionPercent(e.target.value)} className={inputClass} placeholder="0%" inputMode="numeric" />
                               </div>
                               <div className="w-full">
                                  <label className={labelClass}>Valor Fixo / Serviço (R$)</label>
                                  <input value={draftCommissionFixedValue} onChange={(e) => setDraftCommissionFixedValue(e.target.value)} className={inputClass} placeholder="0,00" inputMode="decimal" />
                               </div>
                            </>
                         )}

                         {(draftContractType === 'fixed_salary' || draftContractType === 'commission_plus_fixed') && (
                            <div className="w-full">
                               <label className={labelClass}>Salário Mensal (R$)</label>
                               <input value={draftFixedSalaryMonthly} onChange={(e) => setDraftFixedSalaryMonthly(e.target.value)} className={inputClass} placeholder="0,00" inputMode="decimal" />
                            </div>
                         )}
                      </div>
                      <p className="mt-4 text-xs text-slate-500">
                         ℹ️ A comissão é calculada automaticamente no fechamento do caixa.
                      </p>
                   </div>

                   {/* Folgas */}
                   <div className="w-full">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                         <h3 className="text-sm sm:text-base font-bold text-slate-900">Folgas Programadas</h3>
                         <button type="button" onClick={() => setDraftTimeOff((prev) => [...prev, { startDate: '', endDate: '', reason: '' }])} className="min-h-[44px] sm:min-h-[36px] w-full sm:w-auto text-sm sm:text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 flex items-center justify-center px-4 rounded-xl transition-colors">
                            + Adicionar Período
                         </button>
                      </div>
                      
                      {draftTimeOff.length > 0 ? (
                         <div className="space-y-3 w-full">
                            {draftTimeOff.map((t, idx) => (
                               <div key={idx} className="flex flex-col sm:flex-row gap-3 items-end bg-white p-4 sm:p-3 rounded-2xl sm:rounded-xl border border-slate-200 w-full">
                                  <div className="flex-1 w-full">
                                     <label className="text-[10px] uppercase text-slate-500 font-bold mb-1.5 block">Início</label>
                                     <input type="date" value={t.startDate} onChange={(e) => setDraftTimeOff((prev) => prev.map((x, i) => (i === idx ? { ...x, startDate: e.target.value } : x))) } className="min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-slate-200 px-3 text-sm sm:text-xs outline-none focus:border-indigo-500" />
                                  </div>
                                  <div className="flex-1 w-full">
                                     <label className="text-[10px] uppercase text-slate-500 font-bold mb-1.5 block">Fim</label>
                                     <input type="date" value={t.endDate} onChange={(e) => setDraftTimeOff((prev) => prev.map((x, i) => (i === idx ? { ...x, endDate: e.target.value } : x))) } className="min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-slate-200 px-3 text-sm sm:text-xs outline-none focus:border-indigo-500" />
                                  </div>
                                  <div className="flex-[2] w-full">
                                     <label className="text-[10px] uppercase text-slate-500 font-bold mb-1.5 block">Motivo</label>
                                     <input value={t.reason} onChange={(e) => setDraftTimeOff((prev) => prev.map((x, i) => (i === idx ? { ...x, reason: e.target.value } : x))) } className="min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-slate-200 px-3 text-sm sm:text-xs outline-none focus:border-indigo-500" placeholder="Ex: Férias" />
                                  </div>
                                  <button type="button" onClick={() => setDraftTimeOff((prev) => prev.filter((_, i) => i !== idx))} className="min-h-[44px] sm:min-h-[36px] w-full sm:w-10 flex items-center justify-center text-red-500 bg-red-50 hover:bg-red-100 rounded-xl sm:rounded-lg transition-colors flex-shrink-0 mt-2 sm:mt-0">
                                     <span className="sm:hidden font-semibold text-sm mr-2">Remover</span>
                                     <Icons.Trash />
                                  </button>
                               </div>
                            ))}
                         </div>
                      ) : (
                         <div className="p-6 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-sm text-slate-500 w-full">
                            Nenhum período de folga ou férias cadastrado.
                         </div>
                      )}
                   </div>
                   
                   {/* Footer Actions */}
                   <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-6 border-t border-slate-100 gap-4">
                      {createValidationError ? (
                         <div className="text-sm sm:text-xs font-semibold text-red-500 text-center sm:text-left">{createValidationError}</div>
                      ) : (
                         <div className="hidden sm:block"></div>
                      )}
                      <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                         <button onClick={() => setIsCreating(false)} className={`${btnSecondary} w-full sm:w-auto`} disabled={saving}>Cancelar</button>
                         <button onClick={() => void onCreate()} className={`${btnPrimary} w-full sm:w-auto`} disabled={!!createValidationError || saving || uploading}>
                            {saving ? 'Salvando...' : `Salvar ${T.professional}`}
                         </button>
                      </div>
                   </div>

                </div>
             </div>
          </div>
        </div>

        {/* --- List Section --- */}
        <div className="space-y-4 w-full">
          {loading ? (
             <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
                {[1,2,3].map(i => <div key={i} className="h-40 rounded-3xl bg-slate-200 animate-pulse" />)}
             </div>
          ) : list.length === 0 ? (
             <div className="flex flex-col items-center justify-center h-64 rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center">
                <div className="h-16 w-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 mb-4"><Icons.User /></div>
                <h3 className="text-lg font-medium text-slate-900">Nenhum {T.professionalLower} encontrado</h3>
                <p className="text-sm text-slate-500 mt-1">Cadastre sua equipe para começar a agendar.</p>
             </div>
          ) : (
             <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6 w-full">
               {list.map((p) => (
                 <div key={p.id} className="group relative rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm hover:shadow-md transition-all w-full">
                    <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                       <div className="flex items-center gap-4 w-full sm:w-auto">
                         <div className="h-16 w-16 sm:h-16 sm:w-16 flex-shrink-0 rounded-2xl bg-slate-100 overflow-hidden border border-slate-100">
                            {p.photoUrl ? <img src={p.photoUrl} alt={p.name} className="h-full w-full object-cover" /> : null}
                         </div>
                         <div className="flex-1 min-w-0 sm:hidden">
                            <div className="flex items-center justify-between gap-2">
                               <h3 className="text-base font-bold text-slate-900 truncate">{p.name}</h3>
                               <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide flex-shrink-0 ${p.active !== false ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                                  {p.active !== false ? 'Ativo' : 'Inativo'}
                               </div>
                            </div>
                            <p className="text-sm font-medium text-indigo-600 truncate">{p.specialty}</p>
                         </div>
                       </div>
                       
                       <div className="flex-1 min-w-0 hidden sm:block">
                          <div className="flex items-center justify-between">
                             <h3 className="text-base font-bold text-slate-900 truncate pr-2">{p.name}</h3>
                             <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide flex-shrink-0 ${p.active !== false ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                                {p.active !== false ? 'Ativo' : 'Inativo'}
                             </div>
                          </div>
                          <p className="text-sm font-medium text-indigo-600 mb-1">{p.specialty}</p>
                          <p className="text-xs text-slate-500 line-clamp-1">
                             Serviços: <span className="text-slate-700">{(p.services || []).join(', ') || 'Nenhum'}</span>
                          </p>
                       </div>
                    </div>

                    <div className="sm:hidden mt-2">
                       <p className="text-xs text-slate-500 line-clamp-2">
                          Serviços: <span className="text-slate-700">{(p.services || []).join(', ') || 'Nenhum'}</span>
                       </p>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                       <div className="flex gap-2 w-full sm:w-auto">
                          <button
                            onClick={() => (editingId === p.id ? cancelEdit() : startEdit(p))}
                            className="min-h-[44px] sm:min-h-[36px] flex-1 sm:flex-none px-4 rounded-xl bg-slate-900 text-white text-sm sm:text-xs font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                          >
                             {editingId === p.id ? <><Icons.X /> Fechar</> : <><Icons.Edit /> Editar Perfil</>}
                          </button>
                       </div>
                       <button onClick={() => void onToggleActive(p.id)} className="min-h-[44px] sm:min-h-[36px] text-sm sm:text-xs font-semibold text-slate-500 hover:text-slate-800 underline decoration-slate-300 underline-offset-4 flex items-center justify-center">
                          {p.active !== false ? 'Desativar acesso' : 'Reativar acesso'}
                       </button>
                    </div>

                    {/* --- Edit Mode --- */}
                    {editingId === p.id && editDraft && (
                       <div className="mt-4 p-4 sm:p-5 bg-slate-50 rounded-2xl border border-slate-200 animate-in fade-in slide-in-from-top-2 duration-200 w-full">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                             <div>
                                <label className={labelClass}>Nome</label>
                                <input value={editDraft.name} onChange={(e) => setEditDraft((d: any) => ({ ...d, name: e.target.value }))} className={inputClass} />
                             </div>
                             <div>
                                <label className={labelClass}>Especialidade</label>
                                <input value={editDraft.specialty} onChange={(e) => setEditDraft((d: any) => ({ ...d, specialty: e.target.value }))} className={inputClass} />
                             </div>
                             <div className="md:col-span-2">
                                <label className={labelClass}>Serviços (IDs)</label>
                                <input value={editDraft.servicesCsv} onChange={(e) => setEditDraft((d: any) => ({ ...d, servicesCsv: e.target.value }))} className={inputClass} />
                             </div>
                          </div>

                          <div className="mb-4 bg-white rounded-2xl border border-slate-200 p-4 w-full">
                             <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-3">Financeiro & Contrato</h4>
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                   <label className={labelClass}>Tipo de Vínculo</label>
                                   <div className="relative">
                                      <select
                                        value={editDraft.contractType || 'commission_percent'}
                                        onChange={(e) => setEditDraft((d: any) => ({ ...d, contractType: e.target.value }))}
                                        className={`${inputClass} appearance-none pr-10`}
                                      >
                                        <option value="commission_percent">Comissão (%)</option>
                                        <option value="fixed_salary">Salário Fixo</option>
                                        <option value="commission_plus_fixed">Comissão + Fixo</option>
                                      </select>
                                      <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500">
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
                                      </div>
                                   </div>
                                </div>

                                {(editDraft.contractType === 'commission_percent' || editDraft.contractType === 'commission_plus_fixed') && (
                                   <>
                                      <div>
                                         <label className={labelClass}>Comissão (%)</label>
                                         <input
                                           value={editDraft.commissionPercent ?? ''}
                                           onChange={(e) => setEditDraft((d: any) => ({ ...d, commissionPercent: e.target.value }))}
                                           className={inputClass}
                                           placeholder="0%"
                                           inputMode="numeric"
                                         />
                                      </div>
                                      <div>
                                         <label className={labelClass}>Valor Fixo / Serviço (R$)</label>
                                         <input
                                           value={editDraft.commissionFixedValue ?? ''}
                                           onChange={(e) => setEditDraft((d: any) => ({ ...d, commissionFixedValue: e.target.value }))}
                                           className={inputClass}
                                           placeholder="0,00"
                                           inputMode="decimal"
                                         />
                                      </div>
                                   </>
                                )}

                                {(editDraft.contractType === 'fixed_salary' || editDraft.contractType === 'commission_plus_fixed') && (
                                   <div>
                                      <label className={labelClass}>Salário Mensal (R$)</label>
                                      <input
                                        value={editDraft.fixedSalaryMonthly ?? ''}
                                        onChange={(e) => setEditDraft((d: any) => ({ ...d, fixedSalaryMonthly: e.target.value }))}
                                        className={inputClass}
                                        placeholder="0,00"
                                        inputMode="decimal"
                                      />
                                   </div>
                                )}
                             </div>
                          </div>

                          <div className="mb-4">
                             <label className={labelClass}>Horários</label>
                             <div className="bg-white rounded-xl border border-slate-200 p-2 space-y-1 max-h-60 sm:max-h-40 overflow-y-auto custom-scrollbar">
                                {WEEKDAYS.map((d) => (
                                   <div key={d.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 sm:p-2 gap-3 sm:gap-2 rounded-lg hover:bg-slate-50 border sm:border-transparent border-slate-100 mb-2 sm:mb-0">
                                      <label className="flex items-center gap-3 sm:gap-2 text-sm sm:text-xs font-medium cursor-pointer">
                                         <input type="checkbox" checked={!!editDraft.workingDays?.[d.id]?.enabled} onChange={(e) => setEditDraft((prev: any) => ({ ...prev, workingDays: { ...prev.workingDays, [d.id]: { ...prev.workingDays?.[d.id], enabled: e.target.checked } } }))} className="h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600" />
                                         {d.label}
                                      </label>
                                      {editDraft.workingDays?.[d.id]?.enabled && (
                                         <div className="flex gap-2">
                                            <input type="time" value={editDraft.workingDays?.[d.id]?.start} onChange={(e) => setEditDraft((prev: any) => ({ ...prev, workingDays: { ...prev.workingDays, [d.id]: { ...prev.workingDays?.[d.id], start: e.target.value } } }))} className="min-h-[44px] sm:min-h-[28px] w-full sm:w-20 rounded-lg sm:rounded border border-slate-200 text-sm sm:text-xs px-2 sm:px-1 outline-none" />
                                            <input type="time" value={editDraft.workingDays?.[d.id]?.end} onChange={(e) => setEditDraft((prev: any) => ({ ...prev, workingDays: { ...prev.workingDays, [d.id]: { ...prev.workingDays?.[d.id], end: e.target.value } } }))} className="min-h-[44px] sm:min-h-[28px] w-full sm:w-20 rounded-lg sm:rounded border border-slate-200 text-sm sm:text-xs px-2 sm:px-1 outline-none" />
                                         </div>
                                      )}
                                   </div>
                                ))}
                             </div>
                          </div>

                          <div className="mb-4">
                             <label className={labelClass}>Alterar Foto</label>
                             <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-white p-3 rounded-xl border border-slate-200">
                                <div className="h-16 w-16 sm:h-10 sm:w-10 bg-slate-100 rounded-lg overflow-hidden flex-shrink-0 mx-auto sm:mx-0">
                                   {editDraft.photoUrl ? (
                                      <img src={editDraft.photoUrl} className="h-full w-full object-cover" />
                                   ) : (
                                      <div className="h-full w-full flex items-center justify-center text-slate-300"><Icons.User /></div>
                                   )}
                                </div>
                                <div className="relative w-full">
                                  <input 
                                    type="file" 
                                    accept="image/*"
                                    disabled={uploading}
                                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void onUploadEditPhoto(f); e.target.value=''; }}
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                  />
                                  <button type="button" className={`${btnSecondary} w-full sm:w-auto h-11 sm:h-9 text-sm sm:text-xs bg-slate-50 border-slate-200 hover:bg-slate-100`}>
                                    Escolher arquivo...
                                  </button>
                                </div>
                             </div>
                          </div>

                          <div className="mb-4">
                             <label className={labelClass}>Trabalhos (aparecem no site, até {MAX_WORKS})</label>
                             <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 bg-white p-3 rounded-xl border border-slate-200">
                                {(Array.isArray(editDraft.works) ? editDraft.works : []).map((url: string, idx: number) => (
                                   <div key={url} className="relative aspect-square rounded-lg overflow-hidden bg-slate-100">
                                      <img src={url} alt={`Trabalho ${idx + 1}`} className="h-full w-full object-cover" />
                                      <button type="button" aria-label={`Remover trabalho ${idx + 1}`} onClick={() => setEditDraft((d: any) => ({ ...d, works: d.works.filter((_: string, j: number) => j !== idx) }))} className="absolute top-1 right-1 h-6 w-6 rounded-full bg-white/90 text-slate-600 text-xs font-bold">×</button>
                                   </div>
                                ))}
                                {(Array.isArray(editDraft.works) ? editDraft.works.length : 0) < MAX_WORKS ? (
                                   <label className={`aspect-square rounded-lg border-2 border-dashed border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-400 hover:border-slate-400 ${uploading ? 'opacity-50' : 'cursor-pointer'}`}>
                                      {uploading ? 'Enviando…' : '+ Foto'}
                                      <input type="file" accept="image/*" multiple disabled={uploading} className="sr-only" onChange={(e) => { const fs = Array.from(e.target.files || []); if (fs.length) void onUploadEditWorks(fs); e.target.value = ''; }} />
                                   </label>
                                ) : null}
                             </div>
                          </div>

                          <div className="mb-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 sm:mb-2">
                                  <label className={`${labelClass} mb-0`}>Folgas Programadas</label>
                                  <button
                                      type="button"
                                      onClick={() => setEditDraft((d: any) => ({ ...d, timeOff: [...(Array.isArray(d?.timeOff) ? d.timeOff : []), { startDate: '', endDate: '', reason: '' }] }))}
                                      className="min-h-[44px] sm:min-h-[32px] text-sm sm:text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 flex items-center justify-center px-3 rounded-xl sm:rounded-lg transition-colors"
                                  >
                                      + Adicionar Período
                                  </button>
                              </div>

                              {Array.isArray(editDraft.timeOff) && editDraft.timeOff.length > 0 ? (
                                  <div className="space-y-3 sm:space-y-2">
                                      {editDraft.timeOff.map((t: any, idx: number) => (
                                            <div key={idx} className="flex flex-col sm:flex-row gap-3 sm:gap-2 items-end bg-white p-4 sm:p-3 rounded-xl border border-slate-200 w-full">
                                                <div className="w-full sm:w-1/4">
                                                    <div className="text-[10px] uppercase text-slate-400 font-bold mb-1.5 sm:mb-1">Início</div>
                                                    <input
                                                        type="date"
                                                        value={String(t?.startDate || '')}
                                                        onChange={(e) =>
                                                            setEditDraft((d: any) => ({
                                                              ...d,
                                                              timeOff: (Array.isArray(d?.timeOff) ? d.timeOff : []).map((x: any, i: number) =>
                                                                  i === idx ? { ...x, startDate: e.target.value } : x
                                                              ),
                                                            }))
                                                        }
                                                        className="min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-slate-200 px-3 sm:px-2 text-sm sm:text-xs outline-none focus:border-indigo-500"
                                                    />
                                                </div>
                                                <div className="w-full sm:w-1/4">
                                                    <div className="text-[10px] uppercase text-slate-400 font-bold mb-1.5 sm:mb-1">Fim</div>
                                                    <input
                                                        type="date"
                                                        value={String(t?.endDate || '')}
                                                        onChange={(e) =>
                                                            setEditDraft((d: any) => ({
                                                              ...d,
                                                              timeOff: (Array.isArray(d?.timeOff) ? d.timeOff : []).map((x: any, i: number) =>
                                                                  i === idx ? { ...x, endDate: e.target.value } : x
                                                              ),
                                                            }))
                                                        }
                                                        className="min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-slate-200 px-3 sm:px-2 text-sm sm:text-xs outline-none focus:border-indigo-500"
                                                    />
                                                </div>
                                                <div className="w-full sm:flex-1">
                                                    <div className="text-[10px] uppercase text-slate-400 font-bold mb-1.5 sm:mb-1">Motivo</div>
                                                    <input
                                                        value={String(t?.reason || '')}
                                                        onChange={(e) =>
                                                            setEditDraft((d: any) => ({
                                                              ...d,
                                                              timeOff: (Array.isArray(d?.timeOff) ? d.timeOff : []).map((x: any, i: number) =>
                                                                  i === idx ? { ...x, reason: e.target.value } : x
                                                              ),
                                                            }))
                                                        }
                                                        className="min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-slate-200 px-3 text-sm sm:text-xs outline-none focus:border-indigo-500"
                                                        placeholder="Ex: Férias"
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setEditDraft((d: any) => ({
                                                            ...d,
                                                            timeOff: (Array.isArray(d?.timeOff) ? d.timeOff : []).filter((_: any, i: number) => i !== idx),
                                                        }))
                                                    }
                                                    className="min-h-[44px] sm:min-h-[36px] w-full sm:w-10 flex items-center justify-center text-red-500 bg-red-50 hover:bg-red-100 rounded-xl sm:rounded-lg transition-colors flex-shrink-0 mt-1 sm:mt-0"
                                                >
                                                    <span className="sm:hidden font-semibold text-sm mr-2">Remover</span>
                                                    <Icons.Trash />
                                                </button>
                                            </div>
                                      ))}
                                  </div>
                              ) : (
                                  <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 bg-white text-sm sm:text-xs text-slate-500">
                                      Nenhuma folga cadastrada.
                                  </div>
                              )}
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-4 border-t border-slate-200 gap-4 mt-6">
                             {editValidationError ? (
                                <span className="text-sm sm:text-xs font-semibold text-red-500 text-center sm:text-left">{editValidationError}</span>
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