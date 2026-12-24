import { apiFetch } from './sesion'

/**
 * DEF-183 (HU-20 · CA1): peticiones GET que se lanzan en cuanto arranca la app,
 * antes de que exista la pantalla que las necesita. Con 4G la ida y vuelta de la
 * primera consulta era medio segundo que se sumaba al tiempo de la primera
 * diapositiva; así viaja en paralelo con la descarga del resto de la aplicación.
 *
 * Quien la necesita la recoge con `tomarPrecargaApi` (lo hace `materialApi`, así
 * que las pantallas no cambian). Si no la recoge nadie, se descarta.
 */
const VIDA_MS = 60_000
const precargas = new Map<string, { promesa: Promise<Response>; en: number }>()

export function precargarApi(url: string) {
  if (precargas.has(url)) return precargas.get(url)!.promesa
  // Un fallo aquí no es un error de la pantalla: se descarta y se pide de nuevo.
  const promesa = apiFetch(url)
  promesa.catch(() => precargas.delete(url))
  precargas.set(url, { promesa, en: Date.now() })
  return promesa
}

export function tomarPrecargaApi(url: string) {
  const previa = precargas.get(url)
  if (!previa) return undefined
  precargas.delete(url)
  return Date.now() - previa.en > VIDA_MS ? undefined : previa.promesa
}
