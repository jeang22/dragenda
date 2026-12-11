import { describe, expect, it } from 'vitest';
import { brandCssVars, injectPublicSite } from './publicSite.html';

const TEMPLATE = '<!doctype html>\n<html lang="pt-BR">\n  <head>\n    <title>Studio Time</title>\n  </head>\n  <body><div id="root"></div></body>\n</html>';

describe('brandCssVars', () => {
  it('gera a escala --b-* igual à do front (vinho #8c1c2b)', () => {
    const css = brandCssVars('#8c1c2b');
    expect(css).toContain('--b-600:140 28 43');
    expect(css).toContain('--b-50:246 237 238');
    expect(css).toContain('--b-on:255 255 255');
  });

  it('aceita hex curto e recusa lixo', () => {
    expect(brandCssVars('#fff')).toContain('--b-600:255 255 255');
    expect(brandCssVars('red; } body { display:none')).toBeNull();
    expect(brandCssVars(null)).toBeNull();
  });
});

describe('injectPublicSite', () => {
  const payload = {
    success: true,
    companyId: 'teste-tatuagem',
    ui: { primaryColor: '#8c1c2b', brandName: 'Tattoo </script><script>alert(1)</script>' },
    profile: 'tatuagem',
    serviceMode: 'appointments',
  };

  it('marca o <html> com a classe do perfil e a cor do estúdio', () => {
    const html = injectPublicSite(TEMPLATE, payload);
    expect(html).toContain('<html class="site-barber" data-studio lang="pt-BR">');
    expect(html).toMatch(/<style id="studio-brand">html\[data-studio\]:root\{[^<]*--b-600:140 28 43/);
  });

  it('embute os dados do /ui para a página não precisar esperar a API', () => {
    const html = injectPublicSite(TEMPLATE, payload);
    const m = html.match(/window\.__PUBLIC_AGENDA_UI__=(.*?);<\/script>/);
    expect(m).not.toBeNull();
    expect(JSON.parse(m![1])).toEqual(payload);
  });

  it('não deixa o conteúdo do estúdio fechar a tag <script>', () => {
    const html = injectPublicSite(TEMPLATE, payload);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it('sem cor própria usa só a classe do perfil (agenda por padrão)', () => {
    const html = injectPublicSite(TEMPLATE, { ...payload, profile: 'xyz', ui: {} });
    expect(html).toContain('<html class="site-agenda" data-studio lang="pt-BR">');
    expect(html).not.toContain('studio-brand');
  });

  it('sem dados devolve o template como está', () => {
    expect(injectPublicSite(TEMPLATE, null)).toBe(TEMPLATE);
  });
});
