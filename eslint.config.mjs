import nextVitals from 'eslint-config-next/core-web-vitals'

/**
 * Next 16.5 ships stricter React Compiler hook rules. They are re-enabled as
 * warnings (not silenced) so regressions show up without blocking CI while
 * intentional patterns remain:
 *
 * - react-hooks/set-state-in-effect: safe for one-shot client hydration from
 *   localStorage, URL search params, Clerk metadata, and matchMedia (boot
 *   sync before paint). Prefer lazy useState(() => …) when rewriting.
 * - react-hooks/preserve-manual-memoization: fires when Compiler cannot prove
 *   deps are immutable (e.g. match object fields). Values are read-only props.
 * - react-hooks/refs + immutability: voice-interview uses refs for media /
 *   WebSocket lifetime; cleanup ordering is intentional.
 * - react-hooks/globals: module-level session caches in supabase-browser /
 *   auth helpers; single-tab write, not concurrent React state.
 */
const config = [
  {
    ignores: ['.next/**', 'node_modules/**', 'out/**', 'build/**', 'coverage/**'],
  },
  ...nextVitals,
  {
    rules: {
      'react-hooks/globals': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
    },
  },
  {
    files: ['**/*.{test,spec}.{js,jsx,ts,tsx}', 'vitest.setup.ts'],
    languageOptions: {
      globals: {
        afterEach: 'readonly',
        beforeEach: 'readonly',
        describe: 'readonly',
        expect: 'readonly',
        it: 'readonly',
        vi: 'readonly',
      },
    },
  },
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        FormData: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        fetch: 'readonly',
        navigator: 'readonly',
        process: 'readonly',
      },
    },
  },
]

export default config
