const OPT_OUT_WORDS = new Set(['parar', 'pare', 'sair', 'stop', 'descadastrar']);

/** Mensagem inteira é uma palavra de descadastro (sem acento, sem pontuação, sem caixa). */
export function isOptOutText(text: string): boolean {
  const t = String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .trim();
  return OPT_OUT_WORDS.has(t);
}
