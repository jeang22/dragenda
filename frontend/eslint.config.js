import { readFileSync } from 'node:fs';
import tsParser from '@typescript-eslint/parser';
import reactHooks from 'eslint-plugin-react-hooks';
import quality from './eslint-rules/index.cjs';
import { adherence } from './scripts/design-system-adherence.mjs';

const source = JSON.parse(readFileSync(new URL('../design-system/lint/adherence.oxlintrc.json', import.meta.url)));

export default [
  { ignores: ['dist/**', 'node_modules/**', '**/*.OLD.tsx', '**/*.backup'] },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { 'design-system': { rules: { adherence } }, 'react-hooks': reactHooks, quality },
    rules: {
      // Mantém a severidade do export e restringe diagnósticos a consumidores do kit.
      'design-system/adherence': source.rules['no-restricted-syntax'][0],
      'quality/max-lines': ['warn', { max: 350 }], // baseline: see report, back to 'error' at 0
      'quality/no-direct-console': ['error', { logger: 'appLogger from src/utils/logger.ts' }],
      'no-restricted-imports': ['warn', { patterns: [{
        group: ['@studiotime/design-system/components/**', '**/design-system/components/**'],
        message: 'Importe pela API pública @studiotime/design-system ou @/design-system.',
      }] }],
    },
  },
  {
    // After the block that enables the rule: same budget for tests, at warn.
    files: ['src/**/*{.,-}{test,spec}.{js,jsx,ts,tsx}', 'src/**/{__tests__,__mocks__,fixtures,mocks}/**/*.{js,jsx,ts,tsx}'],
    plugins: { quality },
    rules: { 'quality/max-lines': ['warn', { max: 350, includeTests: true }] },
  },
  {
    // Log adapter: the only file allowed to call console directly (after the block that enables the rule).
    files: ['src/utils/logger.ts'],
    rules: { 'quality/no-direct-console': 'off' },
  },
];
