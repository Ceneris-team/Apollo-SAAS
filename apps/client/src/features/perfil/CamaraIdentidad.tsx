import { Camera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'

interface Props {
  titulo: string
  frontal: boolean
  alCapturar: (foto: File) => void
  cerrar: () => void
}

export function CamaraIdentidad({ titulo, frontal, alCapturar, cerrar }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [lista, setLista] = useState(false)
  const [error, setError] = useState('')
  const [capturando, setCapturando] = useState(false)

  useEffect(() => {
    const modal = dialogo.current!
    const visor = video.current!
    let activa = true
    let flujo: MediaStream | undefined
    modal.showModal()

    async function abrir() {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: frontal ? 'user' : 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        })
        if (!activa) {
          flujo.getTracks().forEach((pista) => pista.stop())
          return
        }
        visor.srcObject = flujo
        await visor.play()
      } catch {
        if (activa)
          setError(
            'No pudimos abrir la cámara. Revisa los permisos del navegador o cierra esta ventana y elige un archivo.',
          )
      }
    }
    void abrir()
    return () => {
      activa = false
      flujo?.getTracks().forEach((pista) => pista.stop())
      visor.srcObject = null
      modal.close()
    }
  }, [frontal])

  function capturar() {
    const visor = video.current
    if (!visor || !lista || capturando) return
    const canvas = document.createElement('canvas')
    canvas.width = visor.videoWidth
    canvas.height = visor.videoHeight
    const contexto = canvas.getContext('2d')
    if (!contexto || !canvas.width || !canvas.height) {
      setError('No se pudo tomar la foto. Vuelve a abrir la cámara.')
      return
    }
    setCapturando(true)
    contexto.drawImage(visor, 0, 0)
    canvas.toBlob(
      (blob) => {
        if (!dialogo.current?.open) return
        if (!blob) {
          setError('No se pudo guardar la foto. Vuelve a abrir la cámara.')
          setCapturando(false)
          return
        }
        alCapturar(new File([blob], 'captura.jpg', { type: 'image/jpeg' }))
      },
      'image/jpeg',
      0.94,
    )
  }

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-camara"
      onCancel={cerrar}
      className="ds-app m-auto w-[min(94vw,38rem)] rounded-ds-card bg-card p-5 text-foreground backdrop:bg-black/60"
    >
      <h3 id="titulo-camara" className="mb-4 text-lg font-semibold">
        {titulo}
      </h3>
      {!lista && !error && <p role="status">Abriendo cámara…</p>}
      <video
        ref={video}
        playsInline
        muted
        onCanPlay={() => setLista(true)}
        className={
          error || !lista
            ? 'hidden'
            : 'max-h-[60dvh] w-full rounded-ds-control bg-black object-contain'
        }
      />
      {error && <Alerta>{error}</Alerta>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variante="outline" onClick={cerrar}>
          Cancelar
        </Button>
        {!error && (
          <Button onClick={capturar} disabled={!lista || capturando}>
            <Camera aria-hidden />
            Tomar foto
          </Button>
        )}
      </div>
    </dialog>
  )
}
