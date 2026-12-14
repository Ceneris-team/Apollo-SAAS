import { ScanFace } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'
import { CargaIdentidad } from './CargaIdentidad'
import { PerfilPanel } from './PerfilPanel'
import { mensajePerfil, perfilApi, type Consentimiento } from './perfilApi'

export function ConsentimientoBiometrico() {
  const [aviso, setAviso] = useState<Consentimiento | null>(null)
  const [acepto, setAcepto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    const control = new AbortController()
    perfilApi
      .consentimiento(control.signal)
      .then(setAviso)
      .catch((causa: unknown) => {
        if (!control.signal.aborted) setError(mensajePerfil(causa))
      })
    return () => control.abort()
  }, [intento])

  async function confirmar() {
    if (!aviso || !acepto || guardando) return
    setGuardando(true)
    try {
      setAviso(await perfilApi.aceptarConsentimiento(aviso.version))
    } catch (causa) {
      setAcepto(false)
      setAviso(null)
      setError(mensajePerfil(causa))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <PerfilPanel
      titulo="Verificar identidad"
      icono={ScanFace}
      descripcion={
        aviso?.aceptadoEn
          ? 'Documento de identidad y selfie'
          : 'Consentimiento para el uso de datos biométricos'
      }
    >
      <div className="grid justify-items-start gap-4 text-sm">
        {error ? (
          <>
            <Alerta>{error}</Alerta>
            <Button
              type="button"
              variante="outline"
              onClick={() => {
                setError('')
                setIntento((valor) => valor + 1)
              }}
            >
              Volver a consultar
            </Button>
          </>
        ) : !aviso ? (
          <p role="status">Consultando consentimiento…</p>
        ) : aviso.aceptadoEn ? (
          <>
            <details className="text-muted-foreground">
              <summary className="cursor-pointer">
                Consentimiento registrado el{' '}
                <time dateTime={aviso.aceptadoEn}>
                  {new Date(aviso.aceptadoEn).toLocaleString()}
                </time>
              </summary>
              <p className="mt-2">{aviso.texto}</p>
            </details>
            {aviso.envio ? (
              <div role="status" className="w-full rounded-ds-control bg-accent p-4">
                <p className="font-semibold">Fotos recibidas</p>
                {aviso.envio.estado === 'PENDIENTE' && (
                  <p className="mt-1">Tu verificación de identidad está pendiente de revisión.</p>
                )}
              </div>
            ) : (
              <CargaIdentidad alEnviar={setAviso} />
            )}
          </>
        ) : (
          <>
            <p>Para subir tus fotos, primero debes aceptar este consentimiento.</p>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0"
                checked={acepto}
                disabled={guardando}
                onChange={(event) => setAcepto(event.target.checked)}
              />
              {aviso.texto}
            </label>
            <Button
              type="button"
              disabled={!acepto || guardando}
              cargando={guardando}
              onClick={confirmar}
            >
              Registrar consentimiento
            </Button>
          </>
        )}
      </div>
    </PerfilPanel>
  )
}
