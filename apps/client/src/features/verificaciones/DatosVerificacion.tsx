import { CircleCheck, CircleX, Clock3 } from 'lucide-react'
import { Pastilla } from '../../shared/components/ui/DataDisplay'
import type { Solicitud } from './verificacionesApi'

const estados = {
  PENDIENTE: { etiqueta: 'Pendiente', tono: 'aviso', Icono: Clock3 },
  APROBADA: { etiqueta: 'Aprobada', tono: 'exito', Icono: CircleCheck },
  RECHAZADA: { etiqueta: 'Rechazada', tono: 'peligro', Icono: CircleX },
} as const

export function EstadoSolicitud({
  estado,
  requiereNuevoEnvio,
}: Pick<Solicitud, 'estado' | 'requiereNuevoEnvio'>) {
  if (requiereNuevoEnvio) {
    return (
      <Pastilla tono="aviso" icono={<Clock3 aria-hidden />}>
        Requiere nuevo envío
      </Pastilla>
    )
  }
  const { etiqueta, tono, Icono } = estados[estado]
  return (
    <Pastilla tono={tono} icono={<Icono aria-hidden />}>
      {etiqueta}
    </Pastilla>
  )
}

const formato = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' })
export function Fecha({ valor }: { valor: string }) {
  return <time dateTime={valor}>{formato.format(new Date(valor))}</time>
}

export function Documento({
  solicitud: { tipoDocumento, numeroDocumento },
}: {
  solicitud: Solicitud
}) {
  return [tipoDocumento, numeroDocumento].filter(Boolean).join(' ') || 'Sin documento registrado'
}
