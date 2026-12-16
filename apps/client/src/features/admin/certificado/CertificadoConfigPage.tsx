import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_FIRMAS_CERTIFICADO } from '@apollo/schemas'
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  ImageUp,
  Info,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button, IconButton } from '../../../shared/components/ui/Button'
import { DataPanel, PageHeader } from '../../../shared/components/ui/DataDisplay'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { abrirEnAplicacion } from '../../../shared/lib/navegacion'
import { notify } from '../../../shared/lib/toast'
import {
  guardarFirmantes,
  listarFirmantes,
  subirFirma,
  urlFirma,
  vistaPrevia,
  type Firmante,
} from './certificadoApi'

const FIRMA_MAX_BYTES = 1024 * 1024

type Fila = Firmante & { clave: string }

let siguiente = 0
const conClave = (firmante: Firmante): Fila => ({ ...firmante, clave: `f${siguiente++}` })
const sinClave = ({ nombre, cargo, imagenSha256 }: Fila): Firmante => ({
  nombre: nombre.trim(),
  cargo: cargo?.trim() || null,
  imagenSha256,
})

function errorNombre(nombre: string) {
  const limpio = nombre.trim()
  if (!limpio) return 'Escribe el nombre de quien firma.'
  if (limpio.length < 3) return 'El nombre debe tener al menos 3 caracteres.'
  return null
}

/**
 * HU-57 (APO-262): quién firma los certificados de la empresa y cómo se ven.
 * El logo y los colores vienen de la empresa (HT-08); aquí solo los firmantes.
 */
export function CertificadoConfigPage() {
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [guardadas, setGuardadas] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [intentoGuardar, setIntentoGuardar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const [previa, setPrevia] = useState<string | null>(null)
  const [cargandoPrevia, setCargandoPrevia] = useState(false)
  const [errorPrevia, setErrorPrevia] = useState<string | null>(null)
  const archivos = useRef<Record<string, HTMLInputElement | null>>({})

  const cargarPrevia = useCallback(async () => {
    setCargandoPrevia(true)
    setErrorPrevia(null)
    try {
      const url = await vistaPrevia()
      setPrevia((anterior) => {
        if (anterior) URL.revokeObjectURL(anterior)
        return url
      })
    } catch (e) {
      setErrorPrevia(e instanceof Error ? e.message : 'No se pudo generar la vista previa.')
    } finally {
      setCargandoPrevia(false)
    }
  }, [])

  useEffect(() => {
    let vigente = true
    void listarFirmantes()
      .then(({ firmantes }) => {
        if (!vigente) return
        setFilas(firmantes.map(conClave))
        setGuardadas(JSON.stringify(firmantes.map(conClave).map(sinClave)))
      })
      .catch((e) => {
        if (vigente) {
          setError(e instanceof Error ? e.message : 'No se pudieron cargar los firmantes.')
        }
      })
    void cargarPrevia()
    return () => {
      vigente = false
    }
  }, [cargarPrevia])

  useEffect(
    () => () => {
      if (previa) URL.revokeObjectURL(previa)
    },
    [previa],
  )

  const cambiar = (clave: string, cambio: Partial<Firmante>) =>
    setFilas((lista) => lista?.map((f) => (f.clave === clave ? { ...f, ...cambio } : f)) ?? lista)

  const mover = (indice: number, paso: -1 | 1) =>
    setFilas((lista) => {
      if (!lista) return lista
      const copia = [...lista]
      const [fila] = copia.splice(indice, 1)
      copia.splice(indice + paso, 0, fila)
      return copia
    })

  async function elegirImagen(clave: string, archivo: File | undefined) {
    if (!archivo) return
    if (!['image/png', 'image/jpeg'].includes(archivo.type)) {
      notify.error('Formato no admitido', { message: 'La firma debe ser una imagen PNG o JPG.' })
      return
    }
    if (archivo.size > FIRMA_MAX_BYTES) {
      notify.error('Imagen muy pesada', { message: 'La imagen de la firma no puede superar 1 MB.' })
      return
    }
    setSubiendo(clave)
    try {
      const { sha256 } = await subirFirma(archivo)
      cambiar(clave, { imagenSha256: sha256 })
    } catch (e) {
      notify.error('No se pudo subir la firma', {
        message: e instanceof Error ? e.message : 'Inténtalo de nuevo.',
      })
    } finally {
      setSubiendo(null)
    }
  }

  const actuales = filas ? JSON.stringify(filas.map(sinClave)) : ''
  const hayCambios = !!filas && actuales !== guardadas
  const errores = filas?.map((f) => errorNombre(f.nombre)) ?? []

  async function guardar() {
    if (!filas) return
    setIntentoGuardar(true)
    if (errores.some(Boolean)) return
    setGuardando(true)
    setError(null)
    try {
      const { firmantes } = await guardarFirmantes(filas.map(sinClave))
      setFilas(firmantes.map(conClave))
      setGuardadas(JSON.stringify(firmantes.map(conClave).map(sinClave)))
      setIntentoGuardar(false)
      notify.success('Firmantes guardados', 'Los próximos certificados saldrán con estas firmas.')
      void cargarPrevia()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron guardar los firmantes.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Certificado">
      <PageHeader
        titulo="Certificado"
        descripcion="Configura las firmas predeterminadas de la empresa. Se usan en los cursos que no tienen firmas propias."
        accion={
          <Button asChild variante="outline">
            <a href="/admin/firmas" onClick={abrirEnAplicacion}>
              Catálogo de firmantes
            </a>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <DataPanel
          titulo="Firmantes predeterminados"
          contador={filas ? `${filas.length} de ${MAX_FIRMAS_CERTIFICADO}` : undefined}
          pie={
            <>
              <p className="text-[12px] text-ds-text-secondary">
                {hayCambios ? 'Tienes cambios sin guardar.' : 'Sin cambios pendientes.'}
              </p>
              <div className="flex gap-2.5">
                {hayCambios && (
                  <Button
                    variante="ghost"
                    disabled={guardando}
                    onClick={() => {
                      setFilas((JSON.parse(guardadas) as Firmante[]).map(conClave))
                      setIntentoGuardar(false)
                    }}
                  >
                    Descartar
                  </Button>
                )}
                <Button
                  onClick={() => void guardar()}
                  cargando={guardando}
                  disabled={!hayCambios || !!subiendo}
                >
                  Guardar cambios
                </Button>
              </div>
            </>
          }
        >
          <div className="flex flex-col gap-4 px-6 pb-6 pt-4">
            {error && <Alerta>{error}</Alerta>}
            <p className="flex gap-2 rounded-ds-control bg-ds-accent/5 px-3 py-2.5 text-[13px] text-ds-text-secondary">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-ds-accent" />
              Los certificados ya emitidos no cambian: conservan las firmas con las que se
              emitieron.
            </p>

            {filas === null && !error && (
              <p role="status" className="text-[13px] text-ds-text-secondary">
                Cargando firmantes…
              </p>
            )}

            {filas?.length === 0 && (
              <p className="rounded-ds-control border border-dashed border-ds-border px-4 py-6 text-center text-[13px] text-ds-text-secondary">
                Aún no hay firmantes. Sin firmantes, el certificado lleva la razón social de tu
                empresa como firma institucional.
              </p>
            )}

            {filas?.map((fila, i) => {
              const errorFila = intentoGuardar ? errores[i] : null
              return (
                <fieldset
                  key={fila.clave}
                  className="rounded-ds-card border border-ds-border p-4"
                  aria-label={`Firmante ${i + 1}`}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <legend className="text-[13px] font-semibold text-ds-text">
                      Firmante {i + 1}
                    </legend>
                    <div className="flex gap-1">
                      <IconButton
                        tamano="sm"
                        etiqueta="Subir"
                        disabled={i === 0}
                        onClick={() => mover(i, -1)}
                      >
                        <ArrowUp aria-hidden />
                      </IconButton>
                      <IconButton
                        tamano="sm"
                        etiqueta="Bajar"
                        disabled={i === filas.length - 1}
                        onClick={() => mover(i, 1)}
                      >
                        <ArrowDown aria-hidden />
                      </IconButton>
                      <IconButton
                        tamano="sm"
                        etiqueta={`Quitar firmante ${i + 1}`}
                        onClick={() =>
                          setFilas((lista) => lista?.filter((f) => f.clave !== fila.clave) ?? lista)
                        }
                      >
                        <Trash2 aria-hidden />
                      </IconButton>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field id={`${fila.clave}-nombre`} label="Nombre" error={errorFila}>
                      <input
                        id={`${fila.clave}-nombre`}
                        className={claseControl}
                        value={fila.nombre}
                        maxLength={120}
                        autoComplete="off"
                        placeholder="Ej.: Ing. Carlos Rojas Díaz"
                        onChange={(e) => cambiar(fila.clave, { nombre: e.target.value })}
                      />
                    </Field>
                    <Field id={`${fila.clave}-cargo`} label="Cargo (opcional)">
                      <input
                        id={`${fila.clave}-cargo`}
                        className={claseControl}
                        value={fila.cargo ?? ''}
                        maxLength={120}
                        autoComplete="off"
                        placeholder="Ej.: Gerente de Seguridad"
                        onChange={(e) => cambiar(fila.clave, { cargo: e.target.value })}
                      />
                    </Field>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <div className="flex h-16 w-44 items-center justify-center rounded-ds-control border border-ds-border bg-white">
                      {fila.imagenSha256 ? (
                        <img
                          src={urlFirma(fila.imagenSha256)}
                          alt={`Firma de ${fila.nombre || `firmante ${i + 1}`}`}
                          className="max-h-14 max-w-40 object-contain"
                        />
                      ) : (
                        <span className="text-[12px] text-ds-text-secondary">Sin imagen</span>
                      )}
                    </div>
                    <input
                      ref={(el) => {
                        archivos.current[fila.clave] = el
                      }}
                      type="file"
                      accept="image/png,image/jpeg"
                      className="sr-only"
                      tabIndex={-1}
                      aria-label={`Imagen de la firma ${i + 1}`}
                      onChange={(e) => {
                        void elegirImagen(fila.clave, e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                    <div className="flex flex-col gap-1.5">
                      <Button
                        variante="outline"
                        cargando={subiendo === fila.clave}
                        disabled={!!subiendo && subiendo !== fila.clave}
                        onClick={() => archivos.current[fila.clave]?.click()}
                      >
                        <ImageUp aria-hidden />
                        {fila.imagenSha256 ? 'Cambiar firma' : 'Subir firma'}
                      </Button>
                      {fila.imagenSha256 && (
                        <Button
                          variante="ghost"
                          onClick={() => cambiar(fila.clave, { imagenSha256: null })}
                        >
                          <X aria-hidden />
                          Quitar imagen
                        </Button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-[12px] text-ds-text-secondary">
                    PNG o JPG de hasta 1 MB, de preferencia con fondo blanco o transparente.
                  </p>
                </fieldset>
              )
            })}

            {filas && (
              <Button
                variante="outline"
                className="self-start"
                disabled={guardando || filas.length >= MAX_FIRMAS_CERTIFICADO}
                onClick={() =>
                  setFilas((lista) =>
                    lista && lista.length < MAX_FIRMAS_CERTIFICADO
                      ? [...lista, conClave({ nombre: '', cargo: null, imagenSha256: null })]
                      : lista,
                  )
                }
              >
                <Plus aria-hidden />
                Agregar firmante
              </Button>
            )}
          </div>
        </DataPanel>

        <DataPanel
          titulo="Vista previa"
          contador="Con los firmantes guardados y datos de ejemplo"
          pie={
            <>
              <Button
                variante="ghost"
                cargando={cargandoPrevia}
                onClick={() => void cargarPrevia()}
              >
                <RefreshCw aria-hidden />
                Actualizar
              </Button>
              {previa && (
                <a
                  href={previa}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ds-accent underline"
                >
                  <ExternalLink aria-hidden className="size-4" />
                  Abrir en otra pestaña
                </a>
              )}
            </>
          }
        >
          <div className="px-6 pb-6 pt-4">
            {errorPrevia && <Alerta>{errorPrevia}</Alerta>}
            {previa ? (
              <iframe
                title="Vista previa del certificado"
                src={`${previa}#toolbar=0&navpanes=0&view=Fit`}
                className="aspect-[1.414] w-full rounded-ds-control border border-ds-border bg-white"
              />
            ) : (
              !errorPrevia && (
                <p role="status" className="text-[13px] text-ds-text-secondary">
                  Generando vista previa…
                </p>
              )
            )}
          </div>
        </DataPanel>
      </div>
    </AdminLayout>
  )
}
