import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from '../../../shared/components/ui/Modal'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { materialApi } from '../../admin/capacitaciones/subidaMaterial'

/** HU-18 detalle 1: 5 GB por defecto y como máximo configurable (GB decimal). */
const MAX_ARCHIVO_BYTES = 5_000_000_000

export function LimiteMaterialModal({
  empresaId,
  nombre,
  onCerrar,
}: {
  empresaId: string
  nombre: string
  onCerrar: () => void
}) {
  const [valor, setValor] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const url = `/api/empresas/${empresaId}/limite-material`
  useEffect(() => {
    let activo = true
    materialApi<{ maxArchivoBytes: number }>(url)
      .then((r) => {
        if (activo) setValor(String(r.maxArchivoBytes / 1_000_000))
      })
      .catch((e) => {
        if (activo) setError(e instanceof Error ? e.message : 'No se pudo cargar el límite.')
      })
      .finally(() => {
        if (activo) setCargando(false)
      })
    return () => {
      activo = false
    }
  }, [url])
  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (guardando || cargando) return
    const bytes = Number(valor) * 1_000_000
    if (!valor.trim() || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > MAX_ARCHIVO_BYTES) {
      setError('Ingresa un límite mayor que cero y de hasta 5000 MB (5 GB).')
      return
    }
    setGuardando(true)
    setError('')
    try {
      await materialApi(url, 'PATCH', { maxArchivoBytes: bytes })
      onCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el límite.')
    } finally {
      setGuardando(false)
    }
  }
  return (
    <Modal
      abierto
      titulo="Límite de archivos"
      subtitulo={nombre}
      onCerrar={() => {
        if (!guardando) onCerrar()
      }}
      cierreLigero={!guardando}
    >
      <form onSubmit={guardar} className="space-y-4">
        {error && <Alerta>{error}</Alerta>}
        <Field
          id="max-archivo"
          label="Tamaño máximo por archivo (MB)"
          ayuda="1000 MB equivalen a 1 GB; el máximo es 5000 MB (5 GB). El límite se aplica a nuevas cargas; no elimina archivos existentes."
        >
          <input
            id="max-archivo"
            className={claseControl}
            type="number"
            min="0.000001"
            max="5000"
            step="any"
            required
            value={valor}
            disabled={cargando || guardando}
            onChange={(e) => setValor(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-3">
          <Button variante="secondary" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" cargando={guardando} disabled={cargando}>
            Guardar límite
          </Button>
        </div>
      </form>
    </Modal>
  )
}
