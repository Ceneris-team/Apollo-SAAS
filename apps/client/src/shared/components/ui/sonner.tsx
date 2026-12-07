import { Toaster as Sonner } from 'sonner'
import { useModoTema } from '../../lib/modoTema'

type ToasterProps = React.ComponentProps<typeof Sonner>

export function Toaster({ ...props }: ToasterProps) {
  const { resuelto } = useModoTema()
  return (
    <Sonner
      theme={resuelto}
      className="toaster group"
      toastOptions={{
        classNames: {
          // v2 (prototipo): pastilla marina con texto blanco.
          toast:
            'group toast group-[.toaster]:!rounded-full group-[.toaster]:!border-0 group-[.toaster]:!bg-strong group-[.toaster]:!text-white group-[.toaster]:!shadow-ds-menu group-[.toaster]:!font-sans group-[.toaster]:!px-5',
          description: 'group-[.toast]:!text-strong-muted',
          actionButton:
            'group-[.toast]:!rounded-full group-[.toast]:!bg-white/15 group-[.toast]:!text-white',
          cancelButton:
            'group-[.toast]:!rounded-full group-[.toast]:!bg-white/10 group-[.toast]:!text-strong-muted',
        },
      }}
      {...props}
    />
  )
}
