import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

/**
 * Lint rules for the web app.
 *
 * The `baseRules` block is **duplicated** in the backend repo rather than shared
 * from a common package. That is deliberate: the two repos deploy
 * independently, so a config that reaches outside its own directory cannot be
 * installed, cloned or built on its own. Keeping the list here costs a copy and
 * buys a repo that works the moment it is cloned.
 */

/** Rules every JavaScript file in this repo is held to. */
const baseRules = {
  // --- correctness -----------------------------------------------------------
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  'no-var': 'error',
  'prefer-const': ['error', { destructuring: 'all' }],
  'no-implicit-coercion': ['warn', { boolean: false }],
  'no-return-await': 'error',
  'require-atomic-updates': 'error',
  'no-promise-executor-return': 'error',
  'no-unmodified-loop-condition': 'error',
  'no-constant-binary-expression': 'error',

  // --- unused code -----------------------------------------------------------
  'no-unused-vars': [
    'error',
    {
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^_',
      ignoreRestSiblings: true,
    },
  ],

  // --- security / footguns ---------------------------------------------------
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-proto': 'error',
  'no-extend-native': 'error',
  'no-console': ['warn', { allow: ['warn', 'error'] }],

  // --- style that isn't Prettier's job ---------------------------------------
  'object-shorthand': ['error', 'always'],
  'prefer-template': 'error',
  'no-nested-ternary': 'warn',
  curly: ['error', 'multi-line'],
};

export default [
  {
    ignores: ['**/node_modules/**', 'dist/**', '**/build/**', '**/coverage/**', '**/.vite/**'],
  },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...baseRules,
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // JSDoc types carry the contract in this codebase; prop-types would be a
      // second, unenforced source of truth.
      'react/prop-types': 'off',
    },
  },
  {
    files: ['vite.config.js', 'eslint.config.js', 'vitest.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // Phase 30 security gates: Node scripts whose output is for a terminal.
    files: ['scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  {
    files: ['**/*.test.{js,jsx}', 'tests/**/*'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-console': 'off' },
  },
];
