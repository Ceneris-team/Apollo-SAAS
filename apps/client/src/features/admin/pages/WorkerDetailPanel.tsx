export const WorkerDetailPanel = ({ workerId }: { workerId: number }) => {
  if (workerId !== 1) {
    return (
      <p role="status" className="rounded bg-surface-container p-8 text-on-surface-variant">
        La ficha de este trabajador aún no está disponible.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-6 rounded bg-surface-container p-4 sm:p-8">
      <div className="flex items-start justify-between pb-4 border-b border-surface-container-high">
        <div className="flex gap-4">
          <div className="relative w-14 h-14 bg-surface-container-highest rounded overflow-hidden flex-shrink-0">
            <img
              className="w-full h-full object-cover"
              alt=""
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuATbpgycH3sddsa8gxgLD-85uvbJRAGNMBVH5JAzMDC71X3H4EF6gTYZzp5HvNSARQ3TYnnjiOa06VrqNe72nwUdOyJoDxznB-0kMvY8-YfphhLhM0jmbxaPFQ348EuczfpUsdIYTVDLf0KFgBBkFw72k56Fx8pyxLr4Le1HgO3CfPAFCtVC5o9wL4RsUPzy8qL9muMuD4bNUH4c14Pry_AHUz8OjPj8n2jzmKOvrM"
            />
            <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-tertiary rounded-full border-2 border-surface"></span>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Carlos Mendoza Valle
              </h3>
              <span className="material-symbols-outlined text-tertiary text-[18px]">verified</span>
            </div>
            <span className="font-code-sm text-code-sm text-apollo-azul font-medium">
              DNI: 74829103 · ID: OP-9021
            </span>
            <span className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Operador de Maquinaria Pesada · Operaciones Mina
            </span>
          </div>
        </div>
        <span className="font-label-sm text-label-sm px-2 py-0.5 rounded bg-surface-container-highest text-outline uppercase tracking-wider">
          LOTE A
        </span>
      </div>
      <div className="flex items-center justify-between p-4 bg-surface-container-lowest rounded">
        <div className="flex items-center gap-2 text-tertiary">
          <span className="material-symbols-outlined text-[18px]">event_available</span>
          <span className="font-label-md text-label-md uppercase tracking-wider font-semibold">
            Acreditación Vigente
          </span>
        </div>
        <span className="font-code-sm text-code-sm text-on-surface">Vence: 28 Feb 2026</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="bg-surface-container-high p-4 rounded flex flex-col">
          <span className="font-label-sm text-[10px] text-outline uppercase">Horas Lectivas</span>
          <span className="font-headline-sm text-headline-sm text-on-surface font-bold mt-1">
            18 hrs
          </span>
          <span className="font-code-sm text-[10px] text-tertiary mt-0.5">100% asistido</span>
        </div>
        <div className="bg-surface-container-high p-4 rounded flex flex-col">
          <span className="font-label-sm text-[10px] text-outline uppercase">Prom. Histórico</span>
          <span className="font-headline-sm text-headline-sm text-apollo-azul font-bold mt-1 font-code-md">
            18.2
          </span>
          <span className="font-code-sm text-[10px] text-outline mt-0.5">Escala / 20</span>
        </div>
        <div className="bg-surface-container-high p-4 rounded flex flex-col">
          <span className="font-label-sm text-[10px] text-outline uppercase">Intentos</span>
          <span className="font-headline-sm text-headline-sm text-on-surface font-bold mt-1 font-code-md">
            1 / 3
          </span>
          <span className="font-code-sm text-[10px] text-tertiary mt-0.5">1er Intento OK</span>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between mb-2">
          <span className="font-label-sm text-label-sm text-outline uppercase tracking-wider">
            Cursos Obligatorios DS-024 (4 Asignados)
          </span>
          <span className="font-code-sm text-code-sm text-tertiary">4 APROBADOS</span>
        </div>
        <div className="p-4 bg-surface-container-lowest rounded flex items-center justify-between hover:bg-surface-container-high transition-colors">
          <div className="flex flex-col min-w-0 pr-2">
            <span className="font-body-sm text-body-sm text-on-surface font-medium truncate">
              Bloqueo y Etiquetado LOTO
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="font-code-sm text-code-sm text-tertiary font-semibold">
                Nota: 18.5/20
              </span>
              <span className="text-outline">·</span>
              <span className="font-label-sm text-[10px] text-outline uppercase">
                4 hrs lectivas
              </span>
            </div>
          </div>
          <button
            className="flex items-center gap-1 px-2 py-2 rounded bg-surface-container text-apollo-azul hover:bg-primary-container hover:text-on-primary-container text-body-sm transition-colors flex-shrink-0"
            title="Certificado aún no disponible"
            type="button"
            disabled
          >
            <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
            <span className="font-code-sm text-[11px] font-semibold">PDF</span>
          </button>
        </div>
      </div>
    </div>
  )
}
