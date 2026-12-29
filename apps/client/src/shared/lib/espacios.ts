import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CloudUpload,
  Coins,
  GraduationCap,
  History,
  House,
  Layers,
  MapPin,
  Signature,
  ScanFace,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react'
export type Rol = 'SUPERADMIN' | 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR' | 'TRABAJADOR'

export const INICIO: Record<Rol, string> = {
  SUPERADMIN: '/superadmin',
  ADMINISTRADOR_EMPRESA: '/admin',
  SUPERVISOR: '/supervisor',
  TRABAJADOR: '/trabajador',
}

type Enlace = { etiqueta: string; href: string; Icono: LucideIcon; exacto?: boolean }
type Seccion = { seccion: string; items: Enlace[] }

export const NAVEGACION: Record<Rol, Seccion[]> = {
  SUPERADMIN: [
    {
      seccion: 'Plataforma',
      items: [
        { etiqueta: 'Inicio', href: INICIO.SUPERADMIN, Icono: House, exacto: true },
        { etiqueta: 'Empresas', href: '/superadmin/empresas', Icono: Building2 },
        { etiqueta: 'Consumo', href: '/superadmin/consumo', Icono: Coins },
        { etiqueta: 'Firmas', href: '/superadmin/firmas', Icono: Signature },
        { etiqueta: 'Bitácora', href: '/superadmin/bitacora', Icono: History },
      ],
    },
  ],
  ADMINISTRADOR_EMPRESA: [
    {
      seccion: 'Formación',
      items: [
        { etiqueta: 'Inicio', href: INICIO.ADMINISTRADOR_EMPRESA, Icono: House, exacto: true },
        { etiqueta: 'Capacitaciones', href: '/admin/capacitaciones', Icono: BookOpen },
        { etiqueta: 'Firmas', href: '/admin/firmas', Icono: Signature },
        { etiqueta: 'Contenido IA', href: '/admin/contenido-ia', Icono: Sparkles },
        { etiqueta: 'Evaluación', href: '/admin/evaluacion', Icono: GraduationCap },
      ],
    },
    {
      seccion: 'Organización',
      items: [
        { etiqueta: 'Usuarios', href: '/admin/usuarios', Icono: Users },
        {
          etiqueta: 'Verificar identidad',
          href: '/admin/verificaciones-identidad',
          Icono: ScanFace,
        },
        { etiqueta: 'Sedes', href: '/admin/sedes', Icono: MapPin },
        { etiqueta: 'Áreas y puestos', href: '/admin/areas-puestos', Icono: Layers },
        { etiqueta: 'Archivos', href: '/admin/archivos', Icono: CloudUpload },
        { etiqueta: 'Certificado', href: '/admin/certificado', Icono: Award },
      ],
    },
    {
      seccion: 'Seguimiento',
      items: [
        { etiqueta: 'Reportes', href: '/admin/reportes', Icono: BarChart3 },
        { etiqueta: 'Bitácora', href: '/admin/bitacora', Icono: History },
      ],
    },
  ],
  SUPERVISOR: [
    {
      seccion: 'Equipo',
      items: [
        { etiqueta: 'Inicio', href: INICIO.SUPERVISOR, Icono: House, exacto: true },
        { etiqueta: 'Mi equipo', href: '/supervisor/equipo', Icono: Users },
        {
          etiqueta: 'Verificar identidad',
          href: '/supervisor/verificaciones-identidad',
          Icono: ScanFace,
        },
        { etiqueta: 'Capacitaciones', href: '/supervisor/capacitaciones', Icono: BookOpen },
        { etiqueta: 'Reportes', href: '/supervisor/reportes', Icono: BarChart3 },
        { etiqueta: 'Archivos', href: '/supervisor/archivos', Icono: CloudUpload },
      ],
    },
  ],
  TRABAJADOR: [
    {
      seccion: 'Mi formación',
      items: [
        { etiqueta: 'Inicio', href: INICIO.TRABAJADOR, Icono: House, exacto: true },
        { etiqueta: 'Mis capacitaciones', href: '/trabajador/capacitaciones', Icono: BookOpen },
        {
          etiqueta: 'Mi progreso y constancias',
          href: '/trabajador/progreso',
          Icono: GraduationCap,
        },
      ],
    },
  ],
}

export function esRol(valor: string | undefined): valor is Rol {
  return valor !== undefined && Object.hasOwn(INICIO, valor)
}

export function enlaceActivo(ruta: string, enlace: Enlace) {
  return ruta === enlace.href || (!enlace.exacto && ruta.startsWith(`${enlace.href}/`))
}
