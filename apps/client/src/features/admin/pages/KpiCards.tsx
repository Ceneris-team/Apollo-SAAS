export const KpiCards = () => {
  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-12">
      <div className="bg-surface-container p-6 rounded flex flex-col justify-between">
        <div className="flex items-center justify-between text-on-surface-variant mb-4">
          <span className="font-label-md text-label-md uppercase tracking-wider">
            Dotación Activa
          </span>
          <span className="material-symbols-outlined text-[18px]">badge</span>
        </div>
        <div className="flex items-baseline gap-2 my-2">
          <span className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">
            248
          </span>
          <span className="font-code-sm text-code-sm text-tertiary font-medium">+12 mes</span>
        </div>
        <div className="flex items-center justify-between text-outline mt-2 pt-2">
          <span className="font-body-sm text-body-sm">Planta cubrimiento</span>
          <span className="font-code-sm text-code-sm font-semibold text-on-surface">98.0%</span>
        </div>
      </div>
      <div className="bg-surface-container p-6 rounded flex flex-col justify-between">
        <div className="flex items-center justify-between text-on-surface-variant mb-4">
          <span className="font-label-md text-label-md uppercase tracking-wider">
            Cumplimiento Cursos
          </span>
          <span className="material-symbols-outlined text-[18px]">verified</span>
        </div>
        <div className="flex items-baseline gap-2 my-2">
          <span className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">
            86.4%
          </span>
          <span className="font-code-sm text-code-sm text-tertiary font-medium">+4.2% trim</span>
        </div>
        <div className="w-full bg-surface-container-highest h-1 rounded overflow-hidden mt-2">
          <div className="bg-tertiary h-full w-[86.4%]"></div>
        </div>
      </div>
      <div className="bg-surface-container p-6 rounded flex flex-col justify-between">
        <div className="flex items-center justify-between text-on-surface-variant mb-4">
          <span className="font-label-md text-label-md uppercase tracking-wider">
            Promedio Evaluaciones
          </span>
          <span className="material-symbols-outlined text-[18px]">analytics</span>
        </div>
        <div className="flex items-baseline gap-2 my-2">
          <span className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight font-code-md">
            16.8
          </span>
          <span className="font-code-sm text-code-sm text-outline">/ 20</span>
        </div>
        <div className="flex items-center justify-between text-outline mt-2 pt-2">
          <span className="font-body-sm text-body-sm">Corte aprobatorio</span>
          <span className="font-code-sm text-code-sm font-semibold text-on-surface">= 14.0</span>
        </div>
      </div>
      <div className="bg-surface-container p-6 rounded flex flex-col justify-between">
        <div className="flex items-center justify-between text-on-surface-variant mb-4">
          <span className="font-label-md text-label-md uppercase tracking-wider">
            Certificados Vigentes
          </span>
          <span className="material-symbols-outlined text-[18px]">card_membership</span>
        </div>
        <div className="flex items-baseline gap-2 my-2">
          <span className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">
            215
          </span>
          <span className="font-code-sm text-code-sm text-outline">activos</span>
        </div>
        <div className="flex items-center justify-between text-outline mt-2 pt-2">
          <span className="font-body-sm text-body-sm">En curso / Pendientes</span>
          <span className="font-code-sm text-code-sm text-apollo-azul">21 / 12</span>
        </div>
      </div>
    </section>
  )
}
