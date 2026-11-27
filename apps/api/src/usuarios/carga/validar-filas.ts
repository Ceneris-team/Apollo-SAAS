import { isEmail } from 'class-validator';
import { CE_REGEX, DNI_REGEX } from '../dto/crear-usuario.dto';
import {
  elegirUsuarioLibre,
  normalizar,
  USUARIO_REGEX,
} from '../nombre-usuario';
import { claveNombre, type ClaveColumna } from './columnas';

export type DatosFila = Record<ClaveColumna, string>;

export interface FilaLeida {
  /** Número de fila en Excel (la cabecera es la 1). */
  fila: number;
  datos: DatosFila;
}

export interface FilaValida {
  fila: number;
  datos: DatosFila;
  usuario: {
    nombres: string;
    apellidos: string;
    tipoDocumento: 'DNI' | 'CE';
    numeroDocumento: string;
    rol: 'TRABAJADOR' | 'SUPERVISOR';
    sedeId: string;
    areaId: string;
    puestoId: string;
    usuario: string;
    email: string | null;
  };
}

export interface FilaNoCreada {
  fila: number;
  estado: 'OMITIDA' | 'ERROR';
  motivo: string;
  datos: DatosFila;
}

/** Lo que ya existe en la empresa, para validar todas las filas en memoria. */
export interface Contexto {
  /** Por claveNombre(nombre). `disponible`: admite usuarios nuevos. */
  sedes: Map<string, { id: string; nombre: string; disponible: boolean }>;
  areas: Map<string, { id: string; nombre: string; activa: boolean }>;
  puestos: Map<
    string,
    { id: string; nombre: string; activo: boolean; areaId: string | null }
  >;
  /** «DNI:12345678» */
  documentos: Set<string>;
  usuarios: Set<string>;
  emails: Set<string>;
}

const TIPOS: Record<string, 'DNI' | 'CE'> = {
  dni: 'DNI',
  ce: 'CE',
  'carne de extranjeria': 'CE',
  'carnet de extranjeria': 'CE',
};
const ROLES: Record<string, 'TRABAJADOR' | 'SUPERVISOR'> = {
  trabajador: 'TRABAJADOR',
  supervisor: 'SUPERVISOR',
};

const limpiar = (texto: string) => texto.trim().replace(/\s+/g, ' ');
const nombreDoc = (tipo: 'DNI' | 'CE') =>
  tipo === 'DNI' ? 'DNI' : 'carné de extranjería';

/** Sin espacios y en mayúsculas. Los ceros que Excel quita a un DNI numérico se recuperan en leerFilas. */
export function normalizarDocumento(numero: string) {
  return numero.replace(/\s+/g, '').toUpperCase();
}

/**
 * CA2: valida cada fila por separado y en memoria (sin tocar la BD), con las
 * mismas reglas que el alta individual (HU-08, HU-14, HU-15). Devuelve las filas
 * que se pueden crear y el motivo de cada una que no.
 */
export function validarFilas(filas: FilaLeida[], ctx: Contexto) {
  const validas: (Omit<FilaValida, 'usuario'> & {
    usuario: Omit<FilaValida['usuario'], 'usuario'> & {
      usuario: string | null;
    };
  })[] = [];
  const noCreadas: FilaNoCreada[] = [];
  // Primera fila del archivo en la que aparece cada documento, usuario o correo.
  const docsArchivo = new Map<string, number>();
  const usuariosArchivo = new Map<string, number>();
  const emailsArchivo = new Map<string, number>();

  for (const { fila, datos } of filas) {
    const errores: string[] = [];
    const nombres = limpiar(datos.nombres);
    const apellidos = limpiar(datos.apellidos);
    if (!nombres) errores.push('Los nombres son obligatorios');
    else if (nombres.length > 120)
      errores.push('Los nombres admiten hasta 120 caracteres');
    if (!apellidos) errores.push('Los apellidos son obligatorios');
    else if (apellidos.length > 120)
      errores.push('Los apellidos admiten hasta 120 caracteres');

    const tipo = TIPOS[normalizar(datos.tipoDocumento)];
    if (!datos.tipoDocumento.trim())
      errores.push('El tipo de documento es obligatorio');
    else if (!tipo) errores.push('El tipo de documento debe ser DNI o CE');

    const numero = normalizarDocumento(datos.numeroDocumento);
    let documentoValido = false;
    if (!numero) errores.push('El número de documento es obligatorio');
    else if (tipo === 'DNI' && !DNI_REGEX.test(numero))
      errores.push('El DNI debe tener 8 dígitos');
    else if (tipo === 'CE' && !CE_REGEX.test(numero))
      errores.push(
        'El carné de extranjería debe tener de 9 a 12 caracteres alfanuméricos',
      );
    else documentoValido = !!tipo;

    // Documento ya registrado o repetido: la fila se omite (no es un error de datos).
    if (documentoValido) {
      const clave = `${tipo}:${numero}`;
      const previa = docsArchivo.get(clave);
      if (ctx.documentos.has(clave)) {
        noCreadas.push({
          fila,
          datos,
          estado: 'OMITIDA',
          motivo: `El ${nombreDoc(tipo)} ya está registrado en tu empresa`,
        });
        continue;
      }
      if (previa !== undefined) {
        noCreadas.push({
          fila,
          datos,
          estado: 'OMITIDA',
          motivo: `El ${nombreDoc(tipo)} se repite en la fila ${previa}; solo se registra la primera`,
        });
        continue;
      }
      docsArchivo.set(clave, fila);
    }

    const rol = ROLES[normalizar(datos.rol)];
    if (!datos.rol.trim()) errores.push('El rol es obligatorio');
    else if (!rol) errores.push('El rol debe ser Trabajador o Supervisor');

    const sede = ctx.sedes.get(claveNombre(datos.sede));
    if (!datos.sede.trim()) errores.push('La sede es obligatoria');
    else if (!sede)
      errores.push(`La sede «${limpiar(datos.sede)}» no existe en tu empresa`);
    else if (!sede.disponible)
      errores.push(
        `La sede «${sede.nombre}» está inactiva o fuera de su vigencia`,
      );

    const area = ctx.areas.get(claveNombre(datos.area));
    if (!datos.area.trim()) errores.push('El área es obligatoria');
    else if (!area)
      errores.push(`El área «${limpiar(datos.area)}» no existe en tu empresa`);
    else if (!area.activa)
      errores.push(`El área «${area.nombre}» está inactiva`);

    const puesto = ctx.puestos.get(claveNombre(datos.puesto));
    if (!datos.puesto.trim()) errores.push('El puesto es obligatorio');
    else if (!puesto)
      errores.push(
        `El puesto «${limpiar(datos.puesto)}» no existe en tu empresa`,
      );
    else if (!puesto.activo)
      errores.push(`El puesto «${puesto.nombre}» está inactivo`);
    else if (area && puesto.areaId !== area.id)
      errores.push(
        `El puesto «${puesto.nombre}» no pertenece al área «${area.nombre}»`,
      );

    const usuario = datos.usuario.trim().toLowerCase() || null;
    if (usuario) {
      if (!USUARIO_REGEX.test(usuario))
        errores.push(
          'El usuario debe tener de 3 a 50 caracteres: minúsculas, números, punto, guion o guion bajo',
        );
      else if (ctx.usuarios.has(usuario))
        errores.push(`El usuario «${usuario}» ya existe en tu empresa`);
      else if (usuariosArchivo.has(usuario))
        errores.push(
          `El usuario «${usuario}» se repite en la fila ${usuariosArchivo.get(usuario)}`,
        );
      else usuariosArchivo.set(usuario, fila);
    }

    const email = datos.email.trim().toLowerCase() || null;
    if (email) {
      if (email.length > 254 || !isEmail(email))
        errores.push('El correo no es válido');
      else if (ctx.emails.has(email))
        errores.push('El correo ya está registrado en tu empresa');
      else if (emailsArchivo.has(email))
        errores.push(
          `El correo se repite en la fila ${emailsArchivo.get(email)}`,
        );
      else emailsArchivo.set(email, fila);
    }

    if (errores.length) {
      noCreadas.push({
        fila,
        datos,
        estado: 'ERROR',
        motivo: errores.join('. '),
      });
      continue;
    }
    validas.push({
      fila,
      datos,
      usuario: {
        nombres,
        apellidos,
        tipoDocumento: tipo,
        numeroDocumento: numero,
        rol,
        sedeId: sede!.id,
        areaId: area!.id,
        puestoId: puesto!.id,
        usuario,
        email,
      },
    });
  }

  // Usuarios que se generan: no pueden chocar con los existentes ni con los escritos en el archivo.
  const ocupados = new Set([...ctx.usuarios, ...usuariosArchivo.keys()]);
  const completas: FilaValida[] = validas.map((v) => {
    const usuario =
      v.usuario.usuario ??
      elegirUsuarioLibre(v.usuario.nombres, v.usuario.apellidos, ocupados);
    ocupados.add(usuario);
    return { ...v, usuario: { ...v.usuario, usuario } };
  });

  return {
    validas: completas,
    noCreadas: noCreadas.sort((a, b) => a.fila - b.fila),
  };
}
