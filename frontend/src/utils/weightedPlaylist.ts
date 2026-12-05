/**
 * Gera a sequência de reprodução de uma playlist respeitando um "peso" por item.
 *
 * O peso define quantas vezes o item aparece em um ciclo completo (ex.: peso 3
 * aparece 3x; peso 1 aparece 1x). A distribuição usa Weighted Round Robin suave
 * (mesmo algoritmo do nginx), então os itens de maior peso ficam espalhados pelo
 * ciclo em vez de agrupados. Ex.: A(3) B(1) C(2) => A C A B A C ...(loop).
 *
 * Usado tanto pela playlist da TV quanto pela tela ociosa do totem para que o
 * comportamento seja idêntico nas duas áreas.
 */

export const MIN_PLAYLIST_WEIGHT = 1;
export const MAX_PLAYLIST_WEIGHT = 20;

export function normalizePlaylistWeight(raw: unknown): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return MIN_PLAYLIST_WEIGHT;
  return Math.min(MAX_PLAYLIST_WEIGHT, Math.max(MIN_PLAYLIST_WEIGHT, n));
}

export type WeightedItem<T> = { value: T; weight: number };

export function buildWeightedSequence<T>(items: Array<WeightedItem<T>>): T[] {
  const cleaned = (Array.isArray(items) ? items : [])
    .filter((it) => it && it.value !== null && it.value !== undefined)
    .map((it) => ({ value: it.value, weight: normalizePlaylistWeight(it.weight) }));

  if (cleaned.length === 0) return [];
  if (cleaned.length === 1) return Array(cleaned[0].weight).fill(cleaned[0].value);

  const total = cleaned.reduce((acc, it) => acc + it.weight, 0);
  const current = cleaned.map(() => 0);
  const out: T[] = [];

  // Smooth Weighted Round Robin: um ciclo completo tem `total` posições.
  for (let n = 0; n < total; n += 1) {
    let best = 0;
    for (let i = 0; i < cleaned.length; i += 1) {
      current[i] += cleaned[i].weight;
      if (current[i] > current[best]) best = i;
    }
    current[best] -= total;
    out.push(cleaned[best].value);
  }

  return out;
}
