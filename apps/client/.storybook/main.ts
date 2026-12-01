import type { StorybookConfig } from '@storybook/react-vite'

/**
 * Catálogo del sistema de diseño (HT-08 / APO-354). Reutiliza vite.config.ts
 * (Tailwind, alias `@/`), así que los componentes se ven igual que en la app.
 */
const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-themes'],
  framework: { name: '@storybook/react-vite', options: {} },
  core: { disableTelemetry: true },
}

export default config
