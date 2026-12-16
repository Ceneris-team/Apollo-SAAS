import { useEffect, useState, type ComponentProps } from 'react'
import { RUTA_PERFIL } from '../../shared/lib/sesion'
import { perfilApi } from '../perfil/perfilApi'

export function EnlaceIdentidadCertificado(props: Omit<ComponentProps<'a'>, 'href' | 'children'>) {
  const [enRevision, setEnRevision] = useState<boolean | null>(null)

  useEffect(() => {
    const control = new AbortController()
    void perfilApi.consentimiento(control.signal).then(
      ({ envio }) => {
        if (!control.signal.aborted) {
          setEnRevision(envio?.estado === 'PENDIENTE' && !envio.requiereNuevoEnvio)
        }
      },
      () => {},
    )
    return () => control.abort()
  }, [])

  return (
    <a {...props} href={`${RUTA_PERFIL}#seguridad`}>
      {enRevision === null
        ? 'Consultar estado de identidad'
        : enRevision
          ? 'Ver estado de identidad (en revisión)'
          : 'Verificar identidad'}
    </a>
  )
}
