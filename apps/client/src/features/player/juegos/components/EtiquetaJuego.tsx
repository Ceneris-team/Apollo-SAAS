import type { IconoJuego } from '@apollo/schemas'
import {
  CircleCheck,
  CircleX,
  Ear,
  Eye,
  FileText,
  Glasses,
  Hand,
  HardHat,
  Headphones,
  Lock,
  Power,
  ShieldCheck,
  TriangleAlert,
  Wrench,
  Zap,
  ZapOff,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const iconos: Record<IconoJuego, LucideIcon> = {
  'hard-hat': HardHat,
  headphones: Headphones,
  glasses: Glasses,
  eye: Eye,
  hand: Hand,
  ear: Ear,
  'shield-check': ShieldCheck,
  lock: Lock,
  power: Power,
  zap: Zap,
  'zap-off': ZapOff,
  'triangle-alert': TriangleAlert,
  'circle-check': CircleCheck,
  'circle-x': CircleX,
  'file-text': FileText,
  wrench: Wrench,
}

export function EtiquetaJuego({ texto, icono }: { texto: string; icono?: IconoJuego }) {
  const Icono = icono ? iconos[icono] : undefined
  return (
    <span className="ht18-etiqueta">
      {Icono && <Icono size={17} aria-hidden="true" />}
      <span>{texto}</span>
    </span>
  )
}
