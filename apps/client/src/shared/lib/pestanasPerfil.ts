import { Bell, ShieldCheck, UserRound } from 'lucide-react'

export const PESTANAS_PERFIL = [
  { id: 'datos', etiqueta: 'Datos personales', icono: UserRound },
  { id: 'seguridad', etiqueta: 'Seguridad', icono: ShieldCheck },
  { id: 'notificaciones', etiqueta: 'Notificaciones', icono: Bell },
] as const
