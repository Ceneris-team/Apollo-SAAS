export function ReporteVerificacionPage() {
  const consulta = new URLSearchParams(window.location.search)
  const pagina = consulta.get('pagina')?.trim() || '1'
  const fecha = consulta.get('fecha')?.trim()
  const empresa = consulta.get('empresa')?.trim() || 'Apollo'
  const sede = consulta.get('sede')?.trim()
  const area = consulta.get('area')?.trim()
  const alcance = [sede && `Sede ${sede}`, area && `Área ${area}`].filter(Boolean).join(' · ')
  let fechaLegible = fecha
  if (fecha) {
    const valor = new Date(fecha)
    if (!Number.isNaN(valor.getTime()))
      fechaLegible = new Intl.DateTimeFormat('es-PE', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'America/Lima',
      }).format(valor)
  }

  return (
    <main className="ds-app grid min-h-screen place-items-center p-6">
      <article className="grid w-full max-w-lg gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-wider text-ds-accent">Apollo</p>
        <h1 className="text-2xl font-bold">Reporte de formación verificado</h1>
        <dl className="grid gap-3 rounded-ds-control bg-ds-bg p-4 text-left">
          <div>
            <dt className="text-xs text-ds-text-secondary">Empresa</dt>
            <dd className="font-medium">{empresa}</dd>
          </div>
          {alcance && (
            <div>
              <dt className="text-xs text-ds-text-secondary">Alcance</dt>
              <dd className="font-medium">{alcance}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-ds-text-secondary">Página</dt>
            <dd className="font-medium">{pagina}</dd>
          </div>
          {fechaLegible && (
            <div>
              <dt className="text-xs text-ds-text-secondary">Generado</dt>
              <dd className="font-medium">{fechaLegible}</dd>
            </div>
          )}
        </dl>
        <p className="text-sm text-ds-text-secondary">
          Esta página confirma la emisión del reporte; no contiene datos personales de los
          trabajadores.
        </p>
      </article>
    </main>
  )
}
