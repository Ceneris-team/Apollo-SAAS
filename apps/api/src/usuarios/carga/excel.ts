import * as ExcelJS from 'exceljs';
import {
  COLUMNAS,
  FILA_EJEMPLO,
  LIMITE_FILAS_CARGA,
  type Columna,
} from './columnas';

const COLOR_CABECERA = 'FF0F2741';
const NOMBRE_HOJA = 'Usuarios';

export interface Catalogos {
  sedes: string[];
  areas: string[];
  puestos: string[];
}

function estiloCabecera(fila: ExcelJS.Row) {
  fila.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  fila.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: COLOR_CABECERA },
  };
  fila.alignment = { vertical: 'middle' };
  fila.height = 22;
}

/** Lista desplegable que apunta a una columna de la hoja oculta «Listas». */
function listaDesplegable(
  hoja: ExcelJS.Worksheet,
  letra: string,
  rango: string | null,
  mensaje: string,
) {
  if (!rango) return;
  // `dataValidations` existe en exceljs pero no está en sus tipos; acepta un rango entero.
  const validaciones = (
    hoja as unknown as {
      dataValidations: {
        add: (rango: string, v: ExcelJS.DataValidation) => void;
      };
    }
  ).dataValidations;
  validaciones.add(`${letra}2:${letra}${LIMITE_FILAS_CARGA + 1}`, {
    type: 'list',
    allowBlank: true,
    formulae: [rango],
    showErrorMessage: true,
    errorStyle: 'warning',
    errorTitle: 'Valor no reconocido',
    error: mensaje,
  });
}

const letraDe = (clave: Columna['clave']) =>
  String.fromCharCode(65 + COLUMNAS.findIndex((c) => c.clave === clave));

/**
 * CA1: plantilla con las columnas requeridas, una fila de ejemplo, listas
 * desplegables con los catálogos activos de la empresa e instrucciones.
 */
export async function generarPlantilla(catalogos: Catalogos) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Apollo';

  const hoja = libro.addWorksheet(NOMBRE_HOJA, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  hoja.columns = COLUMNAS.map((c) => ({
    header: c.titulo,
    key: c.clave,
    width: c.ancho,
  }));
  estiloCabecera(hoja.getRow(1));
  COLUMNAS.forEach((c, i) => {
    hoja.getCell(1, i + 1).note =
      `${c.obligatoria ? 'Obligatorio' : 'Opcional'}. ${c.ayuda}`;
  });
  // Texto: Excel no debe quitar los ceros iniciales del DNI.
  hoja.getColumn('numeroDocumento').numFmt = '@';
  const ejemplo = hoja.addRow(FILA_EJEMPLO);
  ejemplo.font = { italic: true, color: { argb: 'FF64748B' } };

  // Hoja oculta con los valores válidos para las listas desplegables.
  const listas = libro.addWorksheet('Listas', { state: 'hidden' });
  const columnasListas: [string, string[]][] = [
    ['Tipo de documento', ['DNI', 'CE']],
    ['Rol', ['Trabajador', 'Supervisor']],
    ['Sedes', catalogos.sedes],
    ['Áreas', catalogos.areas],
    ['Puestos', catalogos.puestos],
  ];
  const rangos = columnasListas.map(([titulo, valores], i) => {
    const letra = String.fromCharCode(65 + i);
    listas.getCell(`${letra}1`).value = titulo;
    valores.forEach((v, j) => (listas.getCell(`${letra}${j + 2}`).value = v));
    return valores.length
      ? `Listas!$${letra}$2:$${letra}$${valores.length + 1}`
      : null;
  });
  listaDesplegable(hoja, letraDe('tipoDocumento'), rangos[0], 'Usa DNI o CE.');
  listaDesplegable(
    hoja,
    letraDe('rol'),
    rangos[1],
    'Usa Trabajador o Supervisor.',
  );
  listaDesplegable(
    hoja,
    letraDe('sede'),
    rangos[2],
    'La sede no está entre las sedes activas de tu empresa.',
  );
  listaDesplegable(
    hoja,
    letraDe('area'),
    rangos[3],
    'El área no está entre las áreas activas de tu empresa.',
  );
  listaDesplegable(
    hoja,
    letraDe('puesto'),
    rangos[4],
    'El puesto no está entre los puestos activos de tu empresa.',
  );

  const instrucciones = libro.addWorksheet('Instrucciones');
  instrucciones.columns = [{ width: 26 }, { width: 14 }, { width: 70 }];
  instrucciones.addRow(['Carga masiva de usuarios']).font = {
    bold: true,
    size: 14,
  };
  instrucciones.addRow([]);
  for (const texto of [
    `1. Completa la hoja «${NOMBRE_HOJA}»: una fila por usuario, desde la fila 2.`,
    '2. La fila de ejemplo (en gris) se ignora al subir el archivo; puedes borrarla.',
    `3. Máximo ${LIMITE_FILAS_CARGA.toLocaleString('es-PE')} usuarios por archivo.`,
    '4. Si el DNI o CE ya está registrado en tu empresa, la fila se omite.',
    '5. Las filas con errores no se crean; al terminar podrás descargar un reporte con el motivo de cada una.',
    '6. Las contraseñas temporales se entregan en un archivo Excel protegido con clave.',
  ]) {
    instrucciones.addRow([texto]);
  }
  instrucciones.addRow([]);
  estiloCabecera(
    instrucciones.addRow(['Columna', 'Obligatoria', 'Descripción']),
  );
  for (const c of COLUMNAS)
    instrucciones.addRow([c.titulo, c.obligatoria ? 'Sí' : 'No', c.ayuda]);

  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** APO-46: reporte con el motivo de cada fila no creada y sus datos originales. */
export async function generarReporte(
  filas: {
    fila: number;
    estado: string;
    motivo: string;
    datos: Record<string, string>;
  }[],
) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Reporte', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  hoja.columns = [
    { header: 'Fila', key: 'fila', width: 8 },
    { header: 'Resultado', key: 'estado', width: 12 },
    { header: 'Motivo', key: 'motivo', width: 60 },
    ...COLUMNAS.map((c) => ({
      header: c.titulo,
      key: c.clave,
      width: c.ancho,
    })),
  ];
  estiloCabecera(hoja.getRow(1));
  for (const f of filas) {
    hoja.addRow({
      fila: f.fila,
      estado: f.estado === 'OMITIDA' ? 'Omitida' : 'Error',
      motivo: f.motivo,
      ...f.datos,
    });
  }
  hoja.getColumn('motivo').alignment = { wrapText: true, vertical: 'top' };
  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** Detalle de conversación 1: usuarios creados con su contraseña temporal. */
export async function generarArchivoContrasenas(
  usuarios: {
    nombres: string;
    apellidos: string;
    numeroDocumento: string;
    usuario: string;
    password: string;
  }[],
) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Contraseñas', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  hoja.columns = [
    { header: 'Nombres', key: 'nombres', width: 22 },
    { header: 'Apellidos', key: 'apellidos', width: 24 },
    { header: 'Número de documento', key: 'numeroDocumento', width: 20 },
    { header: 'Usuario', key: 'usuario', width: 20 },
    { header: 'Contraseña temporal', key: 'password', width: 22 },
  ];
  estiloCabecera(hoja.getRow(1));
  usuarios.forEach((u) => hoja.addRow(u));
  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** Texto visible de una celda, sea texto, número, enlace, texto enriquecido o fórmula. */
export function textoCelda(celda: ExcelJS.Cell): string {
  const valor = celda.value;
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number')
    return Number.isInteger(valor) ? String(valor) : String(valor);
  if (typeof valor === 'string') return valor;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if (typeof valor === 'object') {
    if ('richText' in valor) return valor.richText.map((t) => t.text).join('');
    if ('text' in valor && typeof valor.text === 'string') return valor.text;
    if ('result' in valor) {
      const { result } = valor;
      if (
        typeof result === 'string' ||
        typeof result === 'number' ||
        typeof result === 'boolean'
      )
        return String(result);
      if (result instanceof Date) return result.toISOString().slice(0, 10);
    }
  }
  return celda.text ?? '';
}

export { NOMBRE_HOJA };
