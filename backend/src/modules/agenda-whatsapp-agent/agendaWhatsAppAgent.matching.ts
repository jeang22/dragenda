import { AgendaProfessionalItem, AgendaServiceItem } from './agendaWhatsAppAgent.types';
import { normalizeText } from './agendaWhatsAppAgent.intents';

export function findAllServiceMatches(text: string, services: AgendaServiceItem[]) {
  const norm = normalizeText(text);
  const hits: Array<{ id: string; name: string; durationMinutes: number }> = [];

  for (const s of services) {
    const name = String(s?.name || '').trim();
    if (!name) continue;
    const nameNorm = normalizeText(name);
    if (!nameNorm) continue;

    // Heurística simples: nome completo aparece no texto OU pelo menos 2 tokens do nome aparecem.
    if (norm.includes(nameNorm)) {
      hits.push({ id: s.id, name: s.name, durationMinutes: Number(s.durationMinutes) || 60 });
      continue;
    }

    const tokens = nameNorm.split(' ').filter((t) => t.length >= 3);
    if (tokens.length >= 2) {
      const ok = tokens.filter((t) => norm.includes(t)).length >= 2;
      if (ok) hits.push({ id: s.id, name: s.name, durationMinutes: Number(s.durationMinutes) || 60 });
    }
  }

  // Dedup por id, manter ordem determinística por aparição no texto (aprox.)
  const uniq = new Map<string, { id: string; name: string; durationMinutes: number }>();
  for (const h of hits) {
    if (!uniq.has(h.id)) uniq.set(h.id, h);
  }
  return Array.from(uniq.values()).slice(0, 3);
}
export function findServiceMatchesLoose(text: string, services: AgendaServiceItem[], opts?: { limit?: number }) {
  const norm = normalizeText(text);
  const limit = Math.max(1, Math.min(20, Math.round(Number(opts?.limit ?? 10) || 10)));
  if (!norm) return [] as AgendaServiceItem[];

  const blacklist = new Set([
    'quanto',
    'qto',
    'qnt',
    'quando',
    'e',
    'é',
    'eh',
    'o',
    'a',
    'os',
    'as',
    'do',
    'da',
    'de',
    'no',
    'na',
    'pra',
    'para',
    'por',
    'um',
    'uma',
    'valor',
    'preco',
    'preço',
    'custa',
    'custam',
    'custo',
    'sai',
    'servico',
    'serviço',
    'servicos',
    'serviços',
  ]);

  const tokens = norm
    .split(/\s+/g)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !blacklist.has(t));

  const scored = services
    .map((s) => {
      const nameNorm = normalizeText(s.name);
      if (!nameNorm) return null;

      let score = 0;
      if (norm.includes(nameNorm)) score += 100;

      for (const t of tokens) {
        if (nameNorm.includes(t)) score += 10;
      }

      // Também considera match por prefixo parcial (ex: "degrad" em "degradê")
      for (const t of tokens) {
        if (t.length >= 4 && nameNorm.includes(t.slice(0, 4))) score += 2;
      }

      return score > 0 ? { s, score } : null;
    })
    .filter(Boolean) as Array<{ s: AgendaServiceItem; score: number }>;

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.s);
}
export function isAllSameService(items: Array<{ serviceKey: string }>) {
  if (!items.length) return false;
  const k = String(items[0].serviceKey);
  return items.every((i) => String(i.serviceKey) === k);
}
export function tokenize(text: string) {
  return normalizeText(text)
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 2);
}
/** Melhor item pelo texto; empate (ex.: "corte" entre "Corte masculino" e "Corte + barba") devolve null para o bot perguntar. */
export function findMatchInList(text: string, list: Array<{ id: string; name: string }>) {
  const norm = normalizeText(text);
  if (!norm) return null;

  let best: { item: { id: string; name: string }; score: number } | null = null;
  let tied = false;
  const textTokens = tokenize(text);

  for (const item of list) {
    const nameNorm = normalizeText(item.name);
    if (!nameNorm) continue;

    const nameTokens = tokenize(item.name);
    const hits = textTokens.filter((t) => nameTokens.includes(t)).length;
    // Mais tokens batidos vence ("corte e barba" -> "Corte + barba", não "Barba").
    let score = hits > 0 ? hits / nameTokens.length + hits * 0.01 : 0;
    if (norm.includes(nameNorm)) score = Math.max(score, 1) + nameNorm.length * 0.001;
    if (score <= 0) continue;

    if (!best || score > best.score + 1e-9) {
      best = { item, score };
      tied = false;
    } else if (Math.abs(score - best.score) <= 1e-9) {
      tied = true;
    }
  }

  return best && !tied ? best.item : null;
}
export function filterProfessionalsByService(service: AgendaServiceItem | null, professionals: AgendaProfessionalItem[]) {
  if (!service) return professionals;
  const enabled = service.enabledProfessionalIds || [];
  return professionals.filter((p) => {
    if (enabled.length && !enabled.includes(p.id)) return false;
    if (p.services && p.services.length && !p.services.includes(service.id)) return false;
    return true;
  });
}
