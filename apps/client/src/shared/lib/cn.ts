import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * tailwind-merge necesita conocer las escalas propias del tema: sin esto trataría
 * `text-body-sm` (tamaño) como un color y lo descartaría al combinarlo con
 * `text-on-surface`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'headline-sm', 'headline-lg', 'headline-xl', 'body-sm', 'body-md',
        'label-sm', 'label-md', 'code-sm', 'code-md',
      ],
    },
  },
})

/**
 * Une clases condicionales y resuelve conflictos de Tailwind: la última gana
 * (`cn('px-4', 'px-2')` → `px-2`). Es el `cn` que espera shadcn/ui.
 */
export function cn(...clases: ClassValue[]) {
  return twMerge(clsx(clases))
}
