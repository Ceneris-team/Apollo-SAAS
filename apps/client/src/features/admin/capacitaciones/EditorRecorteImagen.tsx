import { useId, useRef, useState, type PointerEvent } from 'react'
import { Crop, RotateCcw } from 'lucide-react'
import { Button } from '../../../shared/components/ui/Button'
import type { RecorteImagenJuego } from './imagenesJuegosApi'
import { estiloImagenEnMarco, tieneOtrasProporciones, ZOOM_MAX, ZOOM_MIN } from './recorteImagen'

export interface EstadoAjusteRecorte {
  zoom: number
  desplazamientoX: number
  desplazamientoY: number
}

export interface EditorRecorteImagenProps {
  src: string
  alt: string
  dimensiones: { width: number; height: number }
  recorte: RecorteImagenJuego
  ajuste: EstadoAjusteRecorte
  deshabilitado?: boolean
  onChange: (siguiente: EstadoAjusteRecorte) => void
  onRestablecer: () => void
}

export function EditorRecorteImagen({
  src,
  alt,
  dimensiones,
  recorte,
  ajuste,
  deshabilitado = false,
  onChange,
  onRestablecer,
}: EditorRecorteImagenProps) {
  const idZoom = useId()
  const idX = useId()
  const idY = useId()
  const marcoRef = useRef<HTMLDivElement | null>(null)
  const arrastreRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    inicioDespX: number
    inicioDespY: number
  } | null>(null)
  const [arrastrando, setArrastrando] = useState(false)

  const puedeMoverX = recorte.ancho < 0.999
  const puedeMoverY = recorte.alto < 0.999
  const otraProporcion = tieneOtrasProporciones(dimensiones.width, dimensiones.height)
  const estaModificado =
    ajuste.zoom !== 1 ||
    Math.abs(ajuste.desplazamientoX - 0.5) > 0.001 ||
    Math.abs(ajuste.desplazamientoY - 0.5) > 0.001

  function iniciarArrastre(evento: PointerEvent<HTMLDivElement>) {
    if (deshabilitado || (!puedeMoverX && !puedeMoverY)) return
    evento.currentTarget.setPointerCapture?.(evento.pointerId)
    arrastreRef.current = {
      pointerId: evento.pointerId,
      startX: evento.clientX,
      startY: evento.clientY,
      inicioDespX: ajuste.desplazamientoX,
      inicioDespY: ajuste.desplazamientoY,
    }
    setArrastrando(true)
  }

  function moverArrastre(evento: PointerEvent<HTMLDivElement>) {
    const activo = arrastreRef.current
    const marco = marcoRef.current
    if (!activo || !marco || activo.pointerId !== evento.pointerId) return
    const rect = marco.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const dx = evento.clientX - activo.startX
    const dy = evento.clientY - activo.startY

    const rangoX = 1 - recorte.ancho
    const rangoY = 1 - recorte.alto

    const nuevoX =
      rangoX > 0.001
        ? Math.min(
            1,
            Math.max(0, activo.inicioDespX - (dx / rect.width) * (recorte.ancho / rangoX)),
          )
        : 0.5
    const nuevoY =
      rangoY > 0.001
        ? Math.min(
            1,
            Math.max(0, activo.inicioDespY - (dy / rect.height) * (recorte.alto / rangoY)),
          )
        : 0.5

    onChange({
      ...ajuste,
      desplazamientoX: nuevoX,
      desplazamientoY: nuevoY,
    })
  }

  function terminarArrastre(evento: PointerEvent<HTMLDivElement>) {
    if (arrastreRef.current?.pointerId === evento.pointerId) {
      arrastreRef.current = null
      setArrastrando(false)
    }
  }

  return (
    <div className="space-y-3 rounded-ds-control border border-ds-border bg-ds-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-ds-text">
          <Crop aria-hidden className="size-3.5 text-ds-accent" />
          <span>Recorte 4:3 para tarjeta del juego</span>
        </div>
        {estaModificado && (
          <Button
            type="button"
            variante="ghost"
            className="h-8 px-2.5 text-xs"
            disabled={deshabilitado}
            onClick={onRestablecer}
          >
            <RotateCcw aria-hidden className="size-3.5" />
            Restablecer recorte
          </Button>
        )}
      </div>

      {otraProporcion && (
        <p className="text-xs text-ds-text-secondary">
          La imagen original ({dimensiones.width}×{dimensiones.height}) tiene otra proporción y se
          recortó automáticamente a 4:3. Arrastra la imagen o usa los controles para ajustar el
          encuadre.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-[minmax(0,220px)_1fr] sm:items-start">
        <div
          ref={marcoRef}
          onPointerDown={iniciarArrastre}
          onPointerMove={moverArrastre}
          onPointerUp={terminarArrastre}
          onPointerCancel={terminarArrastre}
          aria-label="Vista previa del recorte 4:3"
          className={`relative aspect-[4/3] w-full overflow-hidden rounded-ds-control border border-ds-border bg-black/5 select-none touch-none ${
            puedeMoverX || puedeMoverY ? (arrastrando ? 'cursor-grabbing' : 'cursor-grab') : ''
          }`}
        >
          <img
            src={src}
            alt={alt}
            draggable={false}
            style={estiloImagenEnMarco(recorte)}
            className="pointer-events-none absolute max-w-none"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
          >
            <div className="border-r border-b border-white/35" />
            <div className="border-r border-b border-white/35" />
            <div className="border-b border-white/35" />
            <div className="border-r border-b border-white/35" />
            <div className="border-r border-b border-white/35" />
            <div className="border-b border-white/35" />
            <div className="border-r border-white/35" />
            <div className="border-r border-white/35" />
            <div />
          </div>
        </div>

        <div className="grid gap-2.5">
          <div className="grid gap-1">
            <div className="flex items-center justify-between text-xs text-ds-text-secondary">
              <label htmlFor={idZoom}>Zoom</label>
              <span>{ajuste.zoom.toFixed(1)}×</span>
            </div>
            <input
              id={idZoom}
              type="range"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step={0.05}
              value={ajuste.zoom}
              disabled={deshabilitado}
              onChange={(e) => onChange({ ...ajuste, zoom: Number(e.target.value) })}
              className="w-full accent-ds-accent"
            />
          </div>

          <div className="grid gap-1">
            <div className="flex items-center justify-between text-xs text-ds-text-secondary">
              <label htmlFor={idX}>Posición horizontal</label>
              <span>{Math.round(ajuste.desplazamientoX * 100)}%</span>
            </div>
            <input
              id={idX}
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={ajuste.desplazamientoX}
              disabled={deshabilitado || !puedeMoverX}
              onChange={(e) => onChange({ ...ajuste, desplazamientoX: Number(e.target.value) })}
              className="w-full accent-ds-accent"
            />
          </div>

          <div className="grid gap-1">
            <div className="flex items-center justify-between text-xs text-ds-text-secondary">
              <label htmlFor={idY}>Posición vertical</label>
              <span>{Math.round(ajuste.desplazamientoY * 100)}%</span>
            </div>
            <input
              id={idY}
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={ajuste.desplazamientoY}
              disabled={deshabilitado || !puedeMoverY}
              onChange={(e) => onChange({ ...ajuste, desplazamientoY: Number(e.target.value) })}
              className="w-full accent-ds-accent"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
