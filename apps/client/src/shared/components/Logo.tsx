const LOGO = '/apollo-logo.webp'

/** Logo completo (planeta + "APOLLO"), para el login u otras portadas. */
export function LogoCompleto({ className = '' }: { className?: string }) {
  return (
    <img
      src={LOGO}
      alt="Apollo"
      className={'w-auto select-none dark:rounded-md dark:bg-white ' + className}
      draggable={false}
    />
  )
}

/**
 * Solo el planeta, recortado del mismo archivo con CSS, para cabeceras y barras
 * laterales donde el logo completo quedaría demasiado pequeño.
 */
// Zona del planeta con su anillo dentro del archivo (1536 × 1024 px).
const ANCHO_ARCHIVO = 1536
const RECORTE = { x: 425, y: 100, ancho: 745, alto: 520 }

export function LogoIcono({ ancho = 46 }: { ancho?: number }) {
  const escala = ancho / RECORTE.ancho
  return (
    <span
      role="img"
      aria-label="Apollo"
      className="inline-block shrink-0"
      style={{
        width: ancho,
        height: Math.round(RECORTE.alto * escala),
        backgroundImage: `url(${LOGO})`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${ANCHO_ARCHIVO * escala}px auto`,
        backgroundPosition: `${-RECORTE.x * escala}px ${-RECORTE.y * escala}px`,
      }}
    />
  )
}

/** Planeta + nombre, como marca en cabeceras. */
export function LogoMarca({ subtitulo }: { subtitulo?: string }) {
  return (
    <span className="flex items-center gap-2">
      <LogoIcono />
      <span className="flex flex-col leading-none">
        <span className="font-headline-sm text-headline-sm font-bold tracking-[0.2em] text-on-surface">
          APOLLO
        </span>
        {subtitulo && (
          <span className="mt-1 font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
            {subtitulo}
          </span>
        )}
      </span>
    </span>
  )
}
