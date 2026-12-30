import { ForbiddenException } from '@nestjs/common';
import {
  fechaLimiteDesdeIngreso,
  MisCapacitacionesService,
  MSJ_SOLO_CONSULTA,
} from './mis-capacitaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU44: servicio Mis capacitaciones', () => {
  const sesion: UsuarioSesion = {
    id: 'juan',
    usuario: 'juan',
    email: null,
    rol: 'TRABAJADOR',
    empresaId: 'empresa',
  };
  // 1 de diciembre de 2026, 23:30 en Lima (ya es 2 de diciembre en UTC).
  const ahora = new Date('2026-12-02T04:30:00Z');
  const cap = (id: string, extra: object = {}) => ({
    id,
    titulo: id,
    descripcion: '',
    categoria: 'SST',
    duracionMinutos: 20,
    notaMinima: 11,
    intentos: 3,
    fechaLimite: null,
    _count: { capsulas: 4 },
    ...extra,
  });
  const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const db = {
    usuario: { findFirst: jest.fn() },
    capacitacion: { findFirst: jest.fn() },
    asignacionCapacitacion: { findMany: jest.fn() },
    asignacionTrabajador: { findMany: jest.fn() },
    avanceCapacitacion: { findMany: jest.fn() },
    historialPuesto: { findMany: jest.fn() },
    avanceCapsula: { findMany: jest.fn() },
    intentoJuego: { findMany: jest.fn() },
    // HU-46: preguntas de los videos y aciertos del intento.
    pregunta: { findMany: jest.fn() },
    eventoAprendizaje: { findMany: jest.fn() },
  };
  /** Asignaciones del puesto actual (lista) y de los puestos anteriores (antecedentes). */
  let actuales: object[];
  let deAntes: { capacitacionId: string; puestoId: string }[];
  let servicio: MisCapacitacionesService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.asignacionTrabajador.findMany.mockResolvedValue([]);
    db.pregunta.findMany.mockResolvedValue([]);
    db.eventoAprendizaje.findMany.mockResolvedValue([]);
    db.usuario.findFirst.mockResolvedValue({
      nombres: 'Juan',
      creadoEn: new Date('2026-11-01T12:00:00Z'),
      puestoId: 'operario',
      puesto: { nombre: 'Operario' },
    });
    actuales = [
      { fechaLimite: dia('2026-12-04'), capacitacion: cap('epp') },
      { fechaLimite: dia('2026-11-30'), capacitacion: cap('extintores') },
      { fechaLimite: null, capacitacion: cap('altura') },
      { fechaLimite: dia('2026-12-01'), capacitacion: cap('aprobada') },
    ];
    // Juan fue Soldador antes de ser Operario (HU-16).
    db.historialPuesto.findMany.mockResolvedValue([{ puestoAnteriorId: 'soldador' }]);
    deAntes = [
      { capacitacionId: 'anterior', puestoId: 'soldador' },
      { capacitacionId: 'abandonada', puestoId: 'soldador' },
    ];
    // Como Prisma: responde según el filtro pedido.
    db.asignacionCapacitacion.findMany.mockImplementation(
      ({
        where,
      }: {
        where: { puestoId: string | { in: string[] }; capacitacionId?: { in: string[] } };
      }) =>
        Promise.resolve(
          typeof where.puestoId === 'string'
            ? actuales
            : deAntes.filter(
                (a) =>
                  (where.puestoId as { in: string[] }).in.includes(a.puestoId) &&
                  (!where.capacitacionId || where.capacitacionId.in.includes(a.capacitacionId)),
              ),
        ),
    );
    db.avanceCapacitacion.findMany.mockResolvedValue([
      {
        capacitacionId: 'altura',
        capsulasCompletadas: 3,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: new Date(),
        aprobadoEn: null,
        actualizadoEn: new Date('2026-11-30T10:00:00Z'),
        capacitacion: cap('altura'),
      },
      {
        capacitacionId: 'aprobada',
        capsulasCompletadas: 2,
        mejorNota: 15,
        intentosUsados: 1,
        iniciadoEn: new Date(),
        aprobadoEn: new Date('2026-11-20T10:00:00Z'),
        actualizadoEn: new Date(),
        capacitacion: cap('aprobada'),
      },
      // Aprobada en un puesto anterior: se conserva como historial.
      {
        capacitacionId: 'anterior',
        capsulasCompletadas: 4,
        mejorNota: 18,
        intentosUsados: 1,
        iniciadoEn: new Date(),
        aprobadoEn: new Date('2026-06-01T10:00:00Z'),
        actualizadoEn: new Date(),
        capacitacion: cap('anterior'),
      },
      // Empezada en un puesto anterior y no aprobada: HU-16, queda solo para consulta.
      {
        capacitacionId: 'abandonada',
        capsulasCompletadas: 1,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: new Date(),
        aprobadoEn: null,
        actualizadoEn: new Date(),
        capacitacion: cap('abandonada'),
      },
    ]);
    servicio = new MisCapacitacionesService(db as unknown as PrismaService);
  });

  it('aplica el plazo del curso a asignaciones directas y a puestos sin fecha propia', async () => {
    const fechaLimite = dia('2026-12-08');
    actuales = [
      { fechaLimite: null, capacitacion: cap('por-puesto', { fechaLimite }) },
      { fechaLimite: dia('2026-12-01'), capacitacion: cap('con-excepcion', { fechaLimite }) },
    ];
    db.asignacionTrabajador.findMany.mockResolvedValue([
      { capacitacion: cap('directa', { fechaLimite }) },
    ]);
    const resultado = await servicio.listar(sesion, ahora);
    expect(resultado.capacitaciones).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'por-puesto', fechaLimite: '2026-12-08', diasRestantes: 7 }),
        expect.objectContaining({
          id: 'con-excepcion',
          fechaLimite: '2026-12-01',
          urgencia: 'HOY',
        }),
        expect.objectContaining({ id: 'directa', fechaLimite: '2026-12-08', diasRestantes: 7 }),
      ]),
    );
  });

  it('DEF-191: no hereda una fecha límite que ya venció antes del ingreso del trabajador', async () => {
    const ingreso = new Date('2026-12-21T15:00:00Z');
    expect(fechaLimiteDesdeIngreso(dia('2026-12-10'), ingreso)).toBeNull();
    expect(fechaLimiteDesdeIngreso(dia('2026-12-21'), ingreso)?.toISOString().slice(0, 10)).toBe(
      '2026-12-21',
    );
    expect(fechaLimiteDesdeIngreso(dia('2026-12-30'), ingreso)?.toISOString().slice(0, 10)).toBe(
      '2026-12-30',
    );

    db.usuario.findFirst.mockResolvedValue({
      nombres: 'Juan',
      creadoEn: ingreso,
      puestoId: 'operario',
      puesto: { nombre: 'Operario' },
    });
    actuales = [{ fechaLimite: dia('2026-12-10'), capacitacion: cap('electrico') }];

    const resultado = await servicio.listar(sesion, ingreso);
    expect(resultado.capacitaciones).toContainEqual(
      expect.objectContaining({
        id: 'electrico',
        fechaLimite: null,
        diasRestantes: null,
        urgencia: null,
      }),
    );
  });

  it('solo atiende a trabajadores', async () => {
    await expect(servicio.listar({ ...sesion, rol: 'SUPERVISOR' }, ahora)).rejects.toThrow(
      ForbiddenException,
    );
    expect(db.usuario.findFirst).not.toHaveBeenCalled();
  });

  it('solo pide capacitaciones publicadas del puesto y la empresa del trabajador', async () => {
    await servicio.listar(sesion, ahora);
    expect(
      (db.asignacionCapacitacion.findMany.mock.calls[0] as [{ where: unknown }])[0].where,
    ).toEqual({
      puestoId: 'operario',
      capacitacion: { empresaId: 'empresa', estado: 'PUBLISHED' },
    });
  });

  it('CA1: pendientes primero con avance y nota; luego en curso y aprobadas', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.capacitaciones.map((c) => [c.id, c.estado])).toEqual([
      ['extintores', 'PENDIENTE'],
      ['epp', 'PENDIENTE'],
      ['altura', 'EN_CURSO'],
      ['aprobada', 'APROBADA'],
      ['anterior', 'APROBADA'],
      // HU-16: en curso de un puesto anterior, al final y solo para consulta.
      ['abandonada', 'EN_CURSO'],
    ]);
    const altura = r.capacitaciones.find((c) => c.id === 'altura')!;
    expect(altura.avance).toEqual({ porcentaje: 75, completadas: 3, total: 4 });
    expect(r.capacitaciones.find((c) => c.id === 'aprobada')!.avance.porcentaje).toBe(100);
    expect(r.capacitaciones.find((c) => c.id === 'aprobada')!.nota).toEqual({
      mejor: 15,
      minima: 11,
      intentosUsados: 1,
      intentosMaximos: 3,
      intentosRestantes: 2,
    });
  });

  it('CA2: calcula los vencimientos con la fecha de Perú', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.hoy).toBe('2026-12-01');
    const por = Object.fromEntries(
      r.capacitaciones.map((c) => [c.id, [c.diasRestantes, c.urgencia]]),
    );
    expect(por).toEqual({
      extintores: [-1, 'VENCIDA'],
      epp: [3, 'PRONTO'],
      altura: [null, null],
      aprobada: [0, null],
      anterior: [null, null],
      abandonada: [null, null],
    });
    expect(r.resumen.proximoVencimiento).toEqual({
      id: 'extintores',
      titulo: 'extintores',
      diasRestantes: -1,
    });
  });

  it('HU-16 CA2: conserva como historial lo aprobado en otro puesto, con su nota', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.capacitaciones.find((c) => c.id === 'anterior')).toMatchObject({
      historial: true,
      obligatoria: false,
      soloConsulta: false,
      estado: 'APROBADA',
      nota: expect.objectContaining({ mejor: 18 }),
      aprobadoEn: '2026-06-01T10:00:00.000Z',
    });
  });

  it('HU-16: lo que estaba en curso en el puesto anterior queda al final, solo para consulta', async () => {
    const r = await servicio.listar(sesion, ahora);
    const ultima = r.capacitaciones.at(-1)!;
    expect(ultima).toMatchObject({
      id: 'abandonada',
      estado: 'EN_CURSO',
      historial: true,
      obligatoria: false,
      soloConsulta: true,
      fechaLimite: null,
      urgencia: null,
    });
    // No cuenta como pendiente ni se propone para continuar.
    expect(r.resumen).toMatchObject({ total: 5, enCurso: 1, soloConsulta: 1 });
    expect(r.continuarId).not.toBe('abandonada');
  });

  it('HU-16: lo que nunca empezó del puesto anterior desaparece', async () => {
    db.avanceCapacitacion.findMany.mockResolvedValue([
      {
        capacitacionId: 'sinEmpezar',
        capsulasCompletadas: 0,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: null,
        aprobadoEn: null,
        actualizadoEn: new Date(),
        capacitacion: cap('sinEmpezar'),
      },
    ]);
    const r = await servicio.listar(sesion, ahora);
    expect(r.capacitaciones.some((c) => c.id === 'sinEmpezar')).toBe(false);
    expect(r.resumen.soloConsulta).toBe(0);
  });

  it('HU-16: solo deja continuar capacitaciones del puesto actual', async () => {
    await expect(servicio.exigirPuedeContinuar(sesion, 'altura', ahora)).resolves.toBeUndefined();
    await expect(servicio.exigirPuedeContinuar(sesion, 'abandonada', ahora)).rejects.toThrow(
      MSJ_SOLO_CONSULTA,
    );
    // Aprobada o ajena: tampoco.
    await expect(servicio.exigirPuedeContinuar(sesion, 'aprobada', ahora)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(servicio.exigirPuedeContinuar(sesion, 'otra', ahora)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('resume y propone continuar la última en curso', async () => {
    const r = await servicio.listar(sesion, ahora);
    expect(r.resumen).toEqual(
      expect.objectContaining({
        total: 5,
        pendientes: 2,
        enCurso: 1,
        sinIntentos: 0,
        aprobadas: 2,
        soloConsulta: 1,
      }),
    );
    expect(r.continuarId).toBe('altura');
    expect(r.trabajador).toEqual({ nombres: 'Juan', puesto: 'Operario' });
  });

  it('HU-62 CA1: marca como retenida una capacitación aprobada sin certificado emitido', async () => {
    db.avanceCapacitacion.findMany.mockResolvedValue([
      {
        capacitacionId: 'aprobada',
        capsulasCompletadas: 4,
        mejorNota: 16,
        intentosUsados: 1,
        iniciadoEn: new Date(),
        aprobadoEn: new Date('2026-11-20T10:00:00Z'),
        certificadoCodigo: null,
        actualizadoEn: new Date(),
        capacitacion: cap('aprobada'),
      },
      {
        capacitacionId: 'anterior',
        capsulasCompletadas: 4,
        mejorNota: 18,
        intentosUsados: 1,
        iniciadoEn: new Date(),
        aprobadoEn: new Date('2026-06-01T10:00:00Z'),
        certificadoCodigo: 'cert-anterior',
        actualizadoEn: new Date(),
        capacitacion: cap('anterior'),
      },
    ]);
    const r = await servicio.listar(sesion, ahora);
    const retenida = r.capacitaciones.find((c) => c.id === 'aprobada')!;
    expect(retenida.certificadoRetenido).toBe(true);
    expect(retenida.certificadoCodigo).toBeUndefined();
    const emitida = r.capacitaciones.find((c) => c.id === 'anterior')!;
    expect(emitida.certificadoCodigo).toBe('cert-anterior');
    expect(emitida.certificadoRetenido).toBeUndefined();
  });

  it.each([
    ['PENDIENTE', null, 'PENDIENTE'],
    ['ERROR', null, 'ERROR'],
    ['GENERADO', 'certificados/abc.pdf', 'GENERADO'],
    ['GENERADO', null, 'PENDIENTE'],
  ])(
    'devuelve el estado del PDF %s y clave %s para el mismo código',
    async (estadoPdf, pdfClave, esperado) => {
      db.avanceCapacitacion.findMany.mockResolvedValue([
        {
          capacitacionId: 'aprobada',
          capsulasCompletadas: 4,
          mejorNota: 16,
          intentosUsados: 1,
          aprobadoEn: ahora,
          certificadoCodigo: 'actual',
          certificado: { aprobadoEn: ahora, nota: 16, estadoPdf, pdfClave },
          capacitacion: cap('aprobada'),
        },
      ]);
      const r = await servicio.listar(sesion, ahora);
      expect(r.capacitaciones.find((c) => c.id === 'aprobada')).toMatchObject({
        certificadoCodigo: 'actual',
        certificadoEstadoPdf: esperado,
      });
    },
  );

  it('HU-77: conserva el estado PDF del certificado vencido al recertificar', async () => {
    db.usuario.findFirst.mockResolvedValue({
      nombres: 'Juan',
      creadoEn: ahora,
      puestoId: 'operario',
      puesto: { nombre: 'Operario' },
      recertificaciones: [
        {
          capacitacionId: 'aprobada',
          aprobadoEn: dia('2025-12-01'),
          nota: 18,
          vencioEn: dia('2026-12-01'),
          creadoEn: dia('2026-12-01'),
          certificadoCodigo: 'vencido',
          certificado: { estadoPdf: 'GENERADO', pdfClave: 'certificados/vencido.pdf' },
        },
      ],
    });
    db.avanceCapacitacion.findMany.mockResolvedValue([]);
    const r = await servicio.listar(sesion, ahora);
    expect(r.capacitaciones.find((c) => c.id === 'aprobada')).toMatchObject({
      certificadoCodigo: 'vencido',
      certificadoEstadoPdf: 'GENERADO',
      recertificacion: { vencioEn: '2026-12-01' },
    });
  });

  it('sin puesto no consulta asignaciones y lo indica', async () => {
    db.usuario.findFirst.mockResolvedValue({
      nombres: 'Ana',
      puestoId: null,
      puesto: null,
    });
    db.avanceCapacitacion.findMany.mockResolvedValue([]);
    const r = await servicio.listar(sesion, ahora);
    expect(db.asignacionCapacitacion.findMany).not.toHaveBeenCalled();
    expect(r.sinPuesto).toBe(true);
    expect(r.capacitaciones).toEqual([]);
  });

  it('DEF-67: una aprobada se conserva aunque el curso se quite del puesto anterior', async () => {
    // El curso «anterior» ya no está asignado a Soldador (se quitó de sus asignaciones).
    deAntes = deAntes.filter((a) => a.capacitacionId !== 'anterior');
    const r = await servicio.listar(sesion, ahora);
    const anterior = r.capacitaciones.find((c) => c.id === 'anterior');
    expect(anterior).toMatchObject({
      estado: 'APROBADA',
      historial: true,
      obligatoria: false,
      soloConsulta: false,
      nota: { mejor: 18 },
      aprobadoEn: '2026-06-01T10:00:00.000Z',
    });
    expect(r.resumen.aprobadas).toBe(2);
  });

  it('DEF-22: lo que sigue en curso necesita antecedente válido para mostrarse', async () => {
    db.avanceCapacitacion.findMany.mockResolvedValue([
      // En curso en un curso exclusivo de Electricista: Juan nunca fue Electricista.
      {
        capacitacionId: 'electricista',
        capsulasCompletadas: 1,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: new Date(),
        aprobadoEn: null,
        actualizadoEn: new Date(),
        capacitacion: cap('electricista'),
      },
      {
        capacitacionId: 'abandonada',
        capsulasCompletadas: 1,
        mejorNota: null,
        intentosUsados: 0,
        iniciadoEn: new Date(),
        aprobadoEn: null,
        actualizadoEn: new Date(),
        capacitacion: cap('abandonada'),
      },
    ]);
    deAntes.push({ capacitacionId: 'electricista', puestoId: 'electricista' });
    const r = await servicio.listar(sesion, ahora);
    const historial = r.capacitaciones.filter((c) => c.historial).map((c) => c.id);
    expect(historial).toEqual(['abandonada']);
    // Los borradores ni siquiera se leen como avance.
    expect((db.avanceCapacitacion.findMany.mock.calls[0] as [{ where: unknown }])[0].where).toEqual(
      { usuarioId: 'juan', capacitacion: { empresaId: 'empresa', estado: 'PUBLISHED' } },
    );
  });

  it('DEF-22: sin puestos anteriores no queda nada en curso de otro puesto; lo aprobado sí', async () => {
    db.historialPuesto.findMany.mockResolvedValue([]);
    const r = await servicio.listar(sesion, ahora);
    expect(r.capacitaciones.filter((c) => c.historial).map((c) => c.id)).toEqual(['anterior']);
    expect(r.capacitaciones.some((c) => c.soloConsulta)).toBe(false);
  });

  describe('DEF-16: cápsulas para abrir las diapositivas', () => {
    it('lista las cápsulas en orden con el filtro del trabajador', async () => {
      const curso = {
        id: 'epp',
        titulo: 'EPP',
        capsulas: [{ id: 'k', titulo: 'A', tipo: 'DIAPOSITIVAS' }],
      };
      db.capacitacion.findFirst.mockResolvedValue(curso);
      await expect(servicio.capsulas(sesion, 'epp')).resolves.toEqual(curso);
      expect(db.capacitacion.findFirst.mock.calls[0][0].where).toEqual({
        id: 'epp',
        empresaId: 'empresa',
        estado: 'PUBLISHED',
        OR: [
          { asignacionesDirectas: { some: { empresaId: 'empresa', usuarioId: 'juan' } } },
          { asignaciones: { some: { puestoId: 'operario' } } },
          { avances: { some: { usuarioId: 'juan', aprobadoEn: { not: null } } } },
          { recertificaciones: { some: { usuarioId: 'juan' } } },
          {
            asignaciones: { some: { puestoId: { in: ['soldador'] } } },
            avances: { some: { usuarioId: 'juan' } },
          },
        ],
      });
    });

    it('HU-45: informa los videos que el servidor validó como vistos completos', async () => {
      db.capacitacion.findFirst.mockResolvedValue({
        id: 'epp',
        titulo: 'EPP',
        capsulas: [
          { id: 'v1', titulo: 'A', tipo: 'VIDEO' },
          { id: 'v2', titulo: 'B', tipo: 'VIDEO' },
        ],
      });
      db.avanceCapsula.findMany.mockResolvedValue([{ capsulaId: 'v1' }]);
      const r = await servicio.capsulas(sesion, 'epp');
      expect(r.videosCompletados).toEqual(['v1']);
      expect(db.avanceCapsula.findMany).toHaveBeenCalledWith({
        where: { usuarioId: 'juan', capacitacionId: 'epp', completadaEn: { not: null } },
        select: { capsulaId: true },
      });
    });

    it('HU-46: un video visto con una pregunta sin responder bien todavía no cuenta', async () => {
      db.capacitacion.findFirst.mockResolvedValue({
        id: 'epp',
        titulo: 'EPP',
        capsulas: [
          { id: 'v1', titulo: 'A', tipo: 'VIDEO' },
          { id: 'v2', titulo: 'B', tipo: 'VIDEO' },
        ],
      });
      db.avanceCapsula.findMany.mockResolvedValue([{ capsulaId: 'v1' }, { capsulaId: 'v2' }]);
      db.pregunta.findMany.mockResolvedValue([
        { id: 'p1', capsulaId: 'v1' },
        { id: 'p2', capsulaId: 'v2' },
      ]);
      db.eventoAprendizaje.findMany.mockResolvedValue([{ preguntaId: 'p1' }]);
      const r = await servicio.capsulas(sesion, 'epp');
      expect(r.videosCompletados).toEqual(['v1']);
      expect(db.eventoAprendizaje.findMany).toHaveBeenCalledWith({
        where: {
          usuarioId: 'juan',
          capacitacionId: 'epp',
          tipo: 'RESPUESTA_PREGUNTA_VIDEO',
          correcta: true,
        },
        select: { preguntaId: true },
      });
    });

    it('HU-45: en un intento nuevo solo cuentan los videos vistos desde que empezó', async () => {
      const intento = new Date('2026-12-10T12:00:00Z');
      db.capacitacion.findFirst.mockResolvedValue({
        id: 'epp',
        titulo: 'EPP',
        avances: [{ reiniciadoEn: intento, completadoEn: null, mejorNota: 8, intentosUsados: 1 }],
        capsulas: [{ id: 'v1', titulo: 'A', tipo: 'VIDEO' }],
      });
      db.intentoJuego.findMany.mockResolvedValue([]);
      db.avanceCapsula.findMany.mockResolvedValue([]);
      const r = await servicio.capsulas(sesion, 'epp');
      expect(r).not.toHaveProperty('videosCompletados');
      expect(db.avanceCapsula.findMany.mock.calls[0][0].where.completadaEn).toEqual({
        gte: intento,
      });
    });

    it('HU47 CA2: devuelve el punto guardado del intento y la versión vigentes', async () => {
      const punto = {
        version: '3:1',
        seccionId: '00000000-0000-4000-8000-00000000000a',
        completadas: [],
        respuestas: {},
        posiciones: { '00000000-0000-4000-8000-00000000000a': { diapositiva: 4 } },
      };
      const curso = (guardado: object, extra: object = {}) => ({
        id: 'epp',
        titulo: 'EPP',
        permitirRetroceder: true,
        permitirRepetirJuegos: false,
        versionCapsulas: 3,
        versionPreguntas: 1,
        notaMinima: 11,
        intentos: 3,
        avances: [
          {
            reiniciadoEn: null,
            completadoEn: null,
            mejorNota: null,
            intentosUsados: 0,
            puntoGuardado: guardado,
            ...extra,
          },
        ],
        capsulas: [],
      });
      db.capacitacion.findFirst.mockResolvedValue(curso(punto));
      await expect(servicio.capsulas(sesion, 'epp')).resolves.toMatchObject({
        puntoGuardado: punto,
      });
      // Republicado: el punto de la versión anterior ya no sirve.
      db.capacitacion.findFirst.mockResolvedValue(curso({ ...punto, version: '2:1' }));
      expect(await servicio.capsulas(sesion, 'epp')).not.toHaveProperty('puntoGuardado');
      // Intento finalizado: nada que retomar.
      db.capacitacion.findFirst.mockResolvedValue(curso(punto, { completadoEn: new Date() }));
      expect(await servicio.capsulas(sesion, 'epp')).not.toHaveProperty('puntoGuardado');
    });

    it('lo que no le toca responde 404 y otros roles 403', async () => {
      db.capacitacion.findFirst.mockResolvedValue(null);
      await expect(servicio.capsulas(sesion, 'otra')).rejects.toThrow('no tienes acceso');
      await expect(servicio.capsulas({ ...sesion, rol: 'SUPERVISOR' }, 'epp')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
