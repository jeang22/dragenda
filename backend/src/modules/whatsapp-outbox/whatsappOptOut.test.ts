import { describe, expect, it } from 'vitest';
import { isOptOutText } from './whatsappOptOut.text';

describe('isOptOutText', () => {
  it.each(['parar', 'PARAR', ' sair ', 'Pare', 'stop', 'descadastrar', 'parar!'])('"%s" é descadastro', (t) =>
    expect(isOptOutText(t)).toBe(true));
  it.each(['quero parar de pintar o cabelo', 'sair 15h?', 'sim', ''])('"%s" não é', (t) => expect(isOptOutText(t)).toBe(false));
});
