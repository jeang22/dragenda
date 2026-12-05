import { getPartsInAppTimeZone } from '../../config/timezone';
import { AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';

export function detectPriceInquiry(text: string) {
  const norm = normalizeText(text);
  if (!norm) return false;

  // "quando é" costuma vir como autocorrect de "quanto é".
  const hasQuanto = /\b(quanto|qto|qnt)\b/.test(norm);
  const hasQuando = /\bquando\s+(e|é)\b/.test(norm);
  const hasValueWords = /\b(valor|preco|preço|custa|custam|custo|sai)\b/.test(norm);
  const isDateTimeQuestion = /\b(hoje|amanha|amanhã|depois|dia|data|horario|horário|hora|semana|mes|mês)\b/.test(norm);

  if (hasValueWords || hasQuanto) return true;
  if (hasQuando && !isDateTimeQuestion) return true;
  return false;
}
export function detectWantsServicesList(text: string) {
  const norm = normalizeText(text);
  if (!norm) return false;
  return /\b(servicos|serviços|servico|serviço|catalogo|catálogo|tabela de precos|tabela de preços|lista)\b/.test(norm);
}
export function parseAllTimes(text: string) {
  const norm = normalizeText(text);
  const times: Array<{ hour: number; minute: number }> = [];

  const re = /(\d{1,2})\s*[:h]\s*(\d{1,2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(norm))) {
    const hour = Number(m[1]);
    const minute = Number(m[2]);
    if (Number.isFinite(hour) && hour >= 0 && hour <= 23 && Number.isFinite(minute) && minute >= 0 && minute <= 59) {
      times.push({ hour, minute });
    }
  }

  // 9h / 9 horas / 9 e meia
  if (!times.length) {
    const { time } = extractDateAndTime(text);
    if (time) times.push(time);
  }

  return times;
}
export function parseAttendeeNames(text: string) {
  const parts = String(text || '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.replace(/^\s*(?:\(?\d+\)?[\).:\-]?\s*)/, '').trim())
    .filter(Boolean);
  if (parts.length >= 2) return parts;

  const fallback = String(text || '')
    .split(/\s*(?:,|;|\s+e\s+)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  return fallback.length >= 2 ? fallback : parts;
}
export function needsMultiServiceAttendeeNames(ms: NonNullable<AgendaWhatsAppConversationState['data']['multiService']>) {
  if (!ms.items?.length) return false;
  if (!ms.picks?.length || ms.picks.length !== ms.items.length) return false;
  return ms.picks.some((p) => !String(p.customerName || '').trim());
}
export function splitPickChunks(text: string) {
  const raw = String(text || '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (raw.length >= 2) return raw;
  // fallback: "... e ..."
  const byE = String(text || '')
    .split(/\s+e\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
  return byE.length >= 2 ? byE : raw;
}
export function normalizeText(raw: string) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function detectIntent(text: string) {
  const normalized = text.toLowerCase();
  if (/(agendar|marcar|agenda|hor[aá]rio)/.test(normalized)) return 'book';
  if (/(remarcar|reagendar|remarca|reagenda)/.test(normalized)) return 'reschedule';
  if (/(cancelar|cancela)/.test(normalized)) return 'cancel';
  if (/(pre[cç]o|valor|pagamento|pix|sinal)/.test(normalized)) return 'payment';
  return 'unknown';
}
export function detectThirdParty(text: string) {
  return /\b(para|pra|pro)\s+(minha|minhas|meu|meus|filho|filha|esposa|marido|mae|m[ãa]e|pai|amigo|amiga|namorado|namorada|irm[ãa]o|outra pessoa)\b/i.test(
    text
  );
}
export function detectGreeting(text: string) {
  return /\b(oi|ola|ol[aá]|bom dia|boa tarde|boa noite)\b/i.test(text);
}
export function detectHandoff(text: string) {
  return /\b(humano|atendente|pessoa|reclama|cancelar tudo|estou irritado|irritada)\b/i.test(text);
}
export function detectWantsNewBooking(text: string) {
  return /\b(novo|novo agendamento|marcar outro|agendar outro|agendar novo|outro horario|outro hor[aá]rio)\b/i.test(text);
}
export function detectNoPreference(text: string) {
  return /\b(qualquer|sem prefer[eê]ncia|sem preferencia|tanto faz|indiferente|qualquer um|qualquer uma)\b/i.test(text);
}
export function detectChangeDate(text: string) {
  return /\b(trocar|mudar|alterar|corrigir)\s+(a\s+)?data\b/i.test(text);
}
export function detectChangeProfessional(text: string) {
  return /\b(trocar|mudar|alterar|corrigir)\s+(o\s+)?profissional\b/i.test(text);
}
export function detectChangeTime(text: string) {
  return /\b(trocar|mudar|alterar|corrigir)\s+(o\s+)?hor[aá]rio\b/i.test(text);
}
export function detectYes(text: string) {
  return /\b(sim|confirmo|ok|pode ser|confirmar|confirmado|fechado|beleza)\b/i.test(text);
}
export function detectNo(text: string) {
  return /\b(nao|não|negativo|mudar|alterar|corrigir|cancelar)\b/i.test(text);
}
export function parsePickIndex(text: string) {
  const m = String(text || '').match(/\b(\d{1,2})\b/);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}
export function extractDateAndTime(text: string) {
  const norm = normalizeText(text);
  const nowParts = getPartsInAppTimeZone(new Date());

  let date: { day: number; month: number; year: number } | null = null;
  if (norm.includes('amanha')) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const p = getPartsInAppTimeZone(tomorrow);
    date = { day: p.day, month: p.month, year: p.year };
  } else if (norm.includes('hoje')) {
    date = { day: nowParts.day, month: nowParts.month, year: nowParts.year };
  }

  const dateMatch = norm.match(/(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/);
  if (dateMatch) {
    const day = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    let year = dateMatch[3] ? Number(dateMatch[3]) : nowParts.year;
    if (year < 100) year += 2000;
    // Sem ano e a data já passou neste ano: o cliente quer o próximo (ex.: "10/02" dito em novembro).
    if (!dateMatch[3] && (month < nowParts.month || (month === nowParts.month && day < nowParts.day))) year += 1;
    date = { day, month, year };
  }

  // "sexta", "próxima segunda": próxima ocorrência do dia da semana (sempre a partir de amanhã).
  if (!date) {
    const weekdays: Array<[RegExp, number]> = [
      [/\bdomingo\b/, 0], [/\bsegunda(?:\s*-?\s*feira)?\b/, 1], [/\bterca(?:\s*-?\s*feira)?\b/, 2],
      [/\bquarta(?:\s*-?\s*feira)?\b/, 3], [/\bquinta(?:\s*-?\s*feira)?\b/, 4], [/\bsexta(?:\s*-?\s*feira)?\b/, 5], [/\bsabado\b/, 6],
    ];
    const hit = weekdays.find(([re]) => re.test(norm));
    if (hit) {
      const todayUtc = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day);
      const todayDow = new Date(todayUtc).getUTCDay();
      const ahead = ((hit[1] - todayDow + 7) % 7) || 7;
      const target = new Date(todayUtc + ahead * 86_400_000);
      date = { day: target.getUTCDate(), month: target.getUTCMonth() + 1, year: target.getUTCFullYear() };
    }
  }

  // "dia 20": próximo dia 20 (este mês se ainda não passou, senão o mês seguinte).
  if (!date) {
    const diaN = norm.match(/\bdia\s+(\d{1,2})\b/);
    if (diaN) {
      const day = Number(diaN[1]);
      if (day >= 1 && day <= 31) {
        let month = nowParts.month;
        let year = nowParts.year;
        if (day < nowParts.day) {
          month += 1;
          if (month > 12) { month = 1; year += 1; }
        }
        date = { day, month, year };
      }
    }
  }

  let time: { hour: number; minute: number } | null = null;

  // 09:30, 9:30, 9h30
  const hhmm = norm.match(/(\d{1,2})\s*[:h]\s*(\d{1,2})\b/);
  if (hhmm) {
    const hour = Number(hhmm[1]);
    const minute = Number(hhmm[2]);
    if (Number.isFinite(hour) && hour >= 0 && hour <= 23 && Number.isFinite(minute)) {
      time = { hour, minute: Math.max(0, Math.min(59, minute)) };
    }
  }

  // 9 horas, 9 hora
  if (!time) {
    const horas = norm.match(/\b(\d{1,2})\s*(?:hora|horas)\b/);
    if (horas) {
      const hour = Number(horas[1]);
      if (Number.isFinite(hour) && hour >= 0 && hour <= 23) time = { hour, minute: 0 };
    }
  }

  // 9h
  if (!time) {
    const hOnly = norm.match(/\b(\d{1,2})\s*h\b/);
    if (hOnly) {
      const hour = Number(hOnly[1]);
      if (Number.isFinite(hour) && hour >= 0 && hour <= 23) time = { hour, minute: 0 };
    }
  }

  // 9 e meia
  if (!time) {
    const meia = norm.match(/\b(\d{1,2})\s*(?:e\s*)?meia\b/);
    if (meia) {
      const hour = Number(meia[1]);
      if (Number.isFinite(hour) && hour >= 0 && hour <= 23) time = { hour, minute: 30 };
    }
  }

  // 9 e 15 (assume minutos)
  if (!time) {
    const eMin = norm.match(/\b(\d{1,2})\s*e\s*(\d{1,2})\b/);
    if (eMin) {
      const hour = Number(eMin[1]);
      const minute = Number(eMin[2]);
      if (Number.isFinite(hour) && hour >= 0 && hour <= 23 && Number.isFinite(minute) && minute >= 0 && minute <= 59) {
        time = { hour, minute };
      }
    }
  }

  return { date, time };
}
export function getSaudacaoAgora() {
  const hour = getPartsInAppTimeZone(new Date()).hour;
  return hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
}
