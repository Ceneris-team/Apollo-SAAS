import { useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'

type Token = { variable: string; clase: string; uso: string; marca?: boolean }

const GRUPOS: { titulo: string; tokens: Token[] }[] = [
  {
    titulo: 'Marca (cambian con el tema de la empresa)',
    tokens: [
      {
        variable: '--primary',
        clase: 'bg-primary',
        uso: 'Botón principal, elementos de marca',
        marca: true,
      },
      {
        variable: '--primary-hover',
        clase: 'bg-primary-hover',
        uso: 'Hover del botón principal',
        marca: true,
      },
      {
        variable: '--accent-strong',
        clase: 'text-accent-strong',
        uso: 'Enlaces, iconos destacados, foco',
        marca: true,
      },
      {
        variable: '--accent',
        clase: 'bg-accent',
        uso: 'Fondo suave de elementos activos y hover de menús',
        marca: true,
      },
      {
        variable: '--ring',
        clase: 'ring-ring',
        uso: 'Anillo de foco (sigue al acento)',
        marca: true,
      },
      {
        variable: '--strong-fill',
        clase: 'apollo-destacada',
        uso: 'Superficie destacada: una tarjeta por vista, héroe y cabeceras (DEF-62)',
        marca: true,
      },
      {
        variable: '--strong',
        clase: 'bg-strong',
        uso: 'Énfasis sólido: pastilla de pestaña activa, barras de gráficos',
        marca: true,
      },
      {
        variable: '--strong-muted',
        clase: 'text-strong-muted',
        uso: 'Texto secundario sobre la superficie destacada',
        marca: true,
      },
      {
        variable: '--highlight',
        clase: 'bg-highlight',
        uso: 'Realce sobre la superficie destacada (avance, palabra clave)',
        marca: true,
      },
    ],
  },
  {
    titulo: 'Superficies y texto',
    tokens: [
      { variable: '--background', clase: 'bg-background', uso: 'Fondo de la aplicación' },
      { variable: '--card', clase: 'bg-card', uso: 'Tarjetas, paneles, modales' },
      { variable: '--foreground', clase: 'text-foreground', uso: 'Texto principal' },
      { variable: '--muted-foreground', clase: 'text-muted-foreground', uso: 'Texto secundario' },
      { variable: '--secondary', clase: 'bg-secondary', uso: 'Botón secundario, chips' },
      { variable: '--field', clase: 'bg-field', uso: 'Fondo de inputs y selects' },
      { variable: '--border', clase: 'border-border', uso: 'Bordes de paneles y tablas' },
      { variable: '--input', clase: 'border-input', uso: 'Borde de inputs' },
    ],
  },
  {
    titulo: 'Estados (fijos, no dependen de la empresa)',
    tokens: [
      { variable: '--success', clase: 'text-success', uso: 'Activo, al día' },
      { variable: '--success-subtle', clase: 'bg-success-subtle', uso: 'Fondo de estado activo' },
      { variable: '--inactive', clase: 'text-inactive', uso: 'Inactivo, suspendido' },
      {
        variable: '--inactive-subtle',
        clase: 'bg-inactive-subtle',
        uso: 'Fondo de estado inactivo',
      },
      { variable: '--destructive', clase: 'bg-destructive', uso: 'Acciones destructivas, errores' },
      { variable: '--destructive-subtle', clase: 'bg-destructive-subtle', uso: 'Fondo de errores' },
    ],
  },
]

/** Lee el valor actual de cada variable, para que la tabla refleje el tema elegido. */
function useValores(variables: string[]) {
  const [valores, setValores] = useState<Record<string, string>>({})
  useEffect(() => {
    const raiz = document.documentElement
    const leer = () => {
      const estilos = getComputedStyle(raiz)
      setValores(Object.fromEntries(variables.map((v) => [v, estilos.getPropertyValue(v).trim()])))
    }
    const observador = new MutationObserver(leer)
    observador.observe(raiz, { attributes: true, attributeFilter: ['class', 'style'] })
    leer()
    return () => observador.disconnect()
  }, [variables])
  return valores
}

const TODAS = GRUPOS.flatMap((g) => g.tokens.map((t) => t.variable))

function TablaTokens() {
  const valores = useValores(TODAS)
  return (
    <div className="flex flex-col gap-8">
      {GRUPOS.map((grupo) => (
        <section key={grupo.titulo}>
          <h3 className="mb-3 text-[15px] font-semibold text-foreground">{grupo.titulo}</h3>
          <div className="overflow-hidden rounded-ds-card border border-border bg-card">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-field text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Muestra</th>
                  <th className="px-4 py-2.5 font-medium">Variable</th>
                  <th className="px-4 py-2.5 font-medium">Utilidad</th>
                  <th className="px-4 py-2.5 font-medium">Valor actual</th>
                  <th className="px-4 py-2.5 font-medium">Uso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {grupo.tokens.map((t) => (
                  <tr key={t.variable}>
                    <td className="px-4 py-2.5">
                      <span
                        className="block size-8 rounded-ds-control border border-border"
                        style={{ background: `var(${t.variable})` }}
                      />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[12px]">{t.variable}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px]">{t.clase}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-muted-foreground">
                      {valores[t.variable]}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{t.uso}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  )
}

const meta = {
  title: 'Fundamentos/Tokens',
  parameters: {
    docs: {
      description: {
        component:
          'Capa semántica de colores (`src/index.css`). Usa el selector de apariencia para comparar claro y oscuro. ' +
          '«Tema de empresa» permite combinar ambos modos con los colores de cada marca.',
      },
    },
  },
} satisfies Meta

export default meta

export const Colores: StoryObj = {
  render: () => <TablaTokens />,
}
