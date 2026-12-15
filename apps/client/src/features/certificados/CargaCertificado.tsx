import type { ReactNode } from 'react'
import { EstadoCarga } from '../../shared/components/ui/Carga'
import './certificado.css'

export function CargaCertificado({
  documento,
  navegacion,
}: {
  documento: boolean
  navegacion?: ReactNode
}) {
  return (
    <main className="cert-app">
      {navegacion}
      <section className={documento ? 'cert-documento-cargando' : 'cert-verificacion'}>
        <EstadoCarga mensaje={documento ? 'Cargando certificado…' : 'Cargando verificación…'} />
        {documento ? (
          <div aria-hidden="true" className="cert-esqueleto">
            <div className="cert-esqueleto-sello motion-safe:animate-pulse" />
            <div className="cert-esqueleto-titulo motion-safe:animate-pulse" />
            <div className="cert-esqueleto-linea motion-safe:animate-pulse" />
            <div className="cert-esqueleto-nombre motion-safe:animate-pulse" />
            <div className="cert-esqueleto-linea motion-safe:animate-pulse" />
            <div className="cert-esqueleto-pie">
              <div className="cert-esqueleto-qr motion-safe:animate-pulse" />
              <div className="cert-esqueleto-firma motion-safe:animate-pulse" />
            </div>
          </div>
        ) : (
          <div aria-hidden="true" className="cert-esqueleto-verificacion">
            <div className="cert-esqueleto-titulo motion-safe:animate-pulse" />
            <div className="cert-esqueleto-linea motion-safe:animate-pulse" />
            <div className="cert-esqueleto-firma motion-safe:animate-pulse" />
          </div>
        )}
      </section>
    </main>
  )
}
