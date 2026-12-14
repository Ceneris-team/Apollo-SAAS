import { createContext, useContext, useEffect, type ReactNode } from 'react'

/** Miga de pan sobre el título de la barra superior. */
export interface Miga {
  etiqueta: string
  href: string
  interna?: boolean
}

export interface Titulo {
  titulo: string
  migas?: Miga[]
}

const ContextoTitulo = createContext<((t: Titulo | null) => void) | null>(null)

/**
 * v2 (prototipo): el título de cada pantalla va en la barra superior, a la izquierda,
 * con sus migas de pan. El layout guarda el título que publica la pantalla.
 */
export function ProveedorTitulo({
  onCambiar,
  children,
}: {
  onCambiar: (t: Titulo | null) => void
  children: ReactNode
}) {
  return <ContextoTitulo.Provider value={onCambiar}>{children}</ContextoTitulo.Provider>
}

/** Publica el título de la pantalla en la barra superior (no pinta nada en su lugar). */
export function TituloPagina({ titulo, migas }: Titulo) {
  const publicar = useContext(ContextoTitulo)
  const clave = JSON.stringify(migas ?? [])
  useEffect(() => {
    publicar?.({ titulo, migas: JSON.parse(clave) as Miga[] })
    return () => publicar?.(null)
  }, [publicar, titulo, clave])
  // Fuera de un layout con barra superior (p. ej. en pruebas), se muestra en su sitio.
  if (!publicar)
    return <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-ds-text">{titulo}</h1>
  return null
}
