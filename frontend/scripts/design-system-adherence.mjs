import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../design-system/', import.meta.url);
const source = JSON.parse(readFileSync(new URL('lint/adherence.oxlintrc.json', root)));
const selectors = source.rules['no-restricted-syntax'].slice(1);
const nativeProps = new Set();
for (const path of readdirSync(new URL('components/', root), { recursive: true })) {
  if (!path.endsWith('.d.ts')) continue;
  const declaration = readFileSync(new URL(`components/${path.replaceAll('\\', '/')}`, root), 'utf8');
  if (/extends (?:Omit<)?React\.(?:\w*HTMLAttributes|SVGProps)/.test(declaration)) {
    nativeProps.add(path.split(/[\\/]/).pop().replace('.d.ts', ''));
  }
}

const isPublicImport = (name) => name === '@studiotime/design-system' || name === '@/design-system';

export const adherence = {
  meta: { type: 'suggestion', schema: [], messages: { violation: '{{message}}' } },
  create(context) {
    const imports = context.sourceCode.ast.body.filter((node) => node.type === 'ImportDeclaration' && isPublicImport(node.source.value));
    if (!imports.length) return {};
    const bindings = new Map();
    for (const node of imports) {
      for (const specifier of node.specifiers) {
        if (specifier.type === 'ImportSpecifier') bindings.set(specifier.imported.name, specifier.local.name);
      }
    }
    const listeners = {};
    for (const rule of selectors) {
      const component = rule.selector.match(/JSXOpeningElement\[name.name='(\w+)'\]/)?.[1];
      if (component && !bindings.has(component)) continue;
      // O gerador ignora atributos herdados (onClick, disabled, aria-* etc.).
      // Essas props são validadas pelos .d.ts; mantemos aqui as enums/variantes.
      if (component && nativeProps.has(component) && rule.selector.includes('JSXIdentifier[name!=')) continue;
      const selector = component ? rule.selector.replace(`name.name='${component}'`, `name.name='${bindings.get(component)}'`) : rule.selector;
      listeners[selector] = (node) => context.report({ node, messageId: 'violation', data: { message: rule.message } });
    }
    return listeners;
  },
};
