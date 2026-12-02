import type { Decorator, Preview } from '@storybook/react-vite'
import { withThemeByClassName } from '@storybook/addon-themes'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '../src/index.css'
import { TooltipProvider } from '../src/shared/components/ui/base/tooltip'
import { aplicarTema } from '../src/shared/lib/tema'
import { TEMAS_DEMO } from '../src/shared/components/ui/docs/temas-demo'

/** Aplica los colores de «Tema de empresa» con la misma lógica que la app. */
const conTema: Decorator = (Story, context) => {
  const tema = TEMAS_DEMO[context.globals.tema as keyof typeof TEMAS_DEMO] ?? TEMAS_DEMO.apollo
  aplicarTema(tema.colores)
  return (
    <TooltipProvider delayDuration={300}>
      <div className="ds-app p-1 font-sans">
        <Story />
      </div>
    </TooltipProvider>
  )
}

const preview: Preview = {
  tags: ['autodocs'],
  decorators: [
    withThemeByClassName({
      themes: { light: 'light', dark: 'dark' },
      defaultTheme: 'light',
      parentSelector: 'html',
    }),
    conTema,
  ],
  globalTypes: {
    tema: {
      description: 'Tema de empresa (HT-08)',
      toolbar: {
        title: 'Tema de empresa',
        icon: 'paintbrush',
        items: Object.entries(TEMAS_DEMO).map(([value, t]) => ({ value, title: t.nombre })),
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { tema: 'apollo' },
  parameters: {
    layout: 'padded',
    controls: { expanded: true },
    options: {
      storySort: {
        order: ['Fundamentos', ['Introducción', 'Tokens'], 'Componentes', 'Primitivas shadcn'],
      },
    },
  },
}

export default preview
