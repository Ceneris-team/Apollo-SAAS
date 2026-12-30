import type {
  AmbitoBitacoraDto,
  OpcionAccionBitacoraDto,
  TipoAccionBitacora,
} from '@apollo/shared/src/dtos/bitacora.dto';

/**
 * HU-73: política de conservación mínima propuesta (5 años, alineada con
 * obligaciones de auditoría SST Ley 29783 en Perú; registros inmutables).
 */
export const RETENCION_BITACORA_ANIOS = 5;

export interface DefinicionAccionBitacora {
  codigo: TipoAccionBitacora;
  etiqueta: string;
  ambito: AmbitoBitacoraDto;
  visibleParaAdminEmpresa: boolean;
  visibleParaSuperadmin: boolean;
}

export const CATALOGO_ACCIONES_BITACORA: Record<TipoAccionBitacora, DefinicionAccionBitacora> = {
  EMPRESA_CREADA: {
    codigo: 'EMPRESA_CREADA',
    etiqueta: 'Creación de empresa',
    ambito: 'PLATAFORMA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  EMPRESA_SUSPENDIDA: {
    codigo: 'EMPRESA_SUSPENDIDA',
    etiqueta: 'Suspensión de empresa',
    ambito: 'PLATAFORMA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  EMPRESA_REACTIVADA: {
    codigo: 'EMPRESA_REACTIVADA',
    etiqueta: 'Reactivación de empresa',
    ambito: 'PLATAFORMA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  PLAN_LIMITES_ACTUALIZADOS: {
    codigo: 'PLAN_LIMITES_ACTUALIZADOS',
    etiqueta: 'Cambio de plan o límites',
    ambito: 'PLATAFORMA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  ADMIN_EMPRESA_CREADO: {
    codigo: 'ADMIN_EMPRESA_CREADO',
    etiqueta: 'Asignación de administrador de empresa',
    ambito: 'PLATAFORMA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  PASSWORD_ADMIN_RESTABLECIDO: {
    codigo: 'PASSWORD_ADMIN_RESTABLECIDO',
    etiqueta: 'Restablecimiento de contraseña de administrador',
    ambito: 'PLATAFORMA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  TEMA_EMPRESA_ACTUALIZADO: {
    codigo: 'TEMA_EMPRESA_ACTUALIZADO',
    etiqueta: 'Actualización de tema de marca',
    ambito: 'PLATAFORMA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  ACCESO_DOCUMENTO_IDENTIDAD: {
    codigo: 'ACCESO_DOCUMENTO_IDENTIDAD',
    etiqueta: 'Acceso a documento de identidad',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: false,
  },
  IDENTIDAD_APROBADA: {
    codigo: 'IDENTIDAD_APROBADA',
    etiqueta: 'Aprobación de identidad',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: false,
  },
  IDENTIDAD_RECHAZADA: {
    codigo: 'IDENTIDAD_RECHAZADA',
    etiqueta: 'Rechazo de identidad',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: false,
  },
  USUARIO_CREADO: {
    codigo: 'USUARIO_CREADO',
    etiqueta: 'Creación de usuario',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: false,
  },
  USUARIO_EDITADO: {
    codigo: 'USUARIO_EDITADO',
    etiqueta: 'Edición de usuario',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  USUARIO_DESACTIVADO: {
    codigo: 'USUARIO_DESACTIVADO',
    etiqueta: 'Desactivación de usuario',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  USUARIO_REACTIVADO: {
    codigo: 'USUARIO_REACTIVADO',
    etiqueta: 'Reactivación de usuario',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: true,
  },
  PASSWORD_USUARIO_RESTABLECIDO: {
    codigo: 'PASSWORD_USUARIO_RESTABLECIDO',
    etiqueta: 'Restablecimiento de contraseña de usuario',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: false,
  },
  PUESTO_USUARIO_CAMBIADO: {
    codigo: 'PUESTO_USUARIO_CAMBIADO',
    etiqueta: 'Cambio de puesto de trabajador',
    ambito: 'EMPRESA',
    visibleParaAdminEmpresa: true,
    visibleParaSuperadmin: false,
  },
};

export function esTipoAccionBitacora(valor: string): valor is TipoAccionBitacora {
  return Object.hasOwn(CATALOGO_ACCIONES_BITACORA, valor);
}

export function opcionesAccionParaRol(
  rol: 'SUPERADMIN' | 'ADMINISTRADOR_EMPRESA',
): OpcionAccionBitacoraDto[] {
  return Object.values(CATALOGO_ACCIONES_BITACORA)
    .filter((item) =>
      rol === 'SUPERADMIN' ? item.visibleParaSuperadmin : item.visibleParaAdminEmpresa,
    )
    .map(({ codigo, etiqueta }) => ({ codigo, etiqueta }));
}

const PATRONES_SENSIBLES = [
  /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{20,}/g,
  /\$argon2[a-z]*\$[^\s,;]+/gi,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
  /\b(?:password(?:_?temporal|_?hash)?|contrase(?:ñ|n)a(?:\s+(?:temporal|actual|nueva|inicial))?|clave(?:\s+(?:temporal|actual|nueva|inicial|de\s+acceso))?|token(?:\s+de\s+acceso)?|secret(?:o)?|cookie|api[\s_-]?key)\s*[:=]\s*\S+/gi,
  /\b(?:password|contrase(?:ñ|n)a|clave|token|secret(?:o)?|api[\s_-]?key)(?:\s+(?:temporal|actual|nueva|inicial|de\s+acceso))?\s+(?:es|era|fue|ser[aá])\s+\S+/gi,
  /[?&](?:token|signature|X-Amz-Signature|X-Amz-Credential)=[^&\s]+/gi,
];

const PATRON_ETIQUETA_SIN_SIGNO =
  /\b(password|contrase(?:ñ|n)a|clave|token|secret(?:o)?|api[_-]?key)\s+([^\s,;()]+)/gi;

/**
 * Palabras descriptivas frecuentes tras "contraseña", "clave" o "token" que no
 * representan un secreto literal (evita dañar mensajes propios del sistema).
 */
const PALABRAS_SEGURAS_TRAS_ETIQUETA = new Set([
  'de',
  'del',
  'la',
  'el',
  'al',
  'en',
  'con',
  'sin',
  'para',
  'por',
  'y',
  'o',
  'temporal',
  'emitida',
  'restablecida',
  'nueva',
  'anterior',
  'actual',
  'inicial',
  'expirada',
  'vencida',
  'caducada',
  'invalida',
  'incorrecta',
  'correcta',
  'pendiente',
  'obligatoria',
  'actualizada',
  'cambiada',
  'bloqueada',
  'segura',
  'personal',
  'unica',
  'privada',
  'publica',
  'administrativa',
  'usuario',
  'administrador',
]);

/**
 * HU-73 (CA-4 · DEF-272): elimina caracteres de control y redacta cualquier
 * patrón de credencial, hash, token o enlace firmado antes de persistir o presentar.
 */
export function sanitizarTextoBitacora(texto: string | null | undefined, max = 500): string | null {
  if (!texto) return null;
  let limpio = texto
    .replace(/\p{Cc}/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  if (!limpio) return null;
  for (const patron of PATRONES_SENSIBLES) {
    limpio = limpio.replace(patron, '[DATO REDACTADO]');
  }
  limpio = limpio.replace(PATRON_ETIQUETA_SIN_SIGNO, (coincidencia, _etiqueta, valor: string) => {
    const normalizado = normalizarBusquedaBitacora(valor.replace(/[.,;:!?«»"'`]+$/g, ''));
    if (!normalizado || PALABRAS_SEGURAS_TRAS_ETIQUETA.has(normalizado)) {
      return coincidencia;
    }
    return '[DATO REDACTADO]';
  });
  return limpio.slice(0, max);
}

export function normalizarBusquedaBitacora(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}
