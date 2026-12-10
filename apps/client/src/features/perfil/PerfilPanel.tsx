import type { ReactNode } from 'react'
import { Info, Network, Save, type LucideIcon } from 'lucide-react'
import { Button } from '../../shared/components/ui/Button'
import { cn } from '../../shared/lib/cn'
import { NOMBRE_ROL } from '../../shared/lib/sesion'
import type { Perfil } from './perfilApi'

export function PerfilPanel({
  titulo,
  icono: Icono,
  descripcion,
  accion,
  children,
  className,
}: {
  titulo: string
  icono: LucideIcon
  descripcion?: string
  accion?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('min-w-0 rounded-ds-card bg-card p-5 sm:p-6', className)}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-ds-control bg-accent text-accent-strong">
            <Icono aria-hidden className="size-[18px]" />
          </span>
          <div className="self-center">
            <h2 className="text-[17px] font-semibold text-foreground">{titulo}</h2>
            {descripcion && <p className="mt-0.5 text-sm text-muted-foreground">{descripcion}</p>}
          </div>
        </div>
        {accion}
      </div>
      {children}
    </section>
  )
}

export function PerfilIdentidad({ rol }: { rol: Perfil['rol'] }) {
  return (
    <section className="apollo-destacada overflow-hidden rounded-ds-card p-5 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2 text-[12px] font-semibold uppercase tracking-[.04em] text-strong-muted">
        Entorno Apollo <Network aria-hidden className="size-[18px]" />
      </div>
      <h2 className="text-base font-semibold">Gestión Central de Identidad</h2>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-ds-control bg-white/10 p-3 text-[13px]">
        <span className="text-strong-muted">Rol</span>
        <span className="font-semibold">{NOMBRE_ROL[rol]}</span>
      </div>
    </section>
  )
}

export function PerfilAviso({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-3 rounded-ds-control bg-accent px-4 py-3 text-sm text-foreground">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-strong" />
      <span>{children}</span>
    </p>
  )
}

export function PerfilAcciones({
  etiqueta,
  ocupado,
  bloqueado,
  descartar,
}: {
  etiqueta: string
  ocupado: boolean
  bloqueado: boolean
  descartar: () => void
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variante="outline" disabled={ocupado || bloqueado} onClick={descartar}>
        Descartar cambios
      </Button>
      <Button type="submit" cargando={ocupado} disabled={bloqueado}>
        {!ocupado && <Save aria-hidden />}
        {etiqueta}
      </Button>
    </div>
  )
}
