import { Camera, CreditCard, IdCard, ScanFace, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'
import { CamaraIdentidad } from './CamaraIdentidad'
import { mensajePerfil, perfilApi, type Consentimiento, type FotosIdentidad } from './perfilApi'

const campos = [
  {
    id: 'anverso',
    titulo: 'Anverso del documento',
    ayuda: 'Incluye las cuatro esquinas de la cara frontal.',
    Icono: IdCard,
  },
  {
    id: 'reverso',
    titulo: 'Reverso del documento',
    ayuda: 'Evita reflejos y comprueba que el texto se lea.',
    Icono: CreditCard,
  },
  {
    id: 'selfie',
    titulo: 'Selfie',
    ayuda: 'Mira de frente, con buena luz y el rostro descubierto.',
    Icono: ScanFace,
  },
] as const
const formatos = ['image/jpeg', 'image/png', 'image/webp']
const limite = 10 * 1024 * 1024

function CampoFoto({
  campo,
  foto,
  cambiar,
}: {
  campo: (typeof campos)[number]
  foto?: File
  cambiar: (foto?: File) => void
}) {
  const { id, titulo, ayuda, Icono } = campo
  const entrada = useRef<HTMLInputElement>(null)
  const imagen = useRef<HTMLImageElement>(null)
  const [origenCamara, setOrigenCamara] = useState<HTMLButtonElement | null>(null)
  const [error, setError] = useState('')

  // Solo devolver el foco si esta cámara llegó a abrirse.
  useEffect(() => {
    if (origenCamara) return () => origenCamara.focus()
  }, [origenCamara])

  useEffect(() => {
    if (!foto || !imagen.current) return
    const url = URL.createObjectURL(foto)
    imagen.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [foto])

  function seleccionar(archivo?: File) {
    setOrigenCamara(null)
    let aviso = ''
    if (archivo && archivo.size > limite)
      aviso = 'La foto supera los 10 MB. Elige otra de menor tamaño.'
    else if (archivo && (!archivo.size || !formatos.includes(archivo.type)))
      aviso = 'Elige una imagen JPG, PNG o WebP válida.'
    setError(aviso)
    cambiar(aviso ? undefined : archivo)
  }

  return (
    <div
      role="group"
      aria-labelledby={'titulo-' + id}
      className="grid gap-3 rounded-ds-control border border-input p-4"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-muted-foreground">
          {foto ? (
            <img
              ref={imagen}
              alt={'Vista previa de ' + titulo}
              className="size-full object-contain"
              onError={() => {
                setError('No se pudo leer la imagen. Elige otra foto.')
                cambiar()
              }}
            />
          ) : (
            <Icono className="size-7" aria-hidden />
          )}
        </div>
        <div>
          <h3 id={'titulo-' + id} className="font-semibold">
            {titulo}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{ayuda}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={entrada}
          type="file"
          name={id}
          aria-label={titulo}
          hidden
          accept={formatos.join(',')}
          onChange={(event) => {
            const archivo = event.target.files?.[0]
            event.target.value = ''
            if (archivo) seleccionar(archivo)
          }}
        />
        <Button
          variante="outline"
          className="px-3"
          onClick={(event) => setOrigenCamara(event.currentTarget)}
        >
          <Camera aria-hidden />
          {foto ? 'Repetir foto' : 'Usar cámara'}
        </Button>
        <Button variante="secondary" className="px-3" onClick={() => entrada.current?.click()}>
          <Upload aria-hidden />
          {foto ? 'Cambiar archivo' : 'Elegir archivo'}
        </Button>
        {foto && (
          <Button
            variante="ghost"
            className="px-3"
            onClick={() => seleccionar()}
            aria-label={'Quitar ' + titulo}
          >
            <Trash2 aria-hidden />
            Quitar
          </Button>
        )}
      </div>
      {error && <Alerta>{error}</Alerta>}
      {origenCamara && (
        <CamaraIdentidad
          titulo={titulo}
          frontal={id === 'selfie'}
          alCapturar={seleccionar}
          cerrar={() => setOrigenCamara(null)}
        />
      )}
    </div>
  )
}

export function CargaIdentidad({
  alEnviar,
  reenvio,
}: {
  alEnviar: (aviso: Consentimiento) => void
  reenvio: boolean
}) {
  const [fotos, setFotos] = useState<Partial<FotosIdentidad>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const total = campos.filter(({ id }) => fotos[id]).length

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { anverso, reverso, selfie } = fotos
    if (enviando || !anverso || !reverso || !selfie) return
    setEnviando(true)
    setError('')
    try {
      alEnviar(await perfilApi.enviarIdentidad({ anverso, reverso, selfie }))
    } catch (causa) {
      setError(mensajePerfil(causa))
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="grid w-full min-w-0 gap-4">
      <p>Usa la cámara o elige tus fotos. Se admiten JPG, PNG y WebP de hasta 10 MB cada una.</p>
      <fieldset disabled={enviando} className="grid min-w-0 gap-3">
        <legend className="sr-only">Fotos para verificar tu identidad</legend>
        {campos.map((campo) => (
          <CampoFoto
            key={campo.id}
            campo={campo}
            foto={fotos[campo.id]}
            cambiar={(foto) => {
              setError('')
              setFotos((actual) => ({ ...actual, [campo.id]: foto }))
            }}
          />
        ))}
      </fieldset>
      {error && <Alerta>{error}</Alerta>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-muted-foreground">
          {total} de 3 fotos seleccionadas
        </p>
        <Button type="submit" cargando={enviando} disabled={total !== 3 || enviando}>
          {enviando ? 'Enviando…' : reenvio ? 'Reenviar fotos' : 'Enviar fotos'}
        </Button>
      </div>
    </form>
  )
}
