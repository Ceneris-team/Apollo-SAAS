import { limpiarMotivoRechazoIdentidad } from '@apollo/schemas'
import { CircleAlert, CircleCheck, Clock3 } from 'lucide-react'
import { cn } from '../../shared/lib/cn'
import { fechaPerfil, type EnvioIdentidad, type RegionPerfil } from './perfilApi'

const estados = {
  PENDIENTE: {
    titulo: 'Pendiente de revisión',
    icono: Clock3,
    estilo: 'bg-accent text-accent-strong',
  },
  APROBADA: {
    titulo: 'Verificación aprobada',
    icono: CircleCheck,
    estilo: 'bg-success-subtle text-success',
  },
  RECHAZADA: {
    titulo: 'Verificación rechazada',
    icono: CircleAlert,
    estilo: 'bg-ds-danger-bg text-ds-danger',
  },
}

export function EstadoIdentidad({
  envio,
  region,
}: {
  envio: EnvioIdentidad
  region: RegionPerfil
}) {
  const {
    titulo,
    icono: Icono,
    estilo,
  } = envio.requiereNuevoEnvio
    ? { ...estados.PENDIENTE, titulo: 'Se requiere una nueva verificación' }
    : estados[envio.estado]
  return (
    <div role="status" className="grid w-full min-w-0 gap-2">
      <div
        className={cn('flex items-center gap-2 rounded-ds-control px-4 py-3 font-semibold', estilo)}
      >
        <Icono aria-hidden className="size-5 shrink-0" />
        {titulo}
      </div>
      <p className="text-muted-foreground">
        Último envío: <time dateTime={envio.enviadoEn}>{fechaPerfil(envio.enviadoEn, region)}</time>
      </p>
      {envio.requiereNuevoEnvio && (
        <p>Vuelve a enviar el documento y una selfie para verificar tus datos actuales.</p>
      )}
      {envio.estado === 'RECHAZADA' && (
        <>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
            <strong>Motivo del rechazo: </strong>
            {limpiarMotivoRechazoIdentidad(envio.motivoRechazo) ||
              'No se registró un motivo para este envío.'}
          </p>
          <p>Para solicitar otra revisión, vuelve a enviar el anverso, el reverso y una selfie.</p>
        </>
      )}
    </div>
  )
}
