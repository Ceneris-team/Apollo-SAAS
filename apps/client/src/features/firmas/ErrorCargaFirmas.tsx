import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'

export function ErrorCargaFirmas({
  error,
  cargando,
  reintentar,
  hayDatos,
}: {
  error: Error
  cargando: boolean
  reintentar: () => void
  hayDatos?: boolean
}) {
  return (
    <div className="grid justify-items-start gap-2">
      <Alerta>
        {error.message}
        {hayDatos && ' Se muestran los últimos datos cargados.'}
      </Alerta>
      <Button variante="outline" cargando={cargando} onClick={reintentar}>
        Reintentar
      </Button>
    </div>
  )
}
