import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'headline-sm',
        'headline-lg',
        'headline-xl',
        'body-sm',
        'body-md',
        'label-sm',
        'label-md',
        'code-sm',
        'code-md',
      ],
    },
  },
})

export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes))
}
