import { BadRequestException } from '@nestjs/common';
import {
  ActualizarCapsulaDto,
  CrearCapsulaDto,
  ReordenarCapsulasDto,
  VersionDto,
} from './capsulas/capsulas.dto';
import { LimiteMaterialDto } from './materiales/materiales.dto';
import { crearValidationPipe, traducirMensaje } from './validacion';

/** Respuesta 400 que daría la API para `cuerpo` contra `dto`. */
async function mensajes(dto: new () => object, cuerpo: unknown): Promise<string[]> {
  try {
    await crearValidationPipe().transform(cuerpo, { type: 'body', metatype: dto });
  } catch (e) {
    expect(e).toBeInstanceOf(BadRequestException);
    return ((e as BadRequestException).getResponse() as { message: string[] }).message;
  }
  throw new Error('Se esperaba un 400');
}

it.each([
  [CrearCapsulaDto, { tipo: 'JUEGO', titulo: 'Actividad', version: null }, 'version'],
  [ActualizarCapsulaDto, { version: null }, 'version'],
  [ActualizarCapsulaDto, { titulo: null }, 'titulo'],
  [VersionDto, { version: null }, 'version'],
] as const)('APO-93: devuelve un 400 en %p con %p', async (dto, cuerpo, campo) => {
  expect(await mensajes(dto, cuerpo)).toEqual([`«${campo}» es obligatorio.`]);
});

it('APO-93: permite omitir campos y limpiar una descripción nullable', async () => {
  const dto = await crearValidationPipe().transform(
    { descripcion: null },
    { type: 'body', metatype: ActualizarCapsulaDto },
  );
  expect(dto.descripcion).toBeNull();
  expect(dto.version).toBeUndefined();
  expect(dto.titulo).toBeUndefined();
});

describe('OBS-24: mensajes de validación en español', () => {
  it.each([
    ['titulo should not be empty', '«titulo» es obligatorio.'],
    [
      'titulo must be shorter than or equal to 120 characters',
      '«titulo» admite hasta 120 caracteres.',
    ],
    ["All ids's elements must be unique", '«ids» no puede tener elementos repetidos.'],
    ['property orden should not exist', 'El campo «orden» no está permitido.'],
    ['version must be an integer number', '«version» debe ser un número entero.'],
    ['inicioSeg must not be less than 0', '«inicioSeg» no puede ser menor que 0.'],
    ['each value in ids must be a UUID', 'Cada elemento de «ids» no es un identificador válido.'],
  ])('«%s»', (original, esperado) => {
    expect(traducirMensaje(original)).toBe(esperado);
  });

  it('deja intactos los mensajes propios', () => {
    expect(traducirMensaje('El RUC debe tener 11 dígitos')).toBe('El RUC debe tener 11 dígitos');
  });

  it('CA-01: título vacío, 121 caracteres, campo no permitido y sin versión → 400 en español', async () => {
    const todos = [
      ...(await mensajes(CrearCapsulaDto, { titulo: '', tipo: 'JUEGO' })),
      ...(await mensajes(CrearCapsulaDto, { titulo: 'x'.repeat(121), tipo: 'JUEGO' })),
      ...(await mensajes(CrearCapsulaDto, { titulo: 'Ok', tipo: 'JUEGO', orden: 2 })),
      ...(await mensajes(ReordenarCapsulasDto, { ids: [] })),
    ];
    expect(todos).toEqual(
      expect.arrayContaining([
        '«titulo» es obligatorio.',
        '«titulo» admite hasta 120 caracteres.',
        'El campo «orden» no está permitido.',
        '«version» es obligatorio.',
      ]),
    );
    for (const m of todos) expect(m).not.toMatch(/\b(should|must|property)\b/);
  });

  it('CA-01: ids duplicados → 400 en español', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const r = await mensajes(ReordenarCapsulasDto, { ids: [id, id], version: 1 });
    expect(r).toContain('«ids» no puede tener elementos repetidos.');
  });

  it('CA-04: el límite de material se informa en GB/MB', async () => {
    expect(await mensajes(LimiteMaterialDto, { maxArchivoBytes: 5_000_000_001 })).toEqual([
      'El límite máximo por archivo es 5 GB (5000 MB).',
    ]);
    await expect(
      crearValidationPipe().transform(
        { maxArchivoBytes: 5_000_000_000 },
        { type: 'body', metatype: LimiteMaterialDto },
      ),
    ).resolves.toMatchObject({ maxArchivoBytes: 5_000_000_000 });
  });

  /**
   * DEF-253 (APO-516): el límite viaja en bytes y la pantalla lo pide en MB, así
   * que ningún mensaje puede hablar de bytes, cualquiera que sea el valor inválido.
   * La prueba anterior solo cubría un límite mayor que 5 GB; por eso no vio el
   * mensaje «El límite debe expresarse en bytes enteros.».
   */
  describe('DEF-253: ningún mensaje del límite habla de bytes', () => {
    const RANGO = 'Ingresa un límite mayor que cero y de hasta 5000 MB (5 GB).';

    it.each([
      ['un decimal', 1.5, RANGO],
      ['un texto', 'mucho', RANGO],
      ['una lista', [1], RANGO],
      ['cero', 0, 'El límite debe ser mayor que cero.'],
      ['un negativo', -1, 'El límite debe ser mayor que cero.'],
      ['más de 5 GB', 5_000_000_001, 'El límite máximo por archivo es 5 GB (5000 MB).'],
    ])('%s da un solo mensaje en español y sin bytes', async (_caso, valor, esperado) => {
      expect(await mensajes(LimiteMaterialDto, { maxArchivoBytes: valor })).toEqual([esperado]);
    });

    /**
     * Con el campo ausente o nulo no hay regla de «obligatorio» en el DTO, así que
     * el pipe responde el primer mensaje propio del campo (hoy, el del tope). No se
     * fija cuál es: lo que CA-04 exige es que esté en español y no hable de bytes.
     */
    it.each([
      ['ausente', {}],
      ['nulo', { maxArchivoBytes: null }],
    ])('el campo %s da un solo mensaje y tampoco habla de bytes', async (_caso, cuerpo) => {
      const r = await mensajes(LimiteMaterialDto, cuerpo);
      expect(r).toHaveLength(1);
      expect(r[0]).not.toMatch(/bytes/i);
      expect(r[0]).toMatch(/MB|GB|cero/);
    });

    it('ningún valor inválido menciona bytes ni deja inglés', async () => {
      for (const valor of [1.5, 'mucho', [1], null, 0, -1, 5_000_000_001]) {
        for (const m of await mensajes(LimiteMaterialDto, { maxArchivoBytes: valor })) {
          expect(m).not.toMatch(/bytes/i);
          expect(m).not.toMatch(/\b(should|must|property)\b/);
          // Si nombra una unidad, es la de la pantalla: MB o GB.
          if (/\b\d+\s*(B|KB|MiB|GiB)\b/.test(m)) throw new Error(`unidad ajena: ${m}`);
        }
      }
    });

    it('el límite válido de 5 GB se sigue aceptando', async () => {
      await expect(
        crearValidationPipe().transform(
          { maxArchivoBytes: 5_000_000_000 },
          { type: 'body', metatype: LimiteMaterialDto },
        ),
      ).resolves.toMatchObject({ maxArchivoBytes: 5_000_000_000 });
    });
  });

  it('DEF-66: un campo ausente o vacío da un solo mensaje claro', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(await mensajes(ReordenarCapsulasDto, { ids: [id] })).toEqual([
      '«version» es obligatorio.',
    ]);
    expect(await mensajes(CrearCapsulaDto, { titulo: '', tipo: 'JUEGO' })).toEqual([
      '«titulo» es obligatorio.',
    ]);
    expect(await mensajes(CrearCapsulaDto, { titulo: '   ', tipo: 'JUEGO' })).toEqual([
      '«titulo» es obligatorio.',
    ]);
  });

  it('DEF-66: con valor inválido informa la regla más básica, una sola vez', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(await mensajes(ReordenarCapsulasDto, { ids: [id], version: 'x' })).toEqual([
      '«version» debe ser un número entero.',
    ]);
    expect(await mensajes(ReordenarCapsulasDto, { ids: [id], version: -1 })).toEqual([
      '«version» no puede ser menor que 0.',
    ]);
  });

  it('DEF-98: un null en un campo opcional responde 400, no 500', async () => {
    expect(await mensajes(CrearCapsulaDto, { titulo: 'Ok', tipo: 'JUEGO', version: null })).toEqual(
      ['«version» es obligatorio.'],
    );
    expect(await mensajes(ActualizarCapsulaDto, { version: null })).toEqual([
      '«version» es obligatorio.',
    ]);
    expect(await mensajes(ActualizarCapsulaDto, { titulo: null })).toEqual([
      '«titulo» es obligatorio.',
    ]);
    expect(await mensajes(ActualizarCapsulaDto, { materialId: null })).toEqual([
      '«materialId» es obligatorio.',
    ]);
    expect(await mensajes(ActualizarCapsulaDto, { inicioSeg: null })).toEqual([
      '«inicioSeg» es obligatorio.',
    ]);
  });

  it('DEF-98: un campo opcional ausente o con valor sigue pasando', async () => {
    await expect(
      crearValidationPipe().transform(
        { titulo: 'Ok', tipo: 'JUEGO' },
        { type: 'body', metatype: CrearCapsulaDto },
      ),
    ).resolves.toMatchObject({ titulo: 'Ok' });
    // `hasta: null` es «hasta el final» del material: se admite a propósito.
    await expect(
      crearValidationPipe().transform(
        { desde: 1, hasta: null, version: 0 },
        { type: 'body', metatype: ActualizarCapsulaDto },
      ),
    ).resolves.toMatchObject({ desde: 1, hasta: null });
    // `descripcion: null` borra la descripción: también se admite.
    await expect(
      crearValidationPipe().transform(
        { descripcion: null },
        { type: 'body', metatype: ActualizarCapsulaDto },
      ),
    ).resolves.toMatchObject({ descripcion: null });
  });

  it('DEF-99: un opcional vacío no dice «es obligatorio»', async () => {
    expect(await mensajes(ActualizarCapsulaDto, { materialId: '' })).toEqual([
      '«materialId» no es un identificador válido.',
    ]);
    expect(await mensajes(ActualizarCapsulaDto, { inicioSeg: '' })).toEqual([
      '«inicioSeg» debe ser un número.',
    ]);
    expect(await mensajes(ActualizarCapsulaDto, { desde: '' })).toEqual([
      '«desde» debe ser un número entero.',
    ]);
    // Un campo que el DTO sí marcó como obligatorio conserva su mensaje (DEF-66).
    expect(await mensajes(ActualizarCapsulaDto, { titulo: '' })).toEqual([
      '«titulo» es obligatorio.',
    ]);
  });
});
