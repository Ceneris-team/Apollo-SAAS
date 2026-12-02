import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'

export const Header = () => {
  // HT-08: la empresa es la del usuario de la sesión, fija (sin selector de empresas).
  const empresa = obtenerUsuarioSesion()?.empresa
  return (
    <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-3 bg-surface-container-low/95 px-4 py-3 backdrop-blur-xl sm:px-8 lg:min-h-16 lg:px-12">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-3 bg-surface-container px-4 py-2 rounded">
          {empresa?.logoUrl ? (
            <img src={empresa.logoUrl} alt="" className="size-[18px] object-contain" />
          ) : (
            <span className="material-symbols-outlined text-outline text-[18px]">
              corporate_fare
            </span>
          )}
          <span className="font-body-md text-body-md text-on-surface font-medium">
            {empresa?.razonSocial ?? 'Minera El Sol · Planta Concentradora'}
          </span>
        </div>
        <span className="font-label-sm text-label-sm px-2 py-0.5 rounded bg-surface-container-highest text-primary-fixed-dim uppercase tracking-wider">
          LÍDER SST / EMPRESA
        </span>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="flex flex-col text-right">
            <span className="font-body-sm text-body-sm text-on-surface font-medium">
              Ing. Roberto Mendoza
            </span>
            <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
              Supervisor Titular SST
            </span>
          </div>
          <div className="w-8 h-8 rounded-full bg-apollo-azul flex items-center justify-center">
            <span className="material-symbols-outlined text-on-primary text-[18px]">person</span>
          </div>
        </div>
      </div>
    </header>
  )
}
