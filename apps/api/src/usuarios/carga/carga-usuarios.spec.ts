import { LimiteAlcanzadoException } from '../../limites/politica';
import { BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import officeCrypto from 'officecrypto-tool';
import { Prisma } from '../../generated/prisma/client';
import {
  CargaUsuariosService,
  leerFilas,
  MSJ_CHOQUE_CONCURRENTE,
  MSJ_NO_XLSX,
  MSJ_SIN_FILAS,
  msjLimite,
} from './carga-usuarios.service';
import { COLUMNAS, FILA_EJEMPLO, LIMITE_FILAS_CARGA } from './columnas';
import { normalizarDocumento, validarFilas, type Contexto, type DatosFila } from './validar-filas';

/** HU-03: límites sin tope; ejecuta la acción con el mismo mock de BD. */
const limitesLibres = (db: unknown) => ({
  verificar: jest.fn(),
  conLimite: jest.fn((_e: string, _r: string, _n: unknown, accion: (tx: unknown) => unknown) =>
    accion(db),
  ),
});

const SEDE = '11111111-1111-4111-8111-111111111111';
const AREA = '22222222-2222-4222-8222-222222222222';
const OTRA_AREA = '55555555-5555-4555-8555-555555555555';
const PUESTO = '33333333-3333-4333-8333-333333333333';

const fila = (extra: Partial<DatosFila> = {}): DatosFila => ({
  nombres: 'Ana María',
  apellidos: 'Pérez Rojas',
  tipoDocumento: 'DNI',
  numeroDocumento: '12345678',
  rol: 'Trabajador',
  sede: 'Planta Lurín',
  area: 'Producción',
  puesto: 'Operario',
  usuario: '',
  email: '',
  ...extra,
});

const contexto = (extra: Partial<Contexto> = {}): Contexto => ({
  sedes: new Map([['planta lurin', { id: SEDE, nombre: 'Planta Lurín', disponible: true }]]),
  areas: new Map([
    ['produccion', { id: AREA, nombre: 'Producción', activa: true }],
    ['almacen', { id: OTRA_AREA, nombre: 'Almacén', activa: true }],
  ]),
  puestos: new Map([['operario', { id: PUESTO, nombre: 'Operario', activo: true, areaId: AREA }]]),
  documentos: new Set(),
  usuarios: new Set(),
  emails: new Set(),
  ...extra,
});

/** Arma un .xlsx con las columnas de la plantilla y las filas dadas. */
async function xlsx(filas: Partial<DatosFila>[], columnas = COLUMNAS) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Usuarios');
  hoja.addRow(columnas.map((c) => c.titulo));
  for (const f of filas) hoja.addRow(columnas.map((c) => f[c.clave] ?? ''));
  return Buffer.from(await libro.xlsx.writeBuffer());
}

describe('HU-09: validarFilas', () => {
  const validar = (filas: Partial<DatosFila>[], ctx = contexto()) =>
    validarFilas(
      filas.map((f, i) => ({ fila: i + 2, datos: fila(f) })),
      ctx,
    );

  it('CA2: separa las filas válidas de las inválidas e indica el error de cada una', () => {
    const { validas, noCreadas } = validar([
      {},
      { numeroDocumento: '123', nombres: '' },
      { numeroDocumento: '87654321', sede: 'Inexistente' },
      {
        numeroDocumento: '11112222',
        tipoDocumento: 'Pasaporte',
        rol: 'Gerente',
      },
    ]);
    expect(validas.map((v) => v.fila)).toEqual([2]);
    expect(validas[0].usuario).toMatchObject({
      nombres: 'Ana María',
      tipoDocumento: 'DNI',
      rol: 'TRABAJADOR',
      sedeId: SEDE,
      areaId: AREA,
      puestoId: PUESTO,
      usuario: 'aperez',
      email: null,
    });
    expect(noCreadas).toEqual([
      expect.objectContaining({
        fila: 3,
        estado: 'ERROR',
        motivo: 'Los nombres son obligatorios. El DNI debe tener 8 dígitos',
      }),
      expect.objectContaining({
        fila: 4,
        estado: 'ERROR',
        motivo: 'La sede «Inexistente» no existe en tu empresa',
      }),
      expect.objectContaining({
        fila: 5,
        motivo: 'El tipo de documento debe ser DNI o CE. El rol debe ser Trabajador o Supervisor',
      }),
    ]);
  });

  it('omite los documentos ya registrados o repetidos en el archivo', () => {
    const { validas, noCreadas } = validar(
      [{}, { numeroDocumento: '87654321' }, { numeroDocumento: '87654321', nombres: 'Otro' }],
      contexto({ documentos: new Set(['DNI:12345678']) }),
    );
    expect(validas.map((v) => v.fila)).toEqual([3]);
    expect(noCreadas).toEqual([
      expect.objectContaining({
        fila: 2,
        estado: 'OMITIDA',
        motivo: 'El DNI ya está registrado en tu empresa',
      }),
      expect.objectContaining({
        fila: 4,
        estado: 'OMITIDA',
        motivo: 'El DNI se repite en la fila 3; solo se registra la primera',
      }),
    ]);
  });

  it('acepta CE y deduplica por tipo de documento conservando ceros', () => {
    const { validas, noCreadas } = validar([
      { tipoDocumento: 'CE', numeroDocumento: '001234567' },
      { tipoDocumento: 'CE', numeroDocumento: '001234567' },
      { tipoDocumento: 'CE', numeroDocumento: '12345678' },
    ]);
    expect(validas[0].usuario).toMatchObject({ tipoDocumento: 'CE', numeroDocumento: '001234567' });
    expect(noCreadas.map(({ estado }) => estado)).toEqual(['OMITIDA', 'ERROR']);
  });

  it('aplica las reglas de HU-14 y HU-15: sede, área y puesto disponibles y puesto del área', () => {
    const ctx = contexto({
      sedes: new Map([['planta lurin', { id: SEDE, nombre: 'Planta Lurín', disponible: false }]]),
    });
    expect(validar([{ area: 'almacén' }], ctx).noCreadas[0].motivo).toBe(
      'La sede «Planta Lurín» está inactiva o fuera de su vigencia. El puesto «Operario» no pertenece al área «Almacén»',
    );
  });

  it('compara sede, área y puesto sin tildes ni mayúsculas', () => {
    expect(
      validar([{ sede: 'PLANTA  LURIN', area: 'produccion', puesto: ' operario ' }]).validas,
    ).toHaveLength(1);
  });

  it('genera usuarios únicos y respeta los escritos en el archivo', () => {
    const { validas, noCreadas } = validar(
      [
        { numeroDocumento: '10000001' },
        { numeroDocumento: '10000002', usuario: 'APEREZR' },
        { numeroDocumento: '10000003' },
        { numeroDocumento: '10000004', usuario: 'existe' },
      ],
      contexto({ usuarios: new Set(['existe']) }),
    );
    expect(validas.map((v) => v.usuario.usuario)).toEqual(['aperez', 'aperezr', 'ana.perez']);
    expect(noCreadas[0].motivo).toBe('El usuario «existe» ya existe en tu empresa');
  });

  it('valida el correo y que no se repita', () => {
    const { noCreadas } = validar(
      [
        { email: 'malo@' },
        { numeroDocumento: '10000002', email: 'A@B.PE' },
        { numeroDocumento: '10000003', email: 'a@b.pe' },
        { numeroDocumento: '10000004', email: 'usado@b.pe' },
      ],
      contexto({ emails: new Set(['usado@b.pe']) }),
    );
    expect(noCreadas.map((f) => f.motivo)).toEqual([
      'El correo no es válido',
      'El correo se repite en la fila 3',
      'El correo ya está registrado en tu empresa',
    ]);
  });

  it('quita espacios y pasa a mayúsculas el documento', () => {
    expect(normalizarDocumento(' 00123 4567x ')).toBe('0012345 67X'.replace(' ', ''));
  });
});

describe('HU-09: leerFilas', () => {
  it('lee las filas por el título de sus columnas e ignora vacías y la de ejemplo', async () => {
    const filas = await leerFilas(
      await xlsx([FILA_EJEMPLO, {}, fila(), fila({ numeroDocumento: '87654321' })]),
    );
    expect(filas.map((f) => f.fila)).toEqual([4, 5]);
    expect(filas[0].datos).toEqual(fila());
  });

  it('recupera los ceros de un DNI que Excel guardó como número, pero no de uno escrito como texto', async () => {
    const libro = new ExcelJS.Workbook();
    const hoja = libro.addWorksheet('Usuarios');
    hoja.addRow(COLUMNAS.map((c) => c.titulo));
    hoja.addRow(COLUMNAS.map((c) => (c.clave === 'numeroDocumento' ? 1234567 : fila()[c.clave])));
    hoja.addRow(COLUMNAS.map((c) => (c.clave === 'numeroDocumento' ? '123' : fila()[c.clave])));
    const filas = await leerFilas(Buffer.from(await libro.xlsx.writeBuffer()));
    expect(filas.map((f) => f.datos.numeroDocumento)).toEqual(['01234567', '123']);
  });

  it('CA3: rechaza más de 5,000 filas indicando el límite', async () => {
    const muchas = Array.from({ length: LIMITE_FILAS_CARGA + 1 }, (_, i) => ({
      nombres: `N${i}`,
    }));
    await expect(leerFilas(await xlsx(muchas))).rejects.toThrow(
      new BadRequestException(msjLimite(5001)),
    );
    expect(msjLimite(5001)).toContain('el límite es de 5,000 por carga');
  });

  it('acepta exactamente 5,000 filas', async () => {
    const justas = Array.from({ length: LIMITE_FILAS_CARGA }, (_, i) => ({
      nombres: `N${i}`,
    }));
    await expect(leerFilas(await xlsx(justas))).resolves.toHaveLength(LIMITE_FILAS_CARGA);
  });

  it('exige las columnas obligatorias y un .xlsx', async () => {
    await expect(
      leerFilas(
        await xlsx(
          [fila()],
          COLUMNAS.filter((c) => c.clave !== 'puesto'),
        ),
      ),
    ).rejects.toThrow('Faltan columnas obligatorias: Puesto');
    await expect(leerFilas(Buffer.from('nombre,apellido'))).rejects.toThrow(MSJ_NO_XLSX);
    await expect(leerFilas(await xlsx([]))).rejects.toThrow(MSJ_SIN_FILAS);
  });
});

describe('HU-09: CargaUsuariosService', () => {
  let prisma: any;
  let service: CargaUsuariosService;

  beforeEach(() => {
    prisma = {
      sede: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: SEDE,
            nombre: 'Planta Lurín',
            activa: true,
            vigenciaDesde: null,
            vigenciaHasta: null,
          },
        ]),
      },
      area: {
        findMany: jest.fn().mockResolvedValue([{ id: AREA, nombre: 'Producción', activa: true }]),
      },
      puesto: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: PUESTO, nombre: 'Operario', activo: true, areaId: AREA }]),
      },
      usuario: {
        findMany: jest.fn().mockResolvedValue([
          {
            usuario: 'admin',
            email: null,
            tipoDocumento: 'DNI',
            numeroDocumento: '99999999',
          },
        ]),
        createMany: jest
          .fn()
          .mockImplementation(({ data }) => Promise.resolve({ count: data.length })),
        create: jest.fn().mockResolvedValue({ id: 'x' }),
      },
      $transaction: jest.fn().mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    service = new CargaUsuariosService(prisma, limitesLibres(prisma) as never);
  });

  const subir = async (filas: Partial<DatosFila>[]) =>
    service.procesar('emp1', {
      buffer: await xlsx(filas),
    } as Express.Multer.File);

  it('CA1: la plantilla trae las columnas requeridas y una fila de ejemplo', async () => {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load((await service.plantilla('emp1')) as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Usuarios')!;
    expect((hoja.getRow(1).values as string[]).slice(1)).toEqual(COLUMNAS.map((c) => c.titulo));
    expect(hoja.getRow(2).getCell(1).value).toBe(FILA_EJEMPLO.nombres);
    expect(libro.getWorksheet('Listas')!.getCell('E2').value).toBe('Operario');
  });

  it('CA2 y CA4: crea solo las válidas y resume creados, omitidos y con error', async () => {
    const r = await subir([
      fila(),
      fila({ numeroDocumento: '99999999' }),
      fila({ numeroDocumento: '22223333', puesto: 'Chofer' }),
    ]);
    expect(prisma.usuario.createMany).toHaveBeenCalledTimes(1);
    const creados = prisma.usuario.createMany.mock.calls[0][0].data;
    expect(creados).toHaveLength(1);
    expect(creados[0]).toMatchObject({
      empresaId: 'emp1',
      numeroDocumento: '12345678',
      debeCambiarPassword: true,
    });
    expect(creados[0].passwordHash).toMatch(/^\$argon2id\$/);
    expect(r).toMatchObject({
      totalFilas: 3,
      creados: 1,
      omitidos: 1,
      conError: 1,
    });
    expect(r.noCreadas).toEqual([
      expect.objectContaining({ fila: 3, estado: 'OMITIDA' }),
      expect.objectContaining({
        fila: 4,
        estado: 'ERROR',
        motivo: 'El puesto «Chofer» no existe en tu empresa',
      }),
    ]);

    // Reporte de errores por fila (APO-46).
    const reporte = new ExcelJS.Workbook();
    await reporte.xlsx.load(Buffer.from(r.reporte!, 'base64') as unknown as ArrayBuffer);
    const hoja = reporte.worksheets[0];
    expect(hoja.getRow(3).getCell(1).value).toBe(4);
    expect(hoja.getRow(3).getCell(3).value).toBe('El puesto «Chofer» no existe en tu empresa');
  });

  it('entrega las contraseñas en un Excel cifrado que solo abre con la clave', async () => {
    const r = await subir([fila()]);
    const cifrado = Buffer.from(r.contrasenas!.archivo, 'base64');
    expect(officeCrypto.isEncrypted(cifrado)).toBe(true);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(
      (await officeCrypto.decrypt(cifrado, {
        password: r.contrasenas!.clave,
      })) as unknown as ArrayBuffer,
    );
    const valores = libro.worksheets[0].getRow(2).values as string[];
    expect(valores.slice(1, 5)).toEqual(['Ana María', 'Pérez Rojas', '12345678', 'aperez']);
    expect(valores[5]).toHaveLength(12);
    expect(r.reporte).toBeNull();
  });

  it('si otra persona registra un dato igual mientras tanto, solo esa fila queda con error', async () => {
    prisma.usuario.createMany.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('x', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    prisma.usuario.create.mockResolvedValueOnce({ id: 'a' }).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('x', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const r = await subir([fila(), fila({ numeroDocumento: '22223333' })]);
    expect(r).toMatchObject({ creados: 1, conError: 1 });
    expect(r.noCreadas[0]).toMatchObject({
      fila: 3,
      motivo: MSJ_CHOQUE_CONCURRENTE,
    });
  });

  it('DEF-31: si eliminan el puesto mientras se procesa, esa fila queda con error (no 500)', async () => {
    const fkPuesto = () =>
      new Prisma.PrismaClientKnownRequestError('x', {
        code: 'P2003',
        clientVersion: 'test',
        meta: {
          driverAdapterError: { cause: { constraint: { index: 'usuarios_puesto_id_fkey' } } },
        },
      });
    prisma.usuario.createMany.mockRejectedValueOnce(fkPuesto());
    prisma.usuario.create.mockResolvedValueOnce({ id: 'a' }).mockRejectedValueOnce(fkPuesto());
    const r = await subir([fila(), fila({ numeroDocumento: '22223333' })]);
    expect(r).toMatchObject({ creados: 1, conError: 1 });
    expect(r.noCreadas[0]).toMatchObject({
      fila: 3,
      motivo: 'El puesto seleccionado no existe en tu empresa',
    });
  });

  it('HU-03: si el lote no cabe en el plan se rechaza entero, sin crear a nadie', async () => {
    const limites = {
      verificar: jest
        .fn()
        .mockRejectedValue(
          new LimiteAlcanzadoException(
            { recurso: 'USUARIOS', uso: 250n, limite: 250n, ciclo: '250', plan: 'Estándar' },
            1n,
          ),
        ),
      conLimite: jest.fn(),
    };
    service = new CargaUsuariosService(prisma, limites as never);
    await expect(subir([fila(), fila({ numeroDocumento: '22223333' })])).rejects.toThrow(
      LimiteAlcanzadoException,
    );
    expect(limites.verificar).toHaveBeenCalledWith('emp1', 'USUARIOS', 2);
    expect(limites.conLimite).not.toHaveBeenCalled();
    expect(prisma.usuario.createMany).not.toHaveBeenCalled();
  });

  it('sin archivo responde 400', async () => {
    await expect(service.procesar('emp1', undefined)).rejects.toThrow(BadRequestException);
  });
});
