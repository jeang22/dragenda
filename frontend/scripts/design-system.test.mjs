import assert from 'node:assert/strict';
import { readFile, readdir, access, mkdtemp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';

const root = fileURLToPath(new URL('../../design-system/', import.meta.url));
const read = (path) => readFile(resolve(root, path), 'utf8');

test('cada arquivo do export tem classificação, destino verificável ou descarte justificado', async () => {
  const inventory = JSON.parse(await read('audit/inventory.json'));
  assert.equal(inventory.files.length, 256);
  assert.equal(new Set(inventory.files.map((file) => file.source)).size, 256);
  for (const file of inventory.files) {
    assert.ok(file.reason);
    if (!file.destination) {
      assert.notEqual(file.classification, 'canonico');
      continue;
    }
    const data = await readFile(resolve(root, file.destination));
    if (!file.destination.endsWith('.html') && file.destination !== 'docs/guidelines.md') {
      assert.equal(createHash('sha256').update(data).digest('hex'), file.destinationSha256 || file.sha256, file.source);
    }
  }
});

test('referências e CSS resolvem dependências locais, sem CDN ou export original', async () => {
  const cards = (await readdir(resolve(root, 'reference/cards'))).filter((name) => name.endsWith('.html'));
  assert.equal(cards.length, 9);
  const paths = ['styles.css', 'scoped.css', ...cards.map((name) => `reference/cards/${name}`)];
  const visited = new Set();
  while (paths.length) {
    const path = paths.pop();
    if (visited.has(path)) continue;
    visited.add(path);
    const content = await read(path);
    assert.doesNotMatch(content, /design-system-export|unpkg\.com|type="text\/babel"/);
    const refs = [...content.matchAll(/(?:src|href)="([^"]+)"|@import\s+"([^"]+)"|url\(["']?([^"')]+)["']?\)/g)];
    for (const match of refs) {
      const url = match[1] || match[2] || match[3];
      assert.doesNotMatch(url, /^https?:/);
      const target = resolve(root, dirname(path), url);
      await access(target);
      if (url.endsWith('.css')) paths.push(target);
    }
  }
});

test('tokens e reset ficam contidos no escopo do kit', async () => {
  const { default: postcss } = await import('postcss');
  const css = postcss.parse(await read('scoped.css'));
  css.walkRules((rule) => {
    if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    for (const selector of rule.selectors) assert.ok(selector.startsWith('.studiotime-design-system'), selector);
  });
});

test('lint sinaliza tokens e variantes inválidas, aceita atributos nativos e aliases', async () => {
  const { ESLint } = await import('eslint');
  const eslint = new ESLint({ cwd: fileURLToPath(new URL('../', import.meta.url)) });
  const lint = async (code) => (await eslint.lintText(code, { filePath: 'src/design-system/check.tsx' }))[0].messages;
  const invalid = await lint(`import { Button as Action } from '@studiotime/design-system'; const el = <Action variant="bogus" style={{ color: '#ff0000', padding: '12px' }} />;`);
  assert.ok(invalid.some((msg) => /variant must/.test(msg.message)), JSON.stringify(invalid));
  assert.ok(invalid.some((msg) => /hex color/.test(msg.message)));
  assert.ok(invalid.some((msg) => /px value/.test(msg.message)));
  assert.deepEqual(await lint(`import { Button } from '@studiotime/design-system'; const el = <Button onClick={() => {}} disabled aria-label="Salvar">Salvar</Button>;`), []);
  assert.deepEqual(await lint(`const Button = () => null; const el = <Button variant="legacy" />; const color = '#ff0000';`), []);
  const deepImport = await lint(`import { Button } from '@studiotime/design-system/components/actions/Button.jsx';`);
  assert.ok(deepImport.some((msg) => msg.ruleId === 'no-restricted-imports'));
});

test('Vite compila o módulo de integração e extrai seu CSS com React deduplicado', async () => {
  const { build } = await import('vite');
  const { default: react } = await import('@vitejs/plugin-react');
  const frontend = fileURLToPath(new URL('../', import.meta.url));
  const output = await mkdtemp(resolve(tmpdir(), 'studiotime-ds-check-'));
  assert.equal(dirname(output), resolve(tmpdir()));
  try {
    await build({
      root: frontend, configFile: false, logLevel: 'silent', plugins: [react()],
      resolve: { dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'] },
      build: {
        lib: { entry: resolve(frontend, 'src/design-system/index.ts'), formats: ['es'], fileName: 'kit' },
        outDir: output, emptyOutDir: true,
      },
    });
    const files = await readdir(output);
    const css = files.filter((file) => file.endsWith('.css'));
    assert.equal(css.length, 1);
    assert.match(await readFile(resolve(output, css[0]), 'utf8'), /\.studiotime-design-system/);
    assert.ok(files.some((file) => file.endsWith('.js')));
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test('Vite local entrega as fontes reais do pacote irmão sem erro 403', async () => {
  const { createServer } = await import('vite');
  const frontend = fileURLToPath(new URL('../', import.meta.url));
  const cache = await mkdtemp(resolve(tmpdir(), 'studiotime-ds-vite-cache-'));
  assert.equal(dirname(cache), resolve(tmpdir()));
  const server = await createServer({ root: frontend, cacheDir: cache, logLevel: 'silent', configFile: resolve(frontend, 'vite.config.ts'), server: { host: '127.0.0.1', port: 0 } });
  try {
    await server.listen();
    const { port } = server.httpServer.address();
    for (const name of ['Geist-latin-var.woff2', 'GeistMono-latin-var.woff2']) {
      const path = resolve(root, 'fonts', name);
      const response = await fetch(`http://127.0.0.1:${port}/@fs/${path.replaceAll('\\', '/')}`);
      assert.equal(response.status, 200, name);
      assert.match(response.headers.get('content-type'), /font\/woff2/);
      const actual = Buffer.from(await response.arrayBuffer());
      assert.deepEqual(actual, await readFile(path));
    }
    const backendReadme = resolve(frontend, '../backend/README.md').replaceAll('\\', '/');
    const denied = await fetch(`http://127.0.0.1:${port}/@fs/${backendReadme}`);
    assert.equal(denied.status, 403, 'A permissão não deve se estender ao backend.');
  } finally {
    await server.close();
    await rm(cache, { recursive: true, force: true });
  }
});
