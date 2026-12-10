import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, relative } from 'node:path';
import { build, transform } from 'esbuild';
import postcss from 'postcss';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const root = fileURLToPath(new URL('../../design-system/', import.meta.url));
const scope = '.studiotime-design-system';
const entry = await readFile(resolve(root, 'styles.css'), 'utf8');
let scoped = '/* Gerado por npm run ds:build; edite os tokens e componentes canônicos. */\n';
for (const [, path] of entry.matchAll(/@import "([^"]+)"/g)) {
  const css = postcss.parse(await readFile(resolve(root, path), 'utf8'));
  css.walkDecls((decl) => {
    decl.value = decl.value.replace(/url\("([^\"]+)"\)/g, (_, url) => `url("./${relative(root, resolve(root, dirname(path), url)).replaceAll('\\', '/')}")`);
  });
  css.walkRules((rule) => {
    if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    rule.selectors = rule.selectors.map((selector) => {
      if ([':root', 'body', 'html'].includes(selector)) return scope;
      return `${scope} ${selector}`;
    });
  });
  scoped += css.toString() + '\n';
}
scoped += `${scope}{font:var(--type-body);color:var(--fg-1);background:var(--bg-canvas);box-sizing:border-box}\n`;
await writeFile(resolve(root, 'scoped.css'), scoped);

// A aplicação usa canais RGB no Tailwind; derive-os dos tokens, sem outra paleta manual.
const colors = await readFile(resolve(root, 'tokens/colors.css'), 'utf8');
const hexTokens = Object.fromEntries([...colors.matchAll(/--([\w-]+):#([\da-f]{6})/gi)].map(([, name, hex]) => [name, hex]));
const channels = (name) => {
  const hex = hexTokens[name];
  if (!hex) throw new Error(`Token de cor ausente: ${name}`);
  return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)).join(' ');
};
const shades = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const palette = shades.flatMap((shade) => [`  --n-${shade}: ${channels(`neutral-${shade}`)};`, `  --b-${shade}: ${channels(`blue-${Math.min(shade, 900)}`)};`]);
palette.push(`  --surface: ${channels('neutral-0')};`);
const darkPalette = [`  --surface: ${channels('neutral-900')};`, `  --b-600: ${channels('blue-600')};`, `  --b-700: ${channels('blue-300')};`, `  --b-hover: ${channels('blue-700')};`];
await writeFile(resolve(frontend, 'src/design-system/palette.generated.css'), `/* Gerado por npm run ds:build a partir de design-system/tokens/colors.css. */\n.studiotime-design-system:is(.agenda-theme, .studio-theme, .barber-theme):not(.ui-dark){\n${palette.join('\n')}\n}\n.studiotime-design-system:is(.agenda-theme, .studio-theme, .barber-theme).ui-dark{\n${darkPalette.join('\n')}\n}\n`);

const runtime = `import React from 'react'; import * as ReactDOM from 'react-dom/client'; import * as DS from ${JSON.stringify(resolve(root, 'index.js'))}; window.React=React; window.ReactDOM=ReactDOM; window.DrObrasDesignSystem_2722c5=DS;`;
await build({
  stdin: { contents: runtime, resolveDir: frontend, loader: 'js' },
  outfile: resolve(root, 'reference/runtime.js'), bundle: true, format: 'iife', minify: true,
  define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'eof',
  alias: { react: resolve(frontend, 'node_modules/react'), 'react-dom': resolve(frontend, 'node_modules/react-dom') },
});
await mkdir(resolve(root, 'reference/scripts'), { recursive: true });
for (const file of await readdir(resolve(root, 'reference/examples'))) {
  if (!file.endsWith('.jsx')) continue;
  const { code } = await transform(await readFile(resolve(root, 'reference/examples', file), 'utf8'), { loader: 'jsx', target: 'es2020' });
  await writeFile(resolve(root, 'reference/scripts', file.replace('.jsx', '.js')), code);
}
console.log('CSS com escopo, paleta Tailwind e nove referências offline gerados dos fontes canônicos.');
