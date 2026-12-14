import { Alerta } from '../../shared/components/ui/Field'
import { obtenerUsuarioSesion } from '../../shared/lib/sesion'
import { rutaBase } from '../admin/capacitaciones/capsulas'
import { VisorDiapositivas } from './VisorDiapositivas'

/**
 * HU-20: página del visor. Se carga aparte del resto de la app (code-split) para
 * que abrir una cápsula descargue lo mínimo en 4G.
 * La usan el creador y el administrador desde la vista previa y, desde DEF-16, el
 * trabajador desde «Mis capacitaciones» (la API solo le muestra lo que le toca).
 */
export function VisorDiapositivasPage({
  cursoId,
  capsulaId,
  integrado,
  alCompletar,
  diapositivaInicial,
  alCambiarDiapositiva,
}: {
  cursoId: string
  capsulaId: string
  integrado?: boolean
  alCompletar?: () => void
  diapositivaInicial?: number
  alCambiarDiapositiva?: (numero: number) => void
}) {
  const sesion = obtenerUsuarioSesion()
  if (sesion?.role === 'TRABAJADOR')
    return (
      <VisorDiapositivas
        cursoId={cursoId}
        capsulaId={capsulaId}
        volverA={`/trabajador/capacitaciones/${cursoId}`}
        integrado={integrado}
        alCompletar={alCompletar}
        diapositivaInicial={diapositivaInicial}
        alCambiarDiapositiva={alCambiarDiapositiva}
      />
    )
  if (sesion?.role !== 'SUPERVISOR' && sesion?.role !== 'ADMINISTRADOR_EMPRESA') {
    return (
      <main className="ds-app p-8">
        <Alerta>No tienes permiso para ver estas diapositivas.</Alerta>
        <a href="/login">Iniciar sesión</a>
      </main>
    )
  }
  return (
    <VisorDiapositivas
      cursoId={cursoId}
      capsulaId={capsulaId}
      volverA={`${rutaBase(sesion.role, cursoId)}/recorrido`}
      integrado={integrado}
      alCompletar={alCompletar}
    />
  )
}

export default VisorDiapositivasPage
