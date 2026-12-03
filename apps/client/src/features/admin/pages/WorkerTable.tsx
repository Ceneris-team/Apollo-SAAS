interface WorkerTableProps {
  onWorkerSelect: (id: number) => void
  selectedWorkerId: number
}

export const WorkerTable = ({ onWorkerSelect, selectedWorkerId }: WorkerTableProps) => {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-surface-container-lowest text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
            <th className="py-2.5 px-md font-semibold">Trabajador / DNI</th>
            <th className="py-2.5 px-sm font-semibold">Cargo / Área</th>
            <th className="py-2.5 px-sm font-semibold">Capacitaciones</th>
            <th className="py-2.5 px-sm font-semibold text-right">Últ. Nota</th>
            <th className="py-2.5 px-sm font-semibold text-center">Estado SST</th>
            <th className="py-2.5 px-sm font-semibold text-center">Acción</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-container-high/40 font-body-sm text-body-sm">
          <tr
            className={
              'cursor-pointer hover:bg-surface-container-high transition-colors' +
              (selectedWorkerId === 1 ? ' bg-surface-container-highest/60' : '')
            }
            onClick={() => onWorkerSelect(1)}
          >
            <td className="py-2.5 px-md">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-apollo-azul text-on-primary font-code-sm text-code-sm flex items-center justify-center font-bold flex-shrink-0">
                  CM
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline-sm text-body-sm font-semibold text-on-surface truncate">
                    Carlos Mendoza Valle
                  </span>
                  <span className="font-code-sm text-code-sm text-apollo-azul">DNI 74829103</span>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col">
                <span className="text-on-surface font-medium">Operador Jumbo</span>
                <span className="text-outline font-label-sm text-[10px]">Mina Subterránea</span>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col gap-1 w-24">
                <div className="flex justify-between font-code-sm text-tertiary">
                  <span>5 / 5</span>
                  <span>100%</span>
                </div>
                <div className="w-full bg-surface-container-highest h-1 rounded overflow-hidden">
                  <div className="bg-tertiary h-full w-full"></div>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm text-right">
              <span className="font-code-sm text-code-sm px-1.5 py-0.5 rounded bg-surface-container-highest text-tertiary font-semibold">
                18.5
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <span className="font-label-sm text-[10px] px-2 py-0.5 rounded bg-tertiary-container text-on-tertiary-container uppercase tracking-wider font-semibold">
                Al Día
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <button
                className="font-label-sm text-[10px] px-2 py-1 rounded bg-apollo-azul text-on-primary font-semibold uppercase"
                type="button"
                aria-pressed={selectedWorkerId === 1}
              >
                Ficha
              </button>
            </td>
          </tr>
          <tr
            className={
              'cursor-pointer hover:bg-surface-container-high transition-colors' +
              (selectedWorkerId === 2 ? ' bg-surface-container-highest/60' : '')
            }
            onClick={() => onWorkerSelect(2)}
          >
            <td className="py-2.5 px-md">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-surface-container-highest text-on-surface font-code-sm text-code-sm flex items-center justify-center font-bold flex-shrink-0">
                  AR
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-body-sm font-medium text-on-surface truncate">
                    Andrea Rivas Santillán
                  </span>
                  <span className="font-code-sm text-code-sm text-outline">DNI 45192830</span>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col">
                <span className="text-on-surface">Técnico Mecánico</span>
                <span className="text-outline font-label-sm text-[10px]">Planta Conc.</span>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col gap-1 w-24">
                <div className="flex justify-between font-code-sm text-tertiary">
                  <span>4 / 5</span>
                  <span>80%</span>
                </div>
                <div className="w-full bg-surface-container-highest h-1 rounded overflow-hidden">
                  <div className="bg-apollo-azul h-full w-4/5"></div>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm text-right">
              <span className="font-code-sm text-code-sm px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface font-semibold">
                16.0
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <span className="font-label-sm text-[10px] px-2 py-0.5 rounded bg-surface-container-high text-apollo-azul uppercase tracking-wider font-semibold">
                En Curso
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <button
                className="font-label-sm text-[10px] px-2 py-1 rounded bg-surface-container-highest text-on-surface hover:bg-primary-container transition-colors uppercase"
                type="button"
                aria-pressed={selectedWorkerId === 2}
              >
                Ver
              </button>
            </td>
          </tr>
          <tr
            className={
              'cursor-pointer hover:bg-surface-container-high transition-colors' +
              (selectedWorkerId === 3 ? ' bg-surface-container-highest/60' : '')
            }
            onClick={() => onWorkerSelect(3)}
          >
            <td className="py-2.5 px-md">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-surface-container-highest text-on-surface font-code-sm text-code-sm flex items-center justify-center font-bold flex-shrink-0">
                  JP
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-body-sm font-medium text-on-surface truncate">
                    Juan Carlos Pérez
                  </span>
                  <span className="font-code-sm text-code-sm text-outline">DNI 45892104</span>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col">
                <span className="text-on-surface">Electricista Mant.</span>
                <span className="text-outline font-label-sm text-[10px]">Superficie</span>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col gap-1 w-24">
                <div className="flex justify-between font-code-sm text-tertiary">
                  <span>5 / 5</span>
                  <span>100%</span>
                </div>
                <div className="w-full bg-surface-container-highest h-1 rounded overflow-hidden">
                  <div className="bg-tertiary h-full w-full"></div>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm text-right">
              <span className="font-code-sm text-code-sm px-1.5 py-0.5 rounded bg-surface-container-highest text-tertiary font-semibold">
                19.5
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <span className="font-label-sm text-[10px] px-2 py-0.5 rounded bg-tertiary-container text-on-tertiary-container uppercase tracking-wider font-semibold">
                Al Día
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <button
                className="font-label-sm text-[10px] px-2 py-1 rounded bg-surface-container-highest text-on-surface hover:bg-primary-container transition-colors uppercase"
                type="button"
                aria-pressed={selectedWorkerId === 3}
              >
                Ver
              </button>
            </td>
          </tr>
          <tr
            className={
              'cursor-pointer hover:bg-surface-container-high transition-colors' +
              (selectedWorkerId === 4 ? ' bg-surface-container-highest/60' : '')
            }
            onClick={() => onWorkerSelect(4)}
          >
            <td className="py-2.5 px-md">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-surface-container-highest text-on-surface font-code-sm text-code-sm flex items-center justify-center font-bold flex-shrink-0">
                  MD
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-body-sm font-medium text-on-surface truncate">
                    Marcos Delgado Ruiz
                  </span>
                  <span className="font-code-sm text-code-sm text-outline">DNI 70291044</span>
                </div>
              </div>
            </td>
            <td className="px-sm text-outline">—</td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col gap-1 w-24">
                <div className="flex justify-between font-code-sm text-tertiary">
                  <span>3 / 5</span>
                  <span>60%</span>
                </div>
                <div className="w-full bg-surface-container-highest h-1 rounded overflow-hidden">
                  <div className="bg-error h-full w-3/5"></div>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm text-right">
              <span className="font-code-sm text-code-sm px-1.5 py-0.5 rounded bg-error-container text-error font-semibold">
                11.5
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <span className="font-label-sm text-[10px] px-2 py-0.5 rounded bg-error-container text-error uppercase tracking-wider font-semibold">
                Pendiente
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <button
                className="rounded bg-surface-container-highest px-2 py-1 text-label-sm uppercase"
                type="button"
                aria-pressed={selectedWorkerId === 4}
              >
                Ver
              </button>
            </td>
          </tr>
          <tr
            className={
              'cursor-pointer hover:bg-surface-container-high transition-colors' +
              (selectedWorkerId === 5 ? ' bg-surface-container-highest/60' : '')
            }
            onClick={() => onWorkerSelect(5)}
          >
            <td className="py-2.5 px-md">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded bg-surface-container-highest text-on-surface font-code-sm text-code-sm flex items-center justify-center font-bold flex-shrink-0">
                  SM
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-body-sm font-medium text-on-surface truncate">
                    Sofía Morales Valdivia
                  </span>
                  <span className="font-code-sm text-code-sm text-outline">DNI 42109855</span>
                </div>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col">
                <span className="text-body-sm font-medium text-on-surface truncate">
                  Sup. Junior Seguridad
                </span>
                <span className="text-outline font-label-sm text-[10px]">Prevención SST</span>
              </div>
            </td>
            <td className="py-2.5 px-sm">
              <div className="flex flex-col gap-1 w-24">
                <div className="flex justify-between font-code-sm text-tertiary">
                  <span>5 / 5</span>
                  <span>100%</span>
                </div>
                <div className="w-full bg-surface-container-highest h-1 rounded overflow-hidden">
                  <div className="bg-tertiary h-full w-full"></div>
                </div>
              </div>
            </td>
            <td className="px-sm text-right text-outline">—</td>
            <td className="py-2.5 px-sm text-center">
              <span className="font-label-sm text-[10px] px-2 py-0.5 rounded bg-tertiary-container text-on-tertiary-container uppercase tracking-wider font-semibold">
                Al Día
              </span>
            </td>
            <td className="py-2.5 px-sm text-center">
              <button
                className="rounded bg-surface-container-highest px-2 py-1 text-label-sm uppercase"
                type="button"
                aria-pressed={selectedWorkerId === 5}
              >
                Ver
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div className="p-4 bg-surface-container-lowest flex items-center justify-between text-outline font-label-sm text-label-sm">
        <span>MOSTRANDO 1-5 DE 248 TRABAJADORES</span>{' '}
        <div className="flex items-center gap-2">
          <button
            className="px-2 py-1 bg-surface-container rounded text-on-surface-variant hover:text-on-surface"
            type="button"
            disabled
          >
            ANTERIOR
          </button>{' '}
          <span className="px-2 py-1 text-apollo-azul">PÁG 1 / 50</span>{' '}
          <button
            className="px-2 py-1 bg-surface-container rounded text-on-surface-variant hover:text-on-surface"
            type="button"
            disabled
          >
            SIGUIENTE
          </button>{' '}
        </div>
      </div>
    </div>
  )
}
