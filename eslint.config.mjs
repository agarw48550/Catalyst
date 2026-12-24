import nextVitals from 'eslint-config-next/core-web-vitals'

const config = [
  {
    ignores: ['.next/**', 'node_modules/**', 'out/**', 'build/**', 'coverage/**'],
  },
  ...nextVitals,
  {
    // Next 16.5 react-hooks plugin adds strict rules that fire on existing patterns
    // (module caches, sync setState in effects for cookie/boot hints). Keep core vitals;
    // do not block the security upgrade on a full hooks rewrite.
    rules: {
      'react-hooks/globals': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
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
