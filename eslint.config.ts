import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  { ignores: ['dist/**', 'graphify-out/**', 'data/**'] },
  js.configs.recommended,
  {
    files: ['*.ts', 'server/**/*.ts', 'test/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  ...tseslint.configs.recommended,
  { rules: { curly: ['error', 'all'] } },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': { rules: reactHooks.rules } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
]);
