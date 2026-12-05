import { formatDateTimePtBr } from '../../config/timezone';
import { ActiveBookingRow, AgendaProfessionalItem, AgendaServiceItem, AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';
import { filterProfessionalsByService, isAllSameService } from './agendaWhatsAppAgent.matching';
import { getAvailableSlots } from './agendaWhatsAppAgent.slots';

export function formatMoneyBRL(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 'sob consulta';
  // Evita depender de ICU completo.
  const fixed = n.toFixed(2);
  const [intPart, fracPart] = fixed.split('.') as [string, string];
  const withThousands = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${withThousands},${fracPart}`;
}
export function buildServicesListWithPrices(services: AgendaServiceItem[], limit = 10) {
  const items = services.slice(0, limit);
  return items.map((s) => `${s.name} (${formatMoneyBRL(s.price)})`).join('\n');
}
export function buildSlotsByProfessionalMessage(params: {
  dateLabel: string;
  serviceLabel: string;
  professionals: Array<{ professional: AgendaProfessionalItem; slots: string[] }>;
}) {
  const lines: string[] = [];
  for (const a of params.professionals) {
    const list = a.slots.join(', ');
    if (!list) continue;
    lines.push(`${a.professional.name}: ${list}`);
  }
  const body = lines.length ? lines.join('\n') : 'Sem horários disponíveis.';
  return `Em ${params.dateLabel}, para ${params.serviceLabel}, responda no formato: Profissional HH:MM\n\n${body}`;
}
export function buildMultiServiceConfirmationPrompt(state: AgendaWhatsAppConversationState) {
  const ms = state.data.multiService;
  if (!ms || !ms.picks?.length) return 'Confirma os agendamentos? (Sim/Não)';
  const lines = ms.picks
    .map((p, idx) => {
      const who = p.customerName ? ` • ${p.customerName}` : '';
      return `(${idx + 1}) ${p.serviceLabel}${who} • ${p.professionalLabel || 'Qualquer'} • ${p.date} ${p.time}`;
    })
    .join('\n');
  return `Confirma estes agendamentos? (Sim/Não)\n\n${lines}`;
}
export function buildMultiServiceAttendeeNamesPrompt(ms: NonNullable<AgendaWhatsAppConversationState['data']['multiService']>) {
  const lines = (ms.picks || [])
    .slice(0, ms.items.length)
    .map((p, i) => `(${i + 1}) ${p.serviceLabel} • ${p.professionalLabel || 'Qualquer'} • ${p.date} ${p.time}`)
    .join('\n');
  return (
    `Perfeito. Agora me diga o nome de quem será atendido em cada agendamento.` +
    `\nEnvie ${ms.items.length} linhas, na mesma ordem:` +
    `\n\n${lines}` +
    `\n\nExemplo:` +
    `\nJoão` +
    `\nMaria`
  );
}
export async function buildMultiServiceSameDayPickMessage(params: {
  companyId: string;
  dateLabel: string; // DD/MM/YYYY
  items: Array<{ serviceKey: string; serviceLabel: string; durationMinutes: number }>;
  services: AgendaServiceItem[];
  professionals: AgendaProfessionalItem[];
}) {
  const { companyId, dateLabel, items, services, professionals } = params;
  const [day, month, year] = String(dateLabel).split('/').map((v) => Number(v));
  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) {
    return `Não entendi a data. Pode me dizer no formato 20/02?`;
  }

  const sameService = isAllSameService(items);
  const uniqueItems = sameService ? [items[0]] : items;

  const sections: string[] = [];

  for (let i = 0; i < uniqueItems.length; i++) {
    const it = uniqueItems[i];
    const svc = services.find((s) => String(s.id) === String(it.serviceKey));
    if (!svc) continue;

    const availablePros = filterProfessionalsByService(svc, professionals).slice(0, 6);
    const proSlots = await Promise.all(
      availablePros.map(async (p) => {
        const slots = await getAvailableSlots({ companyId, service: svc, professional: p, date: { day, month, year }, services });
        return { professional: p, slots: (slots || []).slice(0, 6) };
      })
    );

    const lines = proSlots
      .filter((x) => x.slots.length)
      .map((x) => `${x.professional.name}: ${x.slots.join(', ')}`)
      .join('\n');

    const header = i === 0 ? `No dia ${dateLabel}, para ${it.serviceLabel} temos:` : `\nE para ${it.serviceLabel} temos:`;
    sections.push(`${header}\n${lines || 'Sem horários disponíveis.'}`);
  }

  const instructionDifferent =
    `\n\nResponda em uma mensagem só com 2 linhas (1ª para ${items[0].serviceLabel} e 2ª para ${items[1].serviceLabel}):\n` +
    `Profissional HH:MM\nProfissional HH:MM`;
  const instructionSame =
    `\n\nResponda em uma mensagem só com 2 linhas (uma para cada corte):\n` + `Profissional HH:MM\nProfissional HH:MM`;

  return `${sections.join('\n')}${sameService ? instructionSame : instructionDifferent}`;
}
export function buildQuickReply(intent: string) {
  if (intent === 'reschedule') {
    return 'Perfeito, posso ajudar a reagendar. Qual serviço, profissional (se tiver preferência), data e horário desejados?';
  }
  if (intent === 'cancel') {
    return 'Sem problemas. Para cancelar, me informe o serviço, data e horário do agendamento.';
  }
  if (intent === 'payment') {
    return 'Certo! Para seguir, preciso do serviço, profissional (se houver), data e horário. Assim verifico disponibilidade e regras de pagamento.';
  }
  if (intent === 'book') {
    return 'Perfeito! Para agilizar, me informe: serviço, profissional (se tiver preferência), data e horário desejados.';
  }
  return 'Posso ajudar com agendamentos. Me diga o serviço, profissional (se tiver), data e horário desejados.';
}
export function formatActiveBookingSummary(params: {
  booking: ActiveBookingRow;
  services: AgendaServiceItem[];
  professionals: AgendaProfessionalItem[];
}) {
  const serviceLabel =
    params.services.find((s) => String(s.id) === String(params.booking.serviceKey || ''))?.name ||
    String(params.booking.serviceKey || 'serviço');
  const professionalLabel =
    params.professionals.find((p) => String(p.id) === String(params.booking.professionalKey || ''))?.name ||
    (params.booking.professionalKey ? String(params.booking.professionalKey) : 'qualquer profissional');

  const date = formatDateTimePtBr(params.booking.startsAt, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = formatDateTimePtBr(params.booking.startsAt, { hour: '2-digit', minute: '2-digit' });
  return `${date} ${time} — ${serviceLabel} (com ${professionalLabel})`;
}
export function buildMissingFieldsPrompt(state: AgendaWhatsAppConversationState) {
  const missing: string[] = [];
  if (!state.data.serviceKey && !state.data.serviceLabel) missing.push('serviço');
  if (!state.data.anyProfessional && !state.data.professionalKey && !state.data.professionalLabel) {
    missing.push('profissional (se tiver preferência)');
  }
  if (!state.data.date) missing.push('data');
  if (!state.data.time) missing.push('horário');

  if (missing.length === 0) return '';
  if (missing.length === 1) return `Preciso da ${missing[0]}.`; 

  const last = missing.pop();
  return `Preciso de ${missing.join(', ')} e ${last}.`;
}
export function buildConfirmationPrompt(state: AgendaWhatsAppConversationState) {
  const service = state.data.serviceLabel || state.data.serviceKey || 'serviço';
  const professional = state.data.professionalLabel || state.data.professionalKey || 'qualquer profissional';
  const date = state.data.date || '';
  const time = state.data.time || '';
  const verb = state.data.rescheduleFromBookingId ? 'reagendamento' : 'agendamento';
  return `Confirma o ${verb} de ${service} com ${professional} em ${date} às ${time}?`;
}
