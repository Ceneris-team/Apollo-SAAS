import { useRef, useState, type ChangeEvent } from 'react'
import { AlertTriangle, Check, Download, FileSpreadsheet, KeyRound, Upload } from 'lucide-react'
import type { ResultadoCargaDto } from '@apollo/shared/src/dtos/carga-usuarios.dto'
import { Button } from '../../../shared/components/ui/Button'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta } from '../../../shared/components/ui/Field'
import { Modal } from '../../../shared/components/ui/Modal'
import { cargarUsuariosExcel, descargarPlantillaUsuarios } from './usuariosApi'

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function base64ABlob(base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

function Resumen({ resultado, onCerrar }: { resultado: ResultadoCargaDto; onCerrar: () => void }) {
  const [claveVisible, setClaveVisible] = useState(true)
  const [descargado, setDescargado] = useState(false)
  const [confirmarCierre, setConfirmarCierre] = useState(false)
  // La clave y el Excel de contraseñas no se guardan: cerrar sin ellos es irreversible.
  const pedirCierre = () => (resultado.contrasenas ? setConfirmarCierre(true) : onCerrar())
  return (
    <>
      <Modal
        abierto
        onCerrar={pedirCierre}
        titulo="Carga terminada"
        ancho={520}
        cierreLigero={false}
        mostrarCerrar={false}
        icono={
          <span className="flex size-12 items-center justify-center rounded-full bg-ds-active-bg text-ds-active">
            <Check aria-hidden className="size-6" />
          </span>
        }
        footer={
          <Button bloque onClick={pedirCierre}>
            Entendido
          </Button>
        }
      >
        <div className="flex flex-col gap-4 pb-3">
          <p className="text-[14px] text-ds-text-secondary">
            Se procesaron {resultado.totalFilas.toLocaleString('es-PE')} filas del archivo.
          </p>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-ds-card bg-ds-active-bg p-3">
              <p className="text-[12px] text-ds-text-secondary">Creados</p>
              <p className="mt-1 text-[22px] font-semibold text-ds-active">{resultado.creados}</p>
            </div>
            <div className="rounded-ds-card bg-ds-input p-3">
              <p className="text-[12px] text-ds-text-secondary">Omitidos</p>
              <p className="mt-1 text-[22px] font-semibold">{resultado.omitidos}</p>
            </div>
            <div className="rounded-ds-card bg-ds-danger-bg p-3">
              <p className="text-[12px] text-ds-text-secondary">Con error</p>
              <p className="mt-1 text-[22px] font-semibold text-ds-danger">{resultado.conError}</p>
            </div>
          </div>
          {resultado.reporte && (
            <Button
              variante="outline"
              onClick={() =>
                descargar(base64ABlob(resultado.reporte!), 'reporte-carga-usuarios.xlsx')
              }
            >
              <Download aria-hidden />
              Descargar reporte de errores
            </Button>
          )}
          {resultado.contrasenas && (
            <div className="rounded-ds-card border border-ds-border bg-ds-input p-4">
              <div className="flex gap-3">
                <KeyRound aria-hidden className="mt-0.5 size-5 shrink-0 text-ds-primary" />
                <div>
                  <p className="font-medium">Contraseñas temporales</p>
                  <p className="mt-1 text-[13px] text-ds-text-secondary">
                    Descarga el Excel protegido y guarda la clave para abrirlo.
                  </p>
                </div>
              </div>
              <div
                role="note"
                className="mt-3 flex gap-2.5 rounded-ds-control border border-ds-warning/30 bg-ds-warning-bg px-3 py-2.5 text-[13px] text-ds-text"
              >
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-ds-warning" />
                <p>
                  <strong className="font-semibold">Solo se muestran una vez.</strong> Al cerrar
                  esta ventana ya no podrás ver la clave ni volver a descargar el Excel de
                  contraseñas.
                </p>
              </div>
              <code className="mt-3 block select-all break-all rounded-ds-control bg-ds-surface px-3 py-2 font-mono text-[15px] font-medium">
                {claveVisible ? resultado.contrasenas.clave : '•'.repeat(12)}
              </code>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variante="outline"
                  onClick={() => {
                    descargar(
                      base64ABlob(resultado.contrasenas!.archivo),
                      'contrasenas-temporales.xlsx',
                    )
                    setDescargado(true)
                  }}
                >
                  <Download aria-hidden />
                  Descargar contraseñas
                </Button>
                <Button variante="ghost" onClick={() => setClaveVisible((v) => !v)}>
                  {claveVisible ? 'Ocultar clave' : 'Mostrar clave'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        abierto={confirmarCierre}
        titulo="¿Cerrar la ventana?"
        textoConfirmar="Cerrar de todos modos"
        destructiva
        onCerrar={() => setConfirmarCierre(false)}
        onConfirmar={onCerrar}
      >
        <p>
          {descargado
            ? 'Después de cerrar no podrás volver a ver la clave ni descargar el Excel de contraseñas. Asegúrate de haber guardado la clave.'
            : 'Aún no has descargado el Excel de contraseñas. Si cierras ahora, no podrás volver a descargarlo ni ver la clave, y tendrás que restablecer la contraseña de cada usuario creado.'}
        </p>
      </ConfirmDialog>
    </>
  )
}

/** HU-09: guía para descargar plantilla, elegir Excel y mostrar el resultado. */
export function CargaUsuariosModal({
  onCerrar,
  onTerminar,
}: {
  onCerrar: () => void
  onTerminar: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [descargando, setDescargando] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoCargaDto | null>(null)

  async function plantilla() {
    setDescargando(true)
    setError(null)
    try {
      descargar(await descargarPlantillaUsuarios(), 'plantilla-usuarios.xlsx')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo descargar la plantilla')
    } finally {
      setDescargando(false)
    }
  }
  function cambiarArchivo(e: ChangeEvent<HTMLInputElement>) {
    const siguiente = e.target.files?.[0] ?? null
    setArchivo(siguiente)
    setError(null)
  }
  async function enviar() {
    if (!archivo) {
      setError('Selecciona un archivo Excel .xlsx')
      return
    }
    setCargando(true)
    setError(null)
    try {
      setResultado(await cargarUsuariosExcel(archivo))
      onTerminar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo procesar el archivo')
    } finally {
      setCargando(false)
    }
  }
  if (resultado) return <Resumen resultado={resultado} onCerrar={onCerrar} />
  return (
    <Modal
      abierto
      onCerrar={() => {
        if (!cargando) onCerrar()
      }}
      titulo="Cargar usuarios desde Excel"
      subtitulo="Carga hasta 5,000 trabajadores en un solo archivo."
      ancho={520}
      cierreLigero={!cargando}
      footer={
        <>
          <Button variante="secondary" bloque onClick={onCerrar} disabled={cargando}>
            Cancelar
          </Button>
          <Button bloque onClick={() => void enviar()} cargando={cargando}>
            <Upload aria-hidden />
            Procesar archivo
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-3">
        <section className="rounded-ds-card border border-ds-border bg-ds-bg p-4">
          <p className="font-medium">1. Descarga la plantilla</p>
          <p className="mt-1 text-[13px] text-ds-text-secondary">
            Incluye las columnas requeridas, una fila de ejemplo y las sedes, áreas y puestos
            disponibles.
          </p>
          <Button
            variante="outline"
            className="mt-3"
            onClick={() => void plantilla()}
            cargando={descargando}
          >
            <Download aria-hidden />
            Descargar plantilla
          </Button>
        </section>
        <section>
          <p className="font-medium">2. Sube el archivo completado</p>
          <p className="mt-1 text-[13px] text-ds-text-secondary">
            Solo se aceptan archivos .xlsx de hasta 5,000 filas. Las filas inválidas se omiten y
            recibirás un reporte.
          </p>
          <input
            ref={input}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={cambiarArchivo}
          />
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="mt-3 flex w-full items-center gap-3 rounded-ds-card border border-dashed border-ds-input-border bg-ds-input p-4 text-left hover:bg-ds-secondary"
          >
            <FileSpreadsheet aria-hidden className="size-7 text-ds-primary" />
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {archivo?.name ?? 'Seleccionar archivo Excel'}
              </span>
              <span className="mt-0.5 block text-[12px] text-ds-text-secondary">
                {archivo ? `${(archivo.size / 1024 / 1024).toFixed(2)} MB` : 'Formato .xlsx'}
              </span>
            </span>
          </button>
        </section>
        {error && <Alerta>{error}</Alerta>}
      </div>
    </Modal>
  )
}
