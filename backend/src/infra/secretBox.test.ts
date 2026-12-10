import { describe, expect, it } from 'vitest';
import { openSecret, sealSecret } from './secretBox';

process.env.SETTINGS_ENCRYPTION_KEY = 'test-key';

describe('secretBox', () => {
  it('cifra e decifra', () => {
    expect(openSecret(sealSecret('gsk_abc'))).toBe('gsk_abc');
  });
  it('mesmo texto gera cifras diferentes e não contém o texto', () => {
    const a = sealSecret('gsk_abc');
    expect(a).not.toBe(sealSecret('gsk_abc'));
    expect(a).not.toContain('gsk_abc');
    expect(a.startsWith('v1:')).toBe(true);
  });
  it('cifra corrompida devolve null', () => {
    expect(openSecret('v1:x:y:z')).toBe(null);
  });
  it('texto legado sem prefixo volta como está', () => {
    expect(openSecret('plain')).toBe('plain');
  });
});
