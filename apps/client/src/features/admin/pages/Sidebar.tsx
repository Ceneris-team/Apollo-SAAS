const sections = [
  { title: 'Resumen General', target: '#resumen' },
  { title: 'Gestión de Trabajadores', target: '#trabajadores' },
  { title: 'Control de Exámenes & Notas' },
  { title: 'Certificados Emitidos' },
  { title: 'Reportes & Cumplimiento' },
]

export function Sidebar() {
  return (
    <aside className="flex flex-col justify-between bg-surface-container-low lg:fixed lg:inset-y-0 lg:left-0 lg:z-50 lg:w-64">
      <div>
        <div className="flex h-16 items-center gap-2 bg-surface-container-lowest px-6 py-4">
          <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-primary">shield</span>
          <div>
            <p className="font-headline-sm text-headline-sm leading-none font-semibold tracking-tight">APOLLO</p>
            <p className="mt-1 font-label-sm text-label-sm tracking-wider text-on-surface-variant uppercase">Compliance OS</p>
          </div>
        </div>
        <div className="px-6 pt-4">
          <div className="flex items-center justify-between rounded bg-surface-container px-4 py-2">
            <span className="font-label-sm text-label-sm tracking-wider text-on-surface-variant">MODO EJECUTIVO</span>
            <span className="h-1.5 w-1.5 rounded-full bg-tertiary" />
          </div>
        </div>
        <nav aria-label="Administración" className="flex flex-col gap-2 px-6 py-4">
          {sections.map(({ title, target }, index) => {
            const label = (
              <>
                <span className="font-code-sm text-code-sm text-outline">0{index + 1}</span>
                <span className="font-body-md text-body-md">{title}</span>
              </>
            )

            return target ? (
              <a key={title} href={target} className="flex items-center gap-3 rounded px-5 py-3 text-primary hover:bg-surface-container-high">
                {label}
              </a>
            ) : (
              <span key={title} className="flex items-center gap-3 px-5 py-3 text-on-surface-variant">
                {label}
              </span>
            )
          })}
        </nav>
      </div>
      <div className="bg-surface-container-lowest p-4">
        <div className="flex items-center gap-3 px-4 py-3 text-on-surface-variant">
          <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-outline">settings</span>
          <span className="font-body-md text-body-md">Configuración de Empresa</span>
        </div>
        <div className="mt-4 flex items-center justify-between px-4 pt-4 font-label-sm text-label-sm">
          <span className="tracking-wider text-outline">SST AUDIT v2.4</span>
          <span className="text-tertiary">EN LÍNEA</span>
        </div>
      </div>
    </aside>
  )
}
