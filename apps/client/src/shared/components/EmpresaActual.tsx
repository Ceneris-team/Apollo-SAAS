import type { EmpresaSesion } from '../lib/sesion'

/** La empresa viene de la sesión autenticada: nunca es un selector de tenant. */
export function EmpresaActual({ empresa }: { empresa: EmpresaSesion | null | undefined }) {
  if (!empresa) return null
  const iniciales = empresa.razonSocial
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0])
    .join('')
    .toUpperCase()
  return (
    <div className="apollo-company" title={empresa.razonSocial}>
      {empresa.logoUrl ? (
        <img src={empresa.logoUrl} alt="" className="apollo-company__logo object-contain" />
      ) : (
        <span aria-hidden className="apollo-company__logo">
          {iniciales || 'E'}
        </span>
      )}
      <span className="min-w-0">
        <span className="apollo-company__label">Empresa actual</span>
        <span className="apollo-company__name">{empresa.razonSocial}</span>
      </span>
    </div>
  )
}
