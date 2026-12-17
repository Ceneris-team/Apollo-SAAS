import { claveCatalogo } from '../../organizacion/clave-catalogo';
import { normalizar } from '../nombre-usuario';

/** CA3: máximo de filas de datos por archivo (igual que LIMITE_FILAS_CARGA en @apollo/shared). */
export const LIMITE_FILAS_CARGA = 5000;

export type ClaveColumna =
  | 'nombres'
  | 'apellidos'
  | 'tipoDocumento'
  | 'numeroDocumento'
  | 'rol'
  | 'sede'
  | 'area'
  | 'puesto'
  | 'usuario'
  | 'email';

export interface Columna {
  clave: ClaveColumna;
  titulo: string;
  obligatoria: boolean;
  ayuda: string;
  ancho: number;
}

/** CA1: columnas de la plantilla, en orden. */
export const COLUMNAS: Columna[] = [
  {
    clave: 'nombres',
    titulo: 'Nombres',
    obligatoria: true,
    ayuda: 'Hasta 120 caracteres.',
    ancho: 22,
  },
  {
    clave: 'apellidos',
    titulo: 'Apellidos',
    obligatoria: true,
    ayuda: 'Hasta 120 caracteres.',
    ancho: 24,
  },
  {
    clave: 'tipoDocumento',
    titulo: 'Tipo de documento',
    obligatoria: true,
    ayuda: 'DNI o CE.',
    ancho: 18,
  },
  {
    clave: 'numeroDocumento',
    titulo: 'Número de documento',
    obligatoria: true,
    ayuda: 'DNI: 8 dígitos. CE: 9 a 12 caracteres alfanuméricos. Conserva los ceros iniciales.',
    ancho: 20,
  },
  {
    clave: 'rol',
    titulo: 'Rol',
    obligatoria: true,
    ayuda: 'Trabajador o Supervisor.',
    ancho: 14,
  },
  {
    clave: 'sede',
    titulo: 'Sede',
    obligatoria: true,
    ayuda: 'Nombre de una sede activa de la empresa.',
    ancho: 22,
  },
  {
    clave: 'area',
    titulo: 'Área',
    obligatoria: true,
    ayuda: 'Nombre de un área activa.',
    ancho: 20,
  },
  {
    clave: 'puesto',
    titulo: 'Puesto',
    obligatoria: true,
    ayuda: 'Nombre de un puesto activo que pertenezca al área.',
    ancho: 24,
  },
  {
    clave: 'usuario',
    titulo: 'Usuario (opcional)',
    obligatoria: false,
    ayuda: 'Si se deja vacío, se genera a partir del nombre.',
    ancho: 20,
  },
  {
    clave: 'email',
    titulo: 'Correo (opcional)',
    obligatoria: false,
    ayuda: 'Correo electrónico del usuario.',
    ancho: 28,
  },
];

/** CA1: fila de ejemplo. Si se sube sin borrarla, se ignora. */
export const FILA_EJEMPLO: Record<ClaveColumna, string> = {
  nombres: 'Juan Carlos',
  apellidos: 'Ejemplo Borrar',
  tipoDocumento: 'DNI',
  numeroDocumento: '00000000',
  rol: 'Trabajador',
  sede: 'Sede principal',
  area: 'Producción',
  puesto: 'Operario',
  usuario: '',
  email: '',
};

/** «Área (opcional)» → «area»: compara cabeceras sin tildes, mayúsculas ni el sufijo «(opcional)». */
export const normalizarTitulo = (texto: string) =>
  normalizar(texto.replace(/\(opcional\)/i, '')).replace(/\s+/g, ' ');

/**
 * Clave de búsqueda de un nombre de catálogo (sede, área, puesto): sin tildes,
 * mayúsculas ni espacios de más. DEF-29: es la misma regla que el índice único
 * de la base de datos, así la carga nunca confunde dos nombres distintos.
 */
export const claveNombre = claveCatalogo;

export function esFilaEjemplo(fila: Record<ClaveColumna, string>) {
  return (
    fila.numeroDocumento === FILA_EJEMPLO.numeroDocumento &&
    claveNombre(fila.apellidos) === claveNombre(FILA_EJEMPLO.apellidos)
  );
}
