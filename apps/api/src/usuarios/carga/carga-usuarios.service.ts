import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import officeCrypto from 'officecrypto-tool';
import type { UsuarioSesion } from '../../auth/decoradores';
import { hashPassword } from '../../auth/password';
import { BitacoraService } from '../../bitacora/bitacora.service';
import { generarPasswordTemporal } from '../../empresas/empresas.service';
import { Prisma, type Rol } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { LimitesService } from '../../limites/limites.service';
import { LimiteAlcanzadoException } from '../../limites/politica';
import { estadoSede, hoyEnPeru, ordenarPorNombre } from '../../sedes/sedes.service';
import {
  claveNombre,
  COLUMNAS,
  esFilaEjemplo,
  LIMITE_FILAS_CARGA,
  normalizarTitulo,
  type ClaveColumna,
} from './columnas';
import {
  generarArchivoContrasenas,
  generarPlantilla,
  generarReporte,
  NOMBRE_HOJA,
  textoCelda,
} from './excel';
import { type Contexto, type FilaLeida, type FilaNoCreada, validarFilas } from './validar-filas';
import { catalogoEliminado } from '../usuarios.service';

/** P2002: dato repetido; P2003: sede, área o puesto eliminado entre la validación y el guardado. */
const esChoqueConcurrente = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  (error.code === 'P2002' || error.code === 'P2003');

/** Tamaño máximo del archivo: 5,000 filas ocupan bastante menos. */
export const MAX_BYTES_ARCHIVO = 10 * 1024 * 1024;

export const MSJ_SIN_ARCHIVO = 'Selecciona el archivo Excel con los usuarios';
export const MSJ_NO_XLSX =
  'El archivo debe ser un Excel .xlsx. Si está protegido con contraseña o es .xls, guárdalo como .xlsx sin contraseña';
export const MSJ_ILEGIBLE = 'No se pudo leer el archivo. Verifica que sea un Excel .xlsx válido';
export const MSJ_SIN_FILAS = 'El archivo no tiene usuarios para cargar';
export const msjLimite = (filas: number) =>
  `El archivo tiene ${filas.toLocaleString('es-PE')} filas con datos y el límite es de ${LIMITE_FILAS_CARGA.toLocaleString('es-PE')} por carga. Divídelo en varios archivos`;
export const msjFaltanColumnas = (titulos: string[]) =>
  `Faltan columnas obligatorias: ${titulos.join(', ')}. Descarga la plantilla y usa sus columnas`;
export const MSJ_CHOQUE_CONCURRENTE =
  'Se registró otro usuario con el mismo documento, usuario o correo mientras se procesaba el archivo';

/** Un .xlsx es un ZIP («PK»). Un .xls o un .xlsx cifrado es un archivo OLE. */
const esZip = (b: Buffer) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b;

/**
 * Lee la hoja de usuarios. CA3: con más de LIMITE_FILAS_CARGA filas con datos se
 * rechaza la carga completa, antes de validar o crear nada.
 */
export async function leerFilas(buffer: Buffer): Promise<FilaLeida[]> {
  if (!esZip(buffer)) throw new BadRequestException(MSJ_NO_XLSX);
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new BadRequestException(MSJ_ILEGIBLE);
  }
  const hoja =
    libro.getWorksheet(NOMBRE_HOJA) ?? libro.worksheets.find((h) => h.state !== 'hidden');
  if (!hoja) throw new BadRequestException(MSJ_SIN_FILAS);

  // Columnas por su título (en cualquier orden); las opcionales pueden faltar.
  const indice = new Map<ClaveColumna, number>();
  const porTitulo = new Map(COLUMNAS.map((c) => [normalizarTitulo(c.titulo), c.clave]));
  hoja.getRow(1).eachCell((celda, n) => {
    const clave = porTitulo.get(normalizarTitulo(textoCelda(celda)));
    if (clave && !indice.has(clave)) indice.set(clave, n);
  });
  const faltan = COLUMNAS.filter((c) => c.obligatoria && !indice.has(c.clave)).map((c) => c.titulo);
  if (faltan.length) throw new BadRequestException(msjFaltanColumnas(faltan));

  const filas: FilaLeida[] = [];
  hoja.eachRow({ includeEmpty: false }, (row, numero) => {
    if (numero === 1) return;
    const datos = Object.fromEntries(
      COLUMNAS.map((c) => {
        const n = indice.get(c.clave);
        return [c.clave, n ? textoCelda(row.getCell(n)).trim() : ''];
      }),
    ) as Record<ClaveColumna, string>;
    // Excel guarda «01234567» como el número 1234567: solo en ese caso se recuperan los ceros del DNI.
    const celdaDoc = row.getCell(indice.get('numeroDocumento')!);
    if (
      typeof celdaDoc.value === 'number' &&
      normalizarTitulo(datos.tipoDocumento) === 'dni' &&
      /^\d{1,7}$/.test(datos.numeroDocumento)
    ) {
      datos.numeroDocumento = datos.numeroDocumento.padStart(8, '0');
    }
    // Filas sin ningún dato (p. ej. solo con formato) o la fila de ejemplo de la plantilla.
    if (Object.values(datos).every((v) => !v) || esFilaEjemplo(datos)) return;
    filas.push({ fila: numero, datos });
  });
  if (filas.length > LIMITE_FILAS_CARGA) throw new BadRequestException(msjLimite(filas.length));
  if (!filas.length) throw new BadRequestException(MSJ_SIN_FILAS);
  return filas;
}

/** Hashes en tandas para no encolar miles de cálculos de argon2 a la vez. */
async function hashearEnTandas(passwords: string[], tanda = 64) {
  const hashes: string[] = [];
  for (let i = 0; i < passwords.length; i += tanda) {
    hashes.push(...(await Promise.all(passwords.slice(i, i + tanda).map(hashPassword))));
  }
  return hashes;
}

/** HU-09: carga masiva de usuarios desde Excel. */
@Injectable()
export class CargaUsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limites: LimitesService,
    @Optional() private readonly bitacora?: BitacoraService,
  ) {}

  /** CA1: plantilla con los catálogos activos de la empresa en listas desplegables. */
  async plantilla(empresaId: string) {
    const hoy = hoyEnPeru();
    const [sedes, areas, puestos] = await Promise.all([
      this.prisma.sede.findMany({
        where: { empresaId },
        select: {
          nombre: true,
          activa: true,
          vigenciaDesde: true,
          vigenciaHasta: true,
        },
      }),
      this.prisma.area.findMany({
        where: { empresaId, activa: true },
        select: { nombre: true },
      }),
      this.prisma.puesto.findMany({
        where: { empresaId, activo: true, area: { activa: true } },
        select: { nombre: true },
      }),
    ]);
    const nombres = (lista: { nombre: string }[]) => ordenarPorNombre(lista).map((x) => x.nombre);
    return generarPlantilla({
      sedes: nombres(sedes.filter((s) => estadoSede(s, hoy) === 'ACTIVA')),
      areas: nombres(areas),
      puestos: nombres(puestos),
    });
  }

  /** CA2 y CA4: crea solo las filas válidas y devuelve el resumen, el reporte y las contraseñas. */
  async procesar(
    empresaId: string,
    archivo: Express.Multer.File | undefined,
    actor?: UsuarioSesion,
  ) {
    if (!archivo?.buffer?.length) throw new BadRequestException(MSJ_SIN_ARCHIVO);
    const filas = await leerFilas(archivo.buffer);
    const { validas, noCreadas } = validarFilas(filas, await this.contexto(empresaId));
    // HU-03: si el lote completo no cabe en el plan se rechaza entero, antes de
    // hashear contraseñas. Una carga a medias confundiría más que ayudaría.
    if (validas.length) await this.limites.verificar(empresaId, 'USUARIOS', validas.length);

    const passwords = validas.map(() => generarPasswordTemporal());
    const hashes = await hashearEnTandas(passwords);
    const datos = validas.map((v, i) => ({
      ...v.usuario,
      empresaId,
      passwordHash: hashes[i],
      debeCambiarPassword: true,
    }));

    const construirEvento = (u: {
      id: string;
      nombres: string;
      apellidos: string;
      usuario: string;
      rol: Rol;
    }) => ({
      ambito: 'EMPRESA' as const,
      empresaId,
      actor: actor!,
      accion: 'USUARIO_CREADO' as const,
      recursoTipo: 'USUARIO',
      recursoId: u.id,
      recursoEtiqueta: `${u.nombres} ${u.apellidos} (${u.usuario})`,
      detalle: `Alta por carga masiva desde Excel · Rol: ${u.rol === 'SUPERVISOR' ? 'Supervisor' : 'Trabajador'}`,
    });

    const creadas = new Set<number>();
    try {
      // Todo o nada por tandas en una sola transacción: lo normal es que no haya choques.
      // DEF-269 y DEF-270: los eventos de bitácora se registran en la misma transacción.
      if (datos.length)
        await this.limites.conLimite(empresaId, 'USUARIOS', datos.length, async (tx) => {
          const insertados: {
            id: string;
            nombres: string;
            apellidos: string;
            usuario: string;
            rol: Rol;
          }[] = [];
          for (let i = 0; i < datos.length; i += 1000) {
            const tanda = datos.slice(i, i + 1000);
            if (actor && this.bitacora) {
              const lote = await tx.usuario.createManyAndReturn({
                data: tanda,
                select: { id: true, nombres: true, apellidos: true, usuario: true, rol: true },
              });
              insertados.push(...lote);
            } else {
              await tx.usuario.createMany({ data: tanda });
            }
          }
          if (actor && this.bitacora && insertados.length > 0) {
            await this.bitacora.registrarVarios(insertados.map(construirEvento), tx);
          }
        });
      validas.forEach((_, i) => creadas.add(i));
    } catch (error) {
      if (!esChoqueConcurrente(error)) throw error;
      // Alguien registró un dato igual, o eliminó una sede, un área o un puesto
      // (DEF-31), mientras tanto: se crean una por una para saber cuáles fallan.
      for (const [i, d] of datos.entries()) {
        try {
          await this.limites.conLimite(empresaId, 'USUARIOS', 1, async (tx) => {
            const creado = await tx.usuario.create({
              data: d,
              select: { id: true, nombres: true, apellidos: true, usuario: true, rol: true },
            });
            if (actor && this.bitacora) {
              await this.bitacora.registrar(construirEvento(creado), tx);
            }
            return creado;
          });
          creadas.add(i);
        } catch (e) {
          const limite = e instanceof LimiteAlcanzadoException;
          if (!limite && !esChoqueConcurrente(e)) throw e;
          noCreadas.push({
            fila: validas[i].fila,
            datos: validas[i].datos,
            estado: 'ERROR',
            motivo: limite ? e.message : (catalogoEliminado(e)?.message ?? MSJ_CHOQUE_CONCURRENTE),
          });
        }
      }
      noCreadas.sort((a, b) => a.fila - b.fila);
    }

    const creados = validas
      .map((v, i) => ({ ...v.usuario, password: passwords[i], i }))
      .filter((u) => creadas.has(u.i));
    return {
      totalFilas: filas.length,
      creados: creados.length,
      omitidos: noCreadas.filter((f) => f.estado === 'OMITIDA').length,
      conError: noCreadas.filter((f) => f.estado === 'ERROR').length,
      noCreadas: noCreadas.map(({ fila, estado, motivo, datos: d }) => ({
        fila,
        estado,
        motivo,
        nombres: d.nombres,
        apellidos: d.apellidos,
        numeroDocumento: d.numeroDocumento,
      })),
      reporte: noCreadas.length ? (await generarReporte(noCreadas)).toString('base64') : null,
      contrasenas: creados.length ? await this.cifrarContrasenas(creados) : null,
    };
  }

  /**
   * Detalle de conversación 1: Excel cifrado con una clave aleatoria. Ni el
   * archivo ni la clave se guardan: se entregan una sola vez.
   */
  private async cifrarContrasenas(usuarios: Parameters<typeof generarArchivoContrasenas>[0]) {
    const clave = generarPasswordTemporal(12);
    const archivo = officeCrypto.encrypt(await generarArchivoContrasenas(usuarios), {
      password: clave,
    });
    return { archivo: archivo.toString('base64'), clave };
  }

  private async contexto(empresaId: string): Promise<Contexto> {
    const hoy = hoyEnPeru();
    const [sedes, areas, puestos, usuarios] = await Promise.all([
      this.prisma.sede.findMany({
        where: { empresaId },
        select: {
          id: true,
          nombre: true,
          activa: true,
          vigenciaDesde: true,
          vigenciaHasta: true,
        },
      }),
      this.prisma.area.findMany({
        where: { empresaId },
        select: { id: true, nombre: true, activa: true },
      }),
      this.prisma.puesto.findMany({
        where: { empresaId },
        select: { id: true, nombre: true, activo: true, areaId: true },
      }),
      this.prisma.usuario.findMany({
        where: { empresaId },
        select: {
          usuario: true,
          email: true,
          tipoDocumento: true,
          numeroDocumento: true,
        },
      }),
    ]);
    return {
      sedes: new Map(
        sedes.map((s) => [
          claveNombre(s.nombre),
          {
            id: s.id,
            nombre: s.nombre,
            disponible: estadoSede(s, hoy) === 'ACTIVA',
          },
        ]),
      ),
      areas: new Map(areas.map((a) => [claveNombre(a.nombre), a])),
      puestos: new Map(puestos.map((p) => [claveNombre(p.nombre), p])),
      documentos: new Set(
        usuarios
          .filter((u) => u.tipoDocumento && u.numeroDocumento)
          .map((u) => `${u.tipoDocumento}:${u.numeroDocumento}`),
      ),
      usuarios: new Set(usuarios.map((u) => u.usuario)),
      emails: new Set(usuarios.flatMap((u) => (u.email ? [u.email.toLowerCase()] : []))),
    };
  }
}

export type { FilaNoCreada };
