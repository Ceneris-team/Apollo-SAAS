import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { AvanceCursoService } from './avance-curso.service';
import { MAX_BYTES_PUNTO, puntoVigente } from './punto-guardado';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU47: guardar y retomar el avance del curso', () => {
  const sesion: UsuarioSesion = {
    id: 'juan',
    usuario: 'juan',
    email: null,
    rol: 'TRABAJADOR',
    empresaId: 'empresa',
  };
  const ahora = new Date('2026-12-14T15:00:00Z');
  const v = '00000000-0000-4000-8000-00000000000a';
  const d = '00000000-0000-4000-8000-00000000000b';
  const j = '00000000-0000-4000-8000-00000000000c';
  const pantalla = '00000000-0000-4000-8000-00000000000d';
  const revision = '00000000-0000-4000-8000-0000000000aa';
  const punto = {
    version: '3:2',
    seccionId: d,
    completadas: [v],
    respuestas: {},
    posiciones: {
      [v]: { segundo: 42.5 },
      [d]: { diapositiva: 7 },
    },
  };
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    capacitacion: { findUnique: jest.fn() },
    avanceCapacitacion: { findUnique: jest.fn(), upsert: jest.fn() },
    avanceCapsula: { findMany: jest.fn() },
    intentoJuego: { findMany: jest.fn() },
    pregunta: { findMany: jest.fn() },
    eventoAprendizaje: { findMany: jest.fn(), createMany: jest.fn() },
  };
  const db = {
    usuario: { findFirst: jest.fn() },
    historialPuesto: { findMany: jest.fn() },
    capacitacion: { findFirst: jest.fn() },
    avanceCapacitacion: { findFirst: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const enCurso = (extra: object = {}) => ({
    reiniciadoEn: null,
    completadoEn: null,
    mejorNota: null,
    intentosUsados: 0,
    iniciadoEn: new Date('2026-12-10T10:00:00Z'),
    puntoGuardado: null,
    ...extra,
  });
  let servicio: AvanceCursoService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.usuario.findFirst.mockResolvedValue({ puestoId: 'operario' });
    db.historialPuesto.findMany.mockResolvedValue([]);
    db.capacitacion.findFirst.mockResolvedValue({
      versionCapsulas: 3,
      versionPreguntas: 2,
      notaMinima: 11,
      intentos: 3,
      capsulas: [
        { id: v, tipo: 'VIDEO' },
        { id: d, tipo: 'DIAPOSITIVAS' },
        { id: j, tipo: 'JUEGO' },
      ],
    });
    tx.avanceCapacitacion.findUnique.mockResolvedValue(null);
    tx.$queryRaw.mockResolvedValue([{ id: 'epp' }]);
    tx.capacitacion.findUnique.mockResolvedValue({ versionCapsulas: 3, versionPreguntas: 2 });
    tx.avanceCapacitacion.upsert.mockResolvedValue({});
    tx.avanceCapsula.findMany.mockResolvedValue([{ capsulaId: v }]);
    tx.intentoJuego.findMany.mockResolvedValue([]);
    tx.pregunta.findMany.mockResolvedValue([]);
    tx.eventoAprendizaje.findMany.mockResolvedValue([]);
    servicio = new AvanceCursoService(db as unknown as PrismaService);
  });

  it('CA1: el primer guardado crea el avance con el punto y marca el curso como iniciado', async () => {
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).resolves.toEqual({
      guardado: true,
      guardadoEn: ahora.toISOString(),
    });
    // Mismo candado que finalizar: no se cruza con el cierre del intento.
    expect(tx.$executeRaw).toHaveBeenCalled();
    const cambios = {
      puntoGuardado: punto,
      puntoGuardadoEn: ahora,
      // Solo cuentan las cápsulas del curso (no «preguntas» ni ids ajenos).
      capsulasCompletadas: 1,
      iniciadoEn: ahora,
    };
    expect(tx.avanceCapacitacion.upsert).toHaveBeenCalledWith({
      where: { usuarioId_capacitacionId: { usuarioId: 'juan', capacitacionId: 'epp' } },
      update: cambios,
      create: { usuarioId: 'juan', capacitacionId: 'epp', ...cambios },
    });
  });

  it('registra la diapositiva vista y evita duplicarla al guardar la misma posición', async () => {
    await servicio.guardar(sesion, 'epp', punto, ahora);
    tx.avanceCapacitacion.findUnique.mockResolvedValue(enCurso({ puntoGuardado: punto }));
    await servicio.guardar(sesion, 'epp', punto, ahora);

    expect(tx.eventoAprendizaje.createMany).toHaveBeenCalledTimes(1);
    expect(tx.eventoAprendizaje.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          capsulaId: d,
          tipo: 'DIAPOSITIVA_VISTA',
          ocurridoEn: ahora,
          datos: { intento: null, version: '3:2', diapositiva: 7 },
        }),
      ],
    });
  });

  it('registra la pantalla y todas las diapositivas con la hora y clave de cada vista', async () => {
    db.capacitacion.findFirst.mockResolvedValue({
      versionCapsulas: 3,
      versionPreguntas: 2,
      notaMinima: 11,
      intentos: 3,
      capsulas: [
        { id: d, tipo: 'DIAPOSITIVAS', contenido: { desde: 8, hasta: 12 } },
        { id: pantalla, tipo: 'DIAPOSITIVAS', contenido: { texto: 'Introducción' } },
      ],
    });
    const diapositivas = [1, 2, 3, 4, 5].map((diapositiva) => ({
      tipo: 'DIAPOSITIVA_VISTA',
      clave: `00000000-0000-4000-8000-0000000000a${diapositiva}`,
      capsulaId: d,
      diapositiva,
      ocurridoEn: new Date(ahora.getTime() - (6 - diapositiva) * 1500).toISOString(),
    }));
    const vistaPantalla = {
      tipo: 'PANTALLA_VISTA',
      capsulaId: pantalla,
      clave: '00000000-0000-4000-8000-0000000000a0',
      ocurridoEn: new Date(ahora.getTime() - 10_000).toISOString(),
    };
    await servicio.guardar(
      sesion,
      'epp',
      { ...punto, completadas: [d], eventos: [vistaPantalla, ...diapositivas] },
      ahora,
    );

    expect(tx.eventoAprendizaje.createMany).toHaveBeenCalledWith({
      skipDuplicates: true,
      data: [
        expect.objectContaining({
          tipo: vistaPantalla.tipo,
          capsulaId: pantalla,
          clave: vistaPantalla.clave,
          ocurridoEn: new Date(vistaPantalla.ocurridoEn),
        }),
        ...diapositivas.map(({ tipo, clave, diapositiva, ocurridoEn }) =>
          expect.objectContaining({
            tipo,
            clave,
            capsulaId: d,
            ocurridoEn: new Date(ocurridoEn),
            datos: { diapositiva, version: '3:2', intento: null },
          }),
        ),
      ],
    });
    expect(tx.avanceCapacitacion.upsert.mock.calls[0][0].update.puntoGuardado).toEqual({
      ...punto,
      completadas: [d],
    });
  });

  it('otro dispositivo abierto desde antes no borra lo completado ni lo respondido', async () => {
    const respuesta = {
      ids: ['a'],
      correcta: true,
      respuestas: ['A'],
      explicacion: '',
    };
    const q1 = '00000000-0000-4000-8000-0000000000e1';
    const q2 = '00000000-0000-4000-8000-0000000000e2';
    tx.avanceCapacitacion.findUnique.mockResolvedValue(
      enCurso({
        puntoGuardado: {
          ...punto,
          seccionId: j,
          completadas: [v, d],
          respuestas: { [d]: { [q1]: respuesta } },
          posiciones: { [d]: { diapositiva: 9 } },
        },
      }),
    );
    await servicio.guardar(
      sesion,
      'epp',
      {
        version: '3:2',
        seccionId: v,
        completadas: [v],
        respuestas: { [d]: { [q2]: respuesta } },
        posiciones: { [v]: { segundo: 5 } },
      },
      ahora,
    );
    const { update } = tx.avanceCapacitacion.upsert.mock.calls[0][0];
    expect(update.capsulasCompletadas).toBe(2);
    expect(update.puntoGuardado).toMatchObject({
      seccionId: v,
      respuestas: { [d]: { [q1]: respuesta, [q2]: respuesta } },
      posiciones: { [d]: { diapositiva: 9 }, [v]: { segundo: 5 } },
    });
    expect(update.puntoGuardado.completadas.sort()).toEqual([v, d].sort());
    // Conserva la fecha de inicio que ya tenía.
    expect(update.iniciadoEn).toEqual(new Date('2026-12-10T10:00:00Z'));
  });

  it('un envío de la misma pestaña que llega tarde no pisa uno más nuevo', async () => {
    const origen = '00000000-0000-4000-8000-0000000000c0';
    tx.avanceCapacitacion.findUnique.mockResolvedValue(
      enCurso({ puntoGuardado: { ...punto, origen, secuencia: 5 } }),
    );
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, origen, secuencia: 4 }, ahora),
    ).resolves.toEqual({ guardado: false });
    expect(tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, origen, secuencia: 6 }, ahora),
    ).resolves.toMatchObject({ guardado: true });
  });

  it('un intento ya finalizado, aprobado o sin intentos no se vuelve a abrir con un punto viejo', async () => {
    for (const extra of [{ completadoEn: ahora }, { mejorNota: 15 }, { intentosUsados: 3 }]) {
      tx.avanceCapacitacion.findUnique.mockResolvedValue(enCurso(extra));
      await expect(servicio.guardar(sesion, 'epp', punto, ahora)).resolves.toEqual({
        guardado: false,
      });
    }
    expect(tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();
  });

  it('rechaza un punto de otra versión del recorrido o de otro intento', async () => {
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, version: '2:2' }, ahora),
    ).rejects.toThrow(ConflictException);
    tx.avanceCapacitacion.findUnique.mockResolvedValue(
      enCurso({ reiniciadoEn: new Date('2026-12-12T00:00:00Z') }),
    );
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).rejects.toThrow(
      'El intento cambió',
    );
  });

  it('valida la forma y el tamaño del punto', async () => {
    await expect(servicio.guardar(sesion, 'epp', { ...punto, extra: true }, ahora)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, posiciones: { [v]: { segundo: -1 } } }, ahora),
    ).rejects.toThrow(BadRequestException);
    const enorme = {
      ...punto,
      posiciones: { [j]: { juego: { revisionId: revision, estado: 'x'.repeat(MAX_BYTES_PUNTO) } } },
    };
    await expect(servicio.guardar(sesion, 'epp', enorme, ahora)).rejects.toThrow(
      'demasiado grande',
    );
  });

  it('DEF-164: el límite es por bytes UTF-8, no por largo de cadena', async () => {
    // Cadena con la mitad de code units que bytes: pasa el largo pero supera el límite de bytes.
    const multibyte = 'é'.repeat(Math.ceil(MAX_BYTES_PUNTO / 2) + 10);
    expect(multibyte.length).toBeLessThan(MAX_BYTES_PUNTO);
    expect(Buffer.byteLength(JSON.stringify(multibyte), 'utf8')).toBeGreaterThan(MAX_BYTES_PUNTO);
    const cuerpo = {
      ...punto,
      posiciones: { [j]: { juego: { revisionId: revision, estado: multibyte } } },
    };
    await expect(servicio.guardar(sesion, 'epp', cuerpo, ahora)).rejects.toThrow(
      'demasiado grande',
    );
  });

  it('DEF-163: un guardado tardío de una pestaña no pisa a otra que guardó entremedio', async () => {
    const A = '00000000-0000-4000-8000-0000000000a1';
    const B = '00000000-0000-4000-8000-0000000000b2';
    let almacenado: { puntoGuardado?: unknown } | null = null;
    tx.avanceCapacitacion.findUnique.mockImplementation(async () =>
      almacenado ? enCurso({ puntoGuardado: almacenado.puntoGuardado }) : null,
    );
    tx.avanceCapacitacion.upsert.mockImplementation(
      async (args: { update: { puntoGuardado: unknown } }) => {
        almacenado = { puntoGuardado: args.update.puntoGuardado };
        return {};
      },
    );
    const base = { version: '3:2', completadas: [], respuestas: {}, posiciones: {} };
    // A avanza hasta el módulo `d`.
    await expect(
      servicio.guardar(
        sesion,
        'epp',
        { ...base, origen: A, secuencia: 2, seccionId: d, completadas: [v] },
        ahora,
      ),
    ).resolves.toMatchObject({ guardado: true });
    // B guarda el módulo `v` (otra pestaña/dispositivo).
    await expect(
      servicio.guardar(sesion, 'epp', { ...base, origen: B, secuencia: 1, seccionId: v }, ahora),
    ).resolves.toMatchObject({ guardado: true });
    // El guardado viejo de A (secuencia 1) llega tarde: se descarta aunque B haya guardado.
    await expect(
      servicio.guardar(sesion, 'epp', { ...base, origen: A, secuencia: 1, seccionId: d }, ahora),
    ).resolves.toEqual({ guardado: false });
    const guardado = almacenado!.puntoGuardado as { seccionId: string; completadas: string[] };
    // La sección es la de la última pestaña aceptada (B), no la del envío viejo de A.
    expect(guardado.seccionId).toBe(v);
    // Lo completado se conserva (CA2 / DEF-163).
    expect(guardado.completadas).toContain(v);
  });

  it('HU-16: un curso de un puesto anterior queda solo para consulta', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    db.avanceCapacitacion.findFirst.mockResolvedValue({ id: 'a' });
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).rejects.toThrow(MSJ_SOLO_CONSULTA);
    await expect(
      servicio.guardar({ ...sesion, rol: 'SUPERVISOR' }, 'epp', punto, ahora),
    ).rejects.toThrow(ForbiddenException);
  });

  it('HU-45/46: un video cuenta solo si el servidor lo validó completo y sin preguntas pendientes', async () => {
    db.capacitacion.findFirst.mockResolvedValue({
      versionCapsulas: 3,
      versionPreguntas: 2,
      notaMinima: 11,
      intentos: 3,
      capsulas: [
        { id: v, tipo: 'VIDEO' },
        { id: d, tipo: 'DIAPOSITIVAS' },
        { id: j, tipo: 'JUEGO' },
      ],
    });
    const completadas = { ...punto, completadas: [v, d] };
    const contador = () =>
      tx.avanceCapacitacion.upsert.mock.calls.at(-1)[0].update.capsulasCompletadas;

    // El navegador dice que vio el video, pero el servidor no lo validó.
    tx.avanceCapsula.findMany.mockResolvedValue([]);
    await expect(servicio.guardar(sesion, 'epp', completadas, ahora)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();

    // Validado, pero con una pregunta del video sin responder bien.
    tx.avanceCapsula.findMany.mockResolvedValue([{ capsulaId: v }]);
    tx.pregunta.findMany.mockResolvedValue([{ id: 'p1', capsulaId: v }]);
    await expect(
      servicio.guardar(sesion, 'epp', completadas, new Date(ahora.getTime() + 1000)),
    ).rejects.toThrow(ConflictException);

    // Pregunta respondida bien: ahora sí cuenta.
    tx.pregunta.findMany.mockResolvedValueOnce([{ id: 'p1', capsulaId: v }]).mockResolvedValue([]);
    tx.eventoAprendizaje.findMany.mockResolvedValue([{ preguntaId: 'p1' }]);
    await servicio.guardar(sesion, 'epp', completadas, new Date(ahora.getTime() + 2000));
    expect(contador()).toBe(2);
  });

  it('HU-48: una pantalla con preguntas pendientes no desbloquea la siguiente cápsula', async () => {
    tx.pregunta.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: 'p', tipo: 'OPCION_UNICA', opciones: [{ id: 'a', correcta: true }] },
      ]);
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, completadas: [v, d] }, ahora),
    ).rejects.toThrow('Responde las preguntas');
    expect(tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();
  });

  it('DEF-166: conserva el estado del minijuego (índice y respuestas) para retomarlo', async () => {
    const estadoJuego = {
      respuestas: [{ itemId: 'p1', opcionId: 'v' }],
      indice: 1,
      restantes: { p2: 7 },
    };
    const conJuego = {
      version: '3:2',
      seccionId: j,
      completadas: [],
      respuestas: {},
      posiciones: { [j]: { juego: { revisionId: revision, estado: estadoJuego } } },
    };
    tx.avanceCapacitacion.findUnique.mockResolvedValue(
      enCurso({ puntoGuardado: { ...punto, completadas: [v, d] } }),
    );
    await servicio.guardar(sesion, 'epp', conJuego, ahora);
    const { update } = tx.avanceCapacitacion.upsert.mock.calls[0][0];
    expect(update.puntoGuardado.posiciones[j].juego.estado).toEqual(estadoJuego);
    // Al reabrir, el servidor revalida el punto y devuelve el mismo estado del juego.
    const vigente = puntoVigente(update.puntoGuardado, '3:2', undefined);
    expect(vigente?.posiciones[j].juego?.estado).toEqual(estadoJuego);
  });

  it('CA2: el punto solo se retoma en la misma versión e intento', () => {
    expect(puntoVigente(punto, '3:2', undefined)).toEqual(punto);
    expect(puntoVigente(punto, '4:2', undefined)).toBeNull();
    expect(puntoVigente(punto, '3:2', '2026-12-12T00:00:00.000Z')).toBeNull();
    expect(puntoVigente({ basura: 1 }, '3:2', undefined)).toBeNull();
    expect(puntoVigente(null, '3:2', undefined)).toBeNull();
  });

  it('DEF-5004: rechaza guardar una sección posterior y marcar juegos sin completar sus predecesoras', async () => {
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, seccionId: j, completadas: [v, j] }, ahora),
    ).rejects.toThrow(ConflictException);
    expect(tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, completadas: [v, d] }, ahora),
    ).resolves.toMatchObject({ guardado: true });
  });
});
