import { apiCall } from '@/utils/api';

export type AgendaProfessional = {
  id: string;
  name: string;
  specialty: string;
  photoUrl: string;
  /** Fotos de trabalhos (portfólio), até 12. */
  works?: string[];
  active?: boolean;
  services: string[];

  // Horários semanais (0=Dom..6=Sáb)
  workingHours?: Array<{ weekday: number; start: string; end: string }>;

  // Folgas/férias (ranges)
  timeOff?: Array<{ startDate: string; endDate: string; reason?: string | null }>;

  // Vínculo
  contractType?: 'commission_percent' | 'fixed_salary' | 'commission_plus_fixed';
  commissionPercent?: number | null;
  commissionFixedValue?: number | null;
  fixedSalaryMonthly?: number | null;
};

export async function getAgendaProfessionals(): Promise<AgendaProfessional[]> {
  const resp = await apiCall<{ success: boolean; professionals: unknown[] }>({ endpoint: '/agenda/professionals', method: 'GET' });
  const raw = (resp as any)?.professionals;
  if (!Array.isArray(raw)) return [];

  return raw
    .map((p: any) => ({
      id: String(p?.id || '').trim(),
      name: String(p?.name || p?.nome || '').trim(),
      specialty: String(p?.specialty || p?.especialidade || '').trim(),
      photoUrl: String(p?.photoUrl || p?.foto || p?.avatarUrl || '').trim(),
      works: Array.isArray(p?.works) ? p.works.map((u: any) => String(u || '').trim()).filter(Boolean) : [],
      active: typeof p?.active === 'boolean' ? p.active : true,
      services: Array.isArray(p?.services) ? p.services.map((s: any) => String(s || '').trim()).filter(Boolean) : [],
      workingHours: Array.isArray(p?.workingHours)
        ? p.workingHours
            .map((w: any) => ({
              weekday: Number(w?.weekday),
              start: String(w?.start || '').trim(),
              end: String(w?.end || '').trim(),
            }))
            .filter((w: any) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end)
        : undefined,
      timeOff: Array.isArray(p?.timeOff)
        ? p.timeOff
            .map((t: any) => ({
              startDate: String(t?.startDate || '').trim(),
              endDate: String(t?.endDate || '').trim(),
              reason: t?.reason != null ? String(t.reason).trim() : null,
            }))
            .filter((t: any) => !!t.startDate && !!t.endDate)
        : undefined,
      contractType:
        p?.contractType === 'commission_percent' || p?.contractType === 'fixed_salary' || p?.contractType === 'commission_plus_fixed'
          ? p.contractType
          : undefined,
      commissionPercent: p?.commissionPercent != null && p.commissionPercent !== '' ? Number(p.commissionPercent) : null,
      commissionFixedValue: p?.commissionFixedValue != null && p.commissionFixedValue !== '' ? Number(p.commissionFixedValue) : null,
      fixedSalaryMonthly: p?.fixedSalaryMonthly != null && p.fixedSalaryMonthly !== '' ? Number(p.fixedSalaryMonthly) : null,
    }))
    .filter((p: AgendaProfessional) => !!p.id && !!p.name);
}

export async function saveAgendaProfessionals(list: AgendaProfessional[]) {
  return apiCall<{ success: boolean; professionals: AgendaProfessional[] }>({ endpoint: '/agenda/professionals', method: 'PUT', data: { professionals: list } });
}

export async function uploadAgendaProfessionalPhoto(companyId: string, file: File) {
  const form = new FormData();
  form.append('file', file);

  return apiCall<{ success: boolean; url?: string; message?: string }>(
    {
      endpoint: `/upload/${encodeURIComponent(companyId)}/agenda-professional-photo`,
      method: 'POST',
      data: form,
      isFormData: true,
    }
  );
}
