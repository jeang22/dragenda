import React, { useEffect, useMemo, useState } from 'react';
import { 
  CheckSquare, 
  Loader2, 
  Save, 
  UserCheck, 
  CalendarPlus, 
  Star, 
  Info, 
  CheckCircle2, 
  AlertCircle 
} from 'lucide-react';
import { toast } from 'sonner';

import { totemConfigAPI } from '@/agenda/api/companyApi';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';

type AgendaModules = {
  checkin: boolean;
  booking: boolean;
  review: boolean;
};

function normalizeModules(raw: unknown): AgendaModules {
  const value = (raw ?? {}) as any;
  const hasAny =
    value &&
    typeof value === 'object' &&
    ['checkin', 'booking', 'review'].some((k) => typeof value?.[k] === 'boolean');

  if (!hasAny) {
    return { checkin: true, booking: true, review: true };
  }

  return {
    checkin: value.checkin === undefined ? true : Boolean(value.checkin),
    booking: value.booking === undefined ? true : Boolean(value.booking),
    review: value.review === undefined ? true : Boolean(value.review),
  };
}

function StickySaveBar({ hasChanges, isSaving, onSave }: { hasChanges: boolean; isSaving: boolean; onSave: () => void }) {
  return (
    <div className="sticky top-0 z-30 mb-8 -mx-1">
      <div className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/60 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 transition-all duration-300">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2 rounded-xl transition-colors duration-500 ${hasChanges ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>
            {hasChanges ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate tracking-tight">Configurações de Módulos</h3>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              {hasChanges ? 'Alterações pendentes de salvamento' : 'Configurações sincronizadas'}
            </p>
          </div>
        </div>
        <button
          onClick={onSave}
          disabled={!hasChanges || isSaving}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed transition-all active:scale-95 whitespace-nowrap"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Salvando...</span>
            </>
          ) : (
            <>
              <Save size={18} />
              <span>Salvar Alterações</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function ToggleRow({
  checked,
  onChange,
  title,
  description,
  icon: Icon,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  description: string;
  icon: any;
}) {
  return (
    <label 
      className={`group relative flex items-start gap-4 p-5 rounded-2xl border-2 transition-all duration-200 cursor-pointer overflow-hidden
        ${checked 
          ? 'border-indigo-600 bg-indigo-50/30 shadow-sm' 
          : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50'
        }`}
    >
      <div className={`mt-0.5 p-2.5 rounded-xl transition-colors duration-200 
        ${checked ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100' : 'bg-slate-100 text-slate-400 group-hover:text-slate-500'}`}>
        <Icon size={20} strokeWidth={checked ? 2.5 : 2} />
      </div>
      
      <div className="flex-1 min-w-0 pr-8">
        <div className={`text-sm font-bold transition-colors ${checked ? 'text-indigo-900' : 'text-slate-700'}`}>
          {title}
        </div>
        <div className="text-xs text-slate-500 mt-1 leading-relaxed">{description}</div>
      </div>

      <div className="absolute right-5 top-5">
        <div className={`flex h-6 w-11 items-center rounded-full transition-colors duration-300 focus-within:ring-2 focus-within:ring-indigo-500 focus-within:ring-offset-2
          ${checked ? 'bg-indigo-600' : 'bg-slate-200'}`}>
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="sr-only"
          />
          <div className={`h-4 w-4 transform rounded-full bg-white transition-transform duration-300 ease-in-out shadow-sm
            ${checked ? 'translate-x-6' : 'translate-x-1'}`} 
          />
        </div>
      </div>
    </label>
  );
}

export function AgendaModulesTab({ totem }: { totem: any }) {
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const initialModules = useMemo(() => normalizeModules((totem?.config?.settings as any)?.agenda?.modules), [totem]);
  const [modules, setModules] = useState<AgendaModules>(initialModules);

  useEffect(() => {
    setModules(initialModules);
    setHasChanges(false);
  }, [initialModules]);

  const update = (key: keyof AgendaModules, next: boolean) => {
    setModules((prev) => ({ ...prev, [key]: next }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    if (!totem?.id) return;

    setIsSaving(true);
    try {
      const currentAgenda = ((totem?.config?.settings as any)?.agenda as any) || {};

      await totemConfigAPI.updateConfig(totem.id, {
        settings: {
          agenda: {
            ...currentAgenda,
            modules: {
              checkin: Boolean(modules.checkin),
              booking: Boolean(modules.booking),
              review: Boolean(modules.review),
            },
          },
        },
      });

      window.dispatchEvent(new CustomEvent('totem-config-updated'));
      setHasChanges(false);
      toast.success('As configurações do totem foram atualizadas!');
    } catch (err) {
      appLogger.error('[AgendaModulesTab] erro ao salvar módulos', err);
      toast.error('Erro ao salvar as configurações. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-full bg-transparent pb-10">
      <div className="max-w-4xl mx-auto animate-in fade-in duration-500">
        <StickySaveBar hasChanges={hasChanges} isSaving={isSaving} onSave={handleSave} />

        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden transition-all hover:shadow-md">
          <div className="p-6 md:p-10">
            <header className="mb-10">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <CheckSquare size={22} />
                </div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">Experiência do Cliente</h2>
              </div>
              <p className="text-sm text-slate-500 font-medium ml-12 leading-relaxed">
                Personalize as funcionalidades visíveis no terminal. O totem adaptará a interface automaticamente para os módulos habilitados abaixo.
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <ToggleRow
                checked={modules.checkin}
                onChange={(v) => update('checkin', v)}
                title="Módulo de Check-in"
                description="Habilita a confirmação rápida de presença para clientes que já possuem horário agendado."
                icon={UserCheck}
              />
              <ToggleRow
                checked={modules.booking}
                onChange={(v) => update('booking', v)}
                title="Módulo de Agendamento"
                description={`Permite que novos clientes escolham serviços, ${T.professionalsLower} e horários diretamente no totem.`}
                icon={CalendarPlus}
              />
              <ToggleRow
                checked={modules.review}
                onChange={(v) => update('review', v)}
                title="Módulo de Avaliação"
                description="Coleta feedback e nível de satisfação do cliente imediatamente após a conclusão do atendimento."
                icon={Star}
              />
              
              {/* Card Informativo com estilo Clean Tech */}
              <div className="flex items-center gap-4 p-5 rounded-2xl bg-slate-50 border border-slate-100 border-dashed">
                <div className="p-2 bg-white rounded-lg text-slate-400 shadow-sm">
                  <Info size={20} />
                </div>
                <p className="text-[11px] font-medium text-slate-500 leading-relaxed">
                  <strong>Sugestão:</strong> Se você habilitar apenas o <span className="text-indigo-600 font-bold">Check-in</span>, o totem iniciará diretamente na busca por telefone, otimizando a fila.
                </p>
              </div>
            </div>

            <hr className="my-10 border-slate-100" />

            <div className="flex flex-col sm:flex-row items-center gap-4 bg-indigo-900 rounded-2xl p-6 text-white shadow-xl shadow-indigo-100">
              <div className="h-12 w-12 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                <CheckCircle2 className="text-indigo-300" />
              </div>
              <div className="text-center sm:text-left">
                <p className="text-sm font-bold">Inteligência de Interface Ativa</p>
                <p className="text-xs text-indigo-200 mt-1 opacity-80 leading-relaxed">
                  O menu inicial será reconstruído dinamicamente. Caso todos os módulos sejam desativados, o totem exibirá apenas a tela ociosa configurada.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}