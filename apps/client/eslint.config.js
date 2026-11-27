import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'storybook-static']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: reactHooks.configs.recommended.rules,
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // Primitivas generadas por shadcn/ui: exportan también sus variantes (buttonVariants…).
    // y stories de Storybook (exportan su `meta` además de las historias).
    files: ['src/shared/components/ui/base/**/*.tsx', 'src/**/*.stories.tsx', 'src/shared/components/ui/docs/**/*.ts'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
