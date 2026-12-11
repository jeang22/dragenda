import { apiCall } from '@/utils/api';

export type AgendaService = {
  id: string;
  name: string;
  category: string;
  description?: string | null;
  durationMinutes: number;
  price: number;

  imageUrl?: string | null;

  // Produtos consumidos automaticamente ao executar este serviço
  consumables?: Array<{ productId: string; quantity: number }>;

  enabledProfessionalIds: string[];

  /** Preço depende do desenho: no modo misto o site pede orçamento. */
  quoteOnly?: boolean;

  deposit?:
    | { enabled: false }
    | { enabled: true; type: 'percent'; value: number }
    | { enabled: true; type: 'fixed'; value: number };

  channels: {
    site: boolean;
    totem: boolean;
    ai: boolean;
  };

  active: boolean;
};

function toNumber(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function getAgendaServices(): Promise<AgendaService[]> {
  const resp = await apiCall<{ success: boolean; services: unknown[] }>({ endpoint: '/agenda/services', method: 'GET' });
  const raw = (resp as any)?.services;
  if (!Array.isArray(raw)) return [];

  return raw
    .map((s: any) => {
      const id = String(s?.id || '').trim();
      const name = String(s?.name || s?.nome || '').trim();
      if (!id || !name) return null;

      const category = String(s?.category || s?.categoria || '').trim();
      const description = String(s?.description || s?.descricao || '').trim();
      const durationMinutes = Math.max(0, Math.round(toNumber(s?.durationMinutes ?? s?.duracaoMinutos ?? s?.duration ?? 0, 0)));
      const price = Math.max(0, toNumber(s?.price ?? s?.preco ?? 0, 0));

      const imageUrl = String(s?.imageUrl || s?.imagemUrl || s?.photoUrl || '').trim();

      const consumables = Array.isArray(s?.consumables)
        ? s.consumables
            .map((c: any) => ({
              productId: String(c?.productId || '').trim(),
              quantity: Math.max(0, toNumber(c?.quantity ?? c?.qty ?? 0, 0)),
            }))
            .filter((c: any) => !!c.productId && Number.isFinite(c.quantity) && c.quantity > 0)
        : undefined;

      const enabledProfessionalIds = Array.isArray(s?.enabledProfessionalIds)
        ? s.enabledProfessionalIds.map((x: any) => String(x || '').trim()).filter(Boolean)
        : Array.isArray(s?.professionals)
          ? s.professionals.map((x: any) => String(x || '').trim()).filter(Boolean)
          : [];

      const active = typeof s?.active === 'boolean' ? s.active : true;

      const channels = {
        site: typeof s?.channels?.site === 'boolean' ? s.channels.site : true,
        totem: typeof s?.channels?.totem === 'boolean' ? s.channels.totem : true,
        ai: typeof s?.channels?.ai === 'boolean' ? s.channels.ai : true,
      };

      let deposit: AgendaService['deposit'] = { enabled: false };
      const depEnabled = Boolean(s?.deposit?.enabled);
      if (depEnabled) {
        const type = s?.deposit?.type === 'fixed' ? 'fixed' : 'percent';
        const value = Math.max(0, toNumber(s?.deposit?.value ?? 0, 0));
        deposit = { enabled: true, type, value };
      }

      return {
        id,
        name,
        category,
        description: description || null,
        durationMinutes,
        price,
        imageUrl: imageUrl || null,
        consumables,
        enabledProfessionalIds,
        deposit,
        channels,
        active,
      } satisfies AgendaService;
    })
    .filter(Boolean) as AgendaService[];
}

export async function saveAgendaServices(list: AgendaService[]) {
  return apiCall<{ success: boolean; services: AgendaService[] }>({ endpoint: '/agenda/services', method: 'PUT', data: { services: list } });
}

export async function uploadAgendaServiceImage(companyId: string, file: File) {
  const form = new FormData();
  form.append('file', file);

  return apiCall<{ success: boolean; url?: string; message?: string }>(
    {
      endpoint: `/upload/${encodeURIComponent(companyId)}/agenda-service-image`,
      method: 'POST',
      data: form,
      isFormData: true,
    }
  );
}
