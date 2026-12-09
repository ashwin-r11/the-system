import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import compat from 'eslint-plugin-compat';
import reactHooks from 'eslint-plugin-react-hooks';

// eslint-plugin-compat checks browser APIs against "browserslist" in package.json (Safari 15.4 floor).
export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'tests/**', '*.config.*'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  compat.configs['flat/recommended'],
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // Not available on Safari 15.4 and not caught by compat data in every case: ban explicitly.
      'no-restricted-properties': ['error',
        { property: 'toSorted', message: 'Safari 15.4: use [...a].sort()' },
        { property: 'toReversed', message: 'Safari 15.4: use [...a].reverse()' },
        { property: 'toSpliced', message: 'Safari 15.4' },
        { property: 'findLastIndex', message: 'Safari 15.4 ok, but keep simple' },
        { object: 'Object', property: 'groupBy', message: 'Safari 15.4' },
        { object: 'Map', property: 'groupBy', message: 'Safari 15.4' },
        { object: 'Promise', property: 'withResolvers', message: 'Safari 15.4' },
        { object: 'Array', property: 'fromAsync', message: 'Safari 15.4' },
        { object: 'crypto', property: 'randomUUID', message: 'Not available over plain HTTP; IDs come from the server' },
      ],
      'no-restricted-globals': ['error', { name: 'requestIdleCallback', message: 'Not on Safari 15.4' }],
    },
  },
);
