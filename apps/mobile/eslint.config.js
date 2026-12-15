// Mobile lint gate (audit F-DYN-gates-001). Run by CI in design-system.yml.
// https://docs.expo.dev/guides/using-eslint/
//
// Errors fail CI; warnings are reported and do not. Three deliberate choices,
// each with its reason:
//
// 1. The React Compiler rules from eslint-plugin-react-hooks v7 (refs,
//    set-state-in-effect, purity, globals) are WARNINGS. This app does not
//    enable the React Compiler (no `experiments.reactCompiler` in app.json).
//    Reviewed 2026-12-15: every hit is one of three idioms that are correct
//    without the compiler. These are the "latest ref" pattern
//    (`ref.current = value` in render), `useRef(new Animated.Value(x)).current`,
//    and setState inside an effect. Two hits were reported only because the rule
//    misread the code: the `Date.now()` call in CheckoutScreen is inside an async
//    handler, not render. Turning the compiler on means turning these back into
//    errors and fixing each site first.
// 2. `import/namespace` is off for TypeScript: the plugin cannot follow
//    expo-notifications' `export *` chain and reports AndroidImportance as
//    missing; `tsc --noEmit` (the typecheck step) checks namespaces properly.
// 3. Test files import vitest and Testing Library from the repository root,
//    where the root `npm test` runs them, so those two are not resolved here.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'node_modules/*', '.expo/*', 'android/*', 'ios/*'],
  },
  {
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/globals': 'warn',
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: { 'import/namespace': 'off' },
  },
  {
    files: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'import/no-unresolved': ['error', { ignore: ['^vitest$', '^@testing-library/'] }],
    },
  },
  {
    files: ['scripts/**/*.js', 'plugins/**/*.js', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
]);
