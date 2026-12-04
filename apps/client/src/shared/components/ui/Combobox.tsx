import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { claseControl } from './estilos'

export interface OpcionCombobox {
  valor: string
  etiqueta: string
}

/** Sin tildes ni mayúsculas: «lurin» encuentra «Planta Lurín». */
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/**
 * Selector en el que se puede escribir para filtrar las opciones (patrón
 * combobox + listbox de WAI-ARIA). `valor` vacío equivale a «todos» y se ofrece
 * siempre como primera opción con `textoTodos`.
 */
export function Combobox({
  id,
  valor,
  opciones,
  onCambio,
  textoTodos,
  className,
}: {
  id: string
  valor: string
  opciones: OpcionCombobox[]
  onCambio: (valor: string) => void
  textoTodos: string
  className?: string
}) {
  const idLista = useId()
  const lista = useRef<HTMLUListElement>(null)
  const [abierto, setAbierto] = useState(false)
  // null: no se está escribiendo y se muestra la opción elegida.
  const [consulta, setConsulta] = useState<string | null>(null)
  const [activa, setActiva] = useState(0)

  const elegida = opciones.find((o) => o.valor === valor)
  const filtro = consulta === null ? '' : normalizar(consulta)
  const coincidencias = filtro
    ? opciones.filter((o) => normalizar(o.etiqueta).includes(filtro))
    : opciones
  // Mientras se escribe, «todos» solo aparece si la búsqueda está vacía.
  const visibles: OpcionCombobox[] = filtro
    ? coincidencias
    : [{ valor: '', etiqueta: textoTodos }, ...coincidencias]

  useEffect(() => {
    if (!abierto) return
    lista.current
      ?.querySelector<HTMLElement>(`[data-indice="${activa}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [activa, abierto])

  function abrir() {
    if (abierto) return
    setAbierto(true)
    const indice = visibles.findIndex((o) => o.valor === valor)
    setActiva(Math.max(indice, 0))
  }

  function elegir(opcion: OpcionCombobox) {
    onCambio(opcion.valor)
    setConsulta(null)
    setAbierto(false)
  }

  function cerrar() {
    setConsulta(null)
    setAbierto(false)
  }

  /** Al salir del campo se respeta lo escrito si identifica una sola opción. */
  function alSalir() {
    if (consulta !== null) {
      if (!filtro) onCambio('')
      else {
        const exacta = coincidencias.find((o) => normalizar(o.etiqueta) === filtro)
        const unica = exacta ?? (coincidencias.length === 1 ? coincidencias[0] : undefined)
        if (unica) onCambio(unica.valor)
      }
    }
    cerrar()
  }

  function teclas(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!abierto) return abrir()
      const paso = e.key === 'ArrowDown' ? 1 : -1
      setActiva((i) => Math.min(Math.max(i + paso, 0), visibles.length - 1))
    } else if (e.key === 'Enter' && abierto) {
      // Con la lista abierta, Enter elige; cerrada, envía el formulario (Buscar).
      e.preventDefault()
      const opcion = visibles[activa]
      if (opcion) elegir(opcion)
    } else if (e.key === 'Escape' && abierto) {
      e.preventDefault()
      e.stopPropagation()
      cerrar()
    }
  }

  const texto = consulta ?? (valor ? (elegida?.etiqueta ?? '') : '')
  const idActiva = abierto && visibles[activa] ? `${idLista}-${activa}` : undefined

  return (
    <div className={cn('relative min-w-0 flex-1', className)}>
      <input
        id={id}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={idActiva}
        autoComplete="off"
        spellCheck={false}
        className={cn(claseControl, 'pr-9')}
        value={texto}
        placeholder={textoTodos}
        onFocus={(e) => {
          e.currentTarget.select()
          abrir()
        }}
        onClick={abrir}
        onBlur={alSalir}
        onKeyDown={teclas}
        onChange={(e) => {
          setConsulta(e.target.value)
          setActiva(0)
          setAbierto(true)
        }}
      />
      <ChevronDown
        aria-hidden
        className={cn(
          'pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ds-text-secondary transition-transform',
          abierto && 'rotate-180',
        )}
      />
      {abierto && (
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-ds-control border border-ds-border bg-ds-surface py-1 text-[14px] shadow-lg"
        >
          {visibles.length === 0 ? (
            <li className="px-3 py-2 text-ds-text-secondary">Sin coincidencias</li>
          ) : (
            visibles.map((o, i) => {
              const seleccionada = o.valor === valor
              return (
                <li
                  key={o.valor || '__todos__'}
                  id={`${idLista}-${i}`}
                  data-indice={i}
                  role="option"
                  aria-selected={seleccionada}
                  // mousedown: elegir sin que el input pierda el foco antes del clic.
                  onMouseDown={(e) => {
                    e.preventDefault()
                    elegir(o)
                  }}
                  onMouseMove={() => setActiva(i)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-ds-text',
                    i === activa && 'bg-ds-secondary',
                    !o.valor && 'text-ds-text-secondary',
                  )}
                >
                  <span className="truncate">{o.etiqueta}</span>
                  {seleccionada && <Check aria-hidden className="size-4 shrink-0 text-ds-accent" />}
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}
