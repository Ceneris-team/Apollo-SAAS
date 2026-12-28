import {
  detallesPendientesCurso,
  FALTA_DESTINATARIOS,
  pendientesCurso,
  RevisionCursoService,
} from './revision-curso.service';
import type { PrismaService } from '../prisma/prisma.service';

const curso: Parameters<typeof pendientesCurso>[0] = {
  id: 'curso',
  titulo: 'Inducción',
  descripcion: '',
  intentos: 2,
  preguntasEvaluacion: null,
  estado: 'IN_REVIEW',
  creadoPorId: 'autor',
  permitirRetroceder: true,
  permitirRepetirJuegos: false,
  observacionesRevision: null,
  enviadaRevisionEn: null,
  publicadaEn: null,
  publicadaPor: null,
  creadoPor: {
    id: 'autor',
    nombres: 'Sara',
    apellidos: 'Quispe',
    usuario: 'squispe',
    rol: 'SUPERVISOR',
  },
  _count: { asignaciones: 0, asignacionesDirectas: 0 },
  pesosNota: null,
  preguntas: [],
  capsulas: [],
};

test('el administrador guarda las reglas del curso de su empresa', async () => {
  const data = { permitirRetroceder: false, permitirRepetirJuegos: true };
  const actualizar = jest.fn().mockResolvedValue([data]);
  const servicio = new RevisionCursoService({
    capacitacion: { updateManyAndReturn: actualizar },
  } as unknown as PrismaService);
  const admin = {
    id: 'autor',
    empresaId: 'empresa',
    rol: 'ADMINISTRADOR_EMPRESA' as const,
    email: null,
    usuario: 'admin',
  };
  await expect(servicio.configurarReproductor(admin, 'curso', data)).resolves.toEqual(data);
  expect(actualizar).toHaveBeenCalledWith({
    where: { id: 'curso', empresaId: 'empresa' },
    data,
    select: { permitirRetroceder: true, permitirRepetirJuegos: true },
  });
  await expect(
    servicio.configurarReproductor({ ...admin, rol: 'SUPERVISOR' }, 'curso', data),
  ).rejects.toThrow();
  expect(actualizar).toHaveBeenCalledTimes(1);
});

test('exige contenido, destinatarios y las imágenes marcadas como requeridas', () => {
  expect(pendientesCurso(curso)).toHaveLength(2);
  const pantalla = {
    id: 'pantalla',
    titulo: 'Preparación',
    descripcion: null,
    generadaPorIa: false,
    _count: { preguntas: 0 },
    tipo: 'DIAPOSITIVAS' as const,
    material: null,
    revisionesJuego: [],
  };
  const conDestinatarios = { ...curso, _count: { asignaciones: 0, asignacionesDirectas: 1 } };
  expect(
    pendientesCurso({
      ...conDestinatarios,
      capsulas: [
        { ...pantalla, contenido: { texto: 'Preparar el equipo.', imagenRequerida: true } },
      ],
    }),
  ).toEqual(['«Preparación»: falta la imagen requerida.']);
  expect(
    pendientesCurso({
      ...conDestinatarios,
      capsulas: [{ ...pantalla, contenido: { texto: 'Preparar el equipo.' } }],
    }),
  ).toEqual([]);
});

test('identifica cada juego pendiente por su cápsula y dirige la evaluación al configurador', () => {
  const juego = {
    titulo: 'Decidir ante un riesgo',
    descripcion: null,
    generadaPorIa: false,
    _count: { preguntas: 0 },
    contenido: {},
    tipo: 'JUEGO' as const,
    material: null,
    revisionesJuego: [{ id: 'revision', estado: 'DRAFT' as const, contenido: {} }],
  };
  expect(
    detallesPendientesCurso({
      ...curso,
      _count: { asignaciones: 1, asignacionesDirectas: 0 },
      preguntas: [
        { capsulaId: null, segundo: null },
        { capsulaId: null, segundo: null },
      ],
      capsulas: [
        { ...juego, id: 'juego-1' },
        { ...juego, id: 'juego-2' },
      ],
    }),
  ).toEqual([
    {
      mensaje: '«Decidir ante un riesgo»: completa el contenido del juego y sus explicaciones.',
      destino: 'juego',
      capsulaId: 'juego-1',
    },
    {
      mensaje: '«Decidir ante un riesgo»: completa el contenido del juego y sus explicaciones.',
      destino: 'juego',
      capsulaId: 'juego-2',
    },
    {
      mensaje: 'Configura la cantidad de preguntas por intento en Evaluación.',
      destino: 'evaluacion',
    },
  ]);
});

test.each([
  ['demo', 'DRAFT'],
  ['revisarPublicada', 'IN_REVIEW'],
] as const)('permite al administrador pasar una publicación a %s', async (accion, destino) => {
  const publicadaEn = new Date('2026-12-11T18:00:00Z');
  const resumen = { ...curso, estado: 'PUBLISHED', publicadaEn };
  const actualizar = jest.fn().mockImplementation(async ({ data }) => Object.assign(resumen, data));
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    capacitacion: { findFirst: jest.fn().mockResolvedValue(resumen), update: actualizar },
    juegoRevision: { updateMany: jest.fn() },
  };
  const servicio = new RevisionCursoService({
    ...tx,
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const admin = {
    id: 'admin',
    empresaId: 'empresa',
    rol: 'ADMINISTRADOR_EMPRESA' as const,
    email: null,
    usuario: 'admin',
  };
  await expect(
    servicio.transicion({ ...admin, rol: 'SUPERVISOR' }, 'curso', accion),
  ).rejects.toThrow();
  await expect(servicio.transicion(admin, 'curso', accion)).resolves.toMatchObject({
    curso: { estado: destino },
    publicadaEn,
  });
  expect(actualizar).toHaveBeenCalledWith({
    where: { id: 'curso' },
    data: expect.objectContaining({ estado: destino, observacionesRevision: null }),
  });
});

test('HU-52: bloquea publicar si los pesos de la nota ya no cuadran con las actividades', () => {
  const base = {
    ...curso,
    _count: { asignaciones: 1, asignacionesDirectas: 0 },
    preguntasEvaluacion: 1,
    preguntas: [
      { capsulaId: null, segundo: null },
      { capsulaId: null, segundo: null },
    ],
    capsulas: [
      {
        id: 'p1',
        titulo: 'Bienvenida',
        descripcion: null,
        generadaPorIa: false,
        _count: { preguntas: 0 },
        tipo: 'DIAPOSITIVAS' as const,
        contenido: { texto: 'Hola' },
        material: null,
        revisionesJuego: [],
      },
    ],
  };
  expect(pendientesCurso({ ...base, pesosNota: { EVALUACION: 100 } })).toEqual([]);
  expect(pendientesCurso({ ...base, pesosNota: null })).toEqual([]);
  // Se agregó una pregunta a la pantalla después de guardar los pesos.
  expect(
    pendientesCurso({
      ...base,
      pesosNota: { EVALUACION: 100 },
      preguntas: [...base.preguntas, { capsulaId: 'p1', segundo: null }],
    }),
  ).toEqual(['Pesos de la nota: Las actividades de la capacitación cambiaron: revisa los pesos.']);
});

test('bloquea publicar diapositivas sin render y juegos sin configuración', () => {
  const capsulas: typeof curso.capsulas = [
    {
      id: 'slide',
      titulo: 'Guía',
      descripcion: null,
      generadaPorIa: false,
      _count: { preguntas: 0 },
      tipo: 'DIAPOSITIVAS',
      contenido: { desde: 1, hasta: 2 },
      material: { estado: 'LISTO', renderEstado: 'PROCESANDO', videoEstado: 'NO_APLICA' },
      revisionesJuego: [],
    },
    {
      id: 'juego',
      titulo: 'Orden',
      descripcion: null,
      generadaPorIa: false,
      _count: { preguntas: 0 },
      tipo: 'JUEGO',
      contenido: {},
      material: null,
      revisionesJuego: [],
    },
  ];
  expect(
    pendientesCurso({ ...curso, capsulas, _count: { asignaciones: 1, asignacionesDirectas: 0 } }),
  ).toEqual(['«Guía»: las diapositivas aún no están listas.', '«Orden»: configura el juego.']);
});

test('APO-133: bloquea publicar un curso con video sin transcodificar y permite LISTO o NO_APLICA', () => {
  for (const videoEstado of ['PENDIENTE', 'PROCESANDO', 'ERROR'] as const) {
    expect(
      pendientesCurso({
        ...curso,
        _count: { asignaciones: 1, asignacionesDirectas: 0 },
        capsulas: [
          {
            id: 'vid',
            titulo: 'Inducción',
            descripcion: null,
            generadaPorIa: false,
            _count: { preguntas: 0 },
            tipo: 'VIDEO',
            contenido: {},
            material: { estado: 'LISTO', renderEstado: 'NO_APLICA', videoEstado },
            revisionesJuego: [],
          },
        ],
      }),
    ).toEqual(['«Inducción»: el video aún no está listo.']);
  }

  for (const videoEstado of ['LISTO', 'NO_APLICA'] as const) {
    expect(
      pendientesCurso({
        ...curso,
        _count: { asignaciones: 1, asignacionesDirectas: 0 },
        capsulas: [
          {
            id: 'vid',
            titulo: 'Inducción',
            descripcion: null,
            generadaPorIa: false,
            _count: { preguntas: 0 },
            tipo: 'VIDEO',
            contenido: {},
            material: { estado: 'LISTO', renderEstado: 'NO_APLICA', videoEstado },
            revisionesJuego: [],
          },
        ],
      }),
    ).toEqual([]);
  }
});

test.each([
  ['antes del inicio', 239, true],
  ['en el último segundo del fragmento', 479, false],
  ['exactamente al inicio', 240, false],
  ['después del fin', 480, true],
  ['dentro del video', 320, false],
])(
  'DEF-221: detecta una pregunta anclada %s al revisar el video',
  (_descripcion, segundo, fuera) => {
    const pendientes = pendientesCurso({
      ...curso,
      _count: { asignaciones: 1, asignacionesDirectas: 0 },
      preguntas: [{ capsulaId: 'video', segundo }],
      capsulas: [
        {
          id: 'video',
          titulo: 'Cápsula de video',
          descripcion: null,
          generadaPorIa: false,
          _count: { preguntas: 1 },
          tipo: 'VIDEO',
          contenido: { inicioSeg: 240, finSeg: 480 },
          material: { estado: 'LISTO', renderEstado: 'NO_APLICA', videoEstado: 'NO_APLICA' },
          revisionesJuego: [],
        },
      ],
    });
    const aviso = '«Cápsula de video»: tiene una pregunta anclada fuera del fragmento del video.';
    expect(pendientes.includes(aviso)).toBe(fuera);
  },
);

describe('HU-12: revisión de capacitaciones creadas por un supervisor', () => {
  const supervisor = {
    id: 'autor',
    empresaId: 'empresa',
    rol: 'SUPERVISOR' as const,
    email: null,
    usuario: 'squispe',
  };
  const admin = {
    ...supervisor,
    id: 'admin',
    rol: 'ADMINISTRADOR_EMPRESA' as const,
    usuario: 'admin',
  };

  function montar(estado: typeof curso.estado, conContenido = true) {
    const resumen = {
      ...curso,
      estado,
      capsulas: conContenido
        ? [
            {
              id: 'p',
              titulo: 'Inicio',
              tipo: 'DIAPOSITIVAS' as const,
              contenido: { texto: 'Hola' },
              material: null,
              revisionesJuego: [],
            },
          ]
        : [],
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
      capacitacion: {
        findFirst: jest.fn().mockImplementation(async () => ({ ...resumen })),
        update: jest.fn().mockImplementation(async ({ data }) => Object.assign(resumen, data)),
      },
      juegoRevision: { updateMany: jest.fn() },
      usuario: { findMany: jest.fn().mockResolvedValue([{ id: 'admin' }, { id: 'admin2' }]) },
      notificacion: { createMany: jest.fn(), create: jest.fn() },
    };
    const servicio = new RevisionCursoService({
      ...tx,
      $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
    } as unknown as PrismaService);
    return { servicio, tx, resumen };
  }

  test.each([
    ['enviar', 'DRAFT', null, 10, /Configura la cantidad/],
    ['enviar', 'DRAFT', 5, 6, /faltan 4 preguntas/],
    ['publicar', 'IN_REVIEW', 1, 1, /falta 1 pregunta/],
  ] as const)(
    'bloquea %s con un banco final mal configurado',
    async (accion, estado, cantidad, total, aviso) => {
      const { servicio, tx, resumen } = montar(estado);
      resumen.preguntasEvaluacion = cantidad;
      resumen.preguntas = [
        ...Array.from({ length: total }, () => ({ capsulaId: null, segundo: null })),
        { capsulaId: 'pantalla', segundo: null },
      ];
      expect((await servicio.consultar(admin, 'curso')).faltantes).toEqual(
        expect.arrayContaining([expect.stringMatching(aviso)]),
      );
      await expect(servicio.transicion(admin, 'curso', accion)).rejects.toMatchObject({
        status: 400,
        response: { message: expect.arrayContaining([expect.stringMatching(aviso)]) },
      });
      expect(tx.capacitacion.update).not.toHaveBeenCalled();
    },
  );

  test('CA1: el supervisor no ve como pendiente asignar destinatarios; el administrador sí', async () => {
    const { servicio } = montar('DRAFT', false);
    const propio = await servicio.consultar(supervisor, 'curso');
    expect(propio.faltantes).not.toContain(FALTA_DESTINATARIOS);
    expect(propio.destinatariosPendientes).toBe(true);
    expect(propio.creadoPor).toEqual({ nombre: 'Sara Quispe', rol: 'SUPERVISOR' });
    expect((await servicio.consultar(admin, 'curso')).faltantes).toContain(FALTA_DESTINATARIOS);
  });

  test('CA1: no permite enviar a revisión un borrador vacío o con contenido incompleto', async () => {
    const { servicio, tx } = montar('DRAFT', false);
    await expect(servicio.transicion(supervisor, 'curso', 'enviar')).rejects.toMatchObject({
      status: 400,
    });
    await expect(servicio.transicion(supervisor, 'curso', 'publicar')).rejects.toMatchObject({
      status: 400,
    });
    expect(tx.capacitacion.update).not.toHaveBeenCalled();
    expect(tx.notificacion.createMany).not.toHaveBeenCalled();
  });

  test('DEF-221: no publica si una pregunta quedó fuera del fragmento de video', async () => {
    const { servicio, tx, resumen } = montar('IN_REVIEW');
    Object.assign(resumen, {
      _count: { asignaciones: 1, asignacionesDirectas: 0 },
      preguntas: [{ capsulaId: 'video', segundo: 260 }],
      capsulas: [
        {
          id: 'video',
          titulo: 'Cápsula de video',
          descripcion: null,
          generadaPorIa: false,
          _count: { preguntas: 1 },
          tipo: 'VIDEO',
          contenido: { inicioSeg: 0, finSeg: 240 },
          material: { estado: 'LISTO', renderEstado: 'NO_APLICA', videoEstado: 'NO_APLICA' },
          revisionesJuego: [],
        },
      ],
    });

    await expect(servicio.transicion(admin, 'curso', 'publicar')).rejects.toMatchObject({
      status: 400,
      response: {
        message: expect.arrayContaining([
          '«Cápsula de video»: tiene una pregunta anclada fuera del fragmento del video.',
        ]),
      },
    });
    expect(tx.capacitacion.update).not.toHaveBeenCalled();
  });

  test('CA1: al enviar a revisión guarda la fecha y avisa a los administradores activos', async () => {
    const { servicio, tx } = montar('DRAFT');
    const r = await servicio.transicion(supervisor, 'curso', 'enviar');
    expect(r.curso.estado).toBe('IN_REVIEW');
    expect(r.enviadaRevisionEn).toBeInstanceOf(Date);
    expect(tx.usuario.findMany).toHaveBeenCalledWith({
      where: { empresaId: 'empresa', rol: 'ADMINISTRADOR_EMPRESA', activo: true },
      select: { id: true },
    });
    const { data } = tx.notificacion.createMany.mock.calls[0][0];
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({
      usuarioId: 'admin',
      capacitacionId: 'curso',
      tipo: 'CAPACITACION_EN_REVISION',
      titulo: 'Capacitación para revisar: Inducción',
    });
  });

  test('DEF-186: el supervisor envía a revisión aunque falte configurar la evaluación', async () => {
    const { servicio, tx, resumen } = montar('DRAFT');
    resumen.preguntasEvaluacion = null;
    resumen.preguntas = [
      { capsulaId: null, segundo: null },
      { capsulaId: null, segundo: null },
    ];

    const vista = await servicio.consultar(supervisor, 'curso');
    expect(vista.faltantes).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/Configura la cantidad/)]),
    );
    const r = await servicio.transicion(supervisor, 'curso', 'enviar');
    expect(r.curso.estado).toBe('IN_REVIEW');

    // El administrador sigue viéndolo pendiente y no puede publicar sin resolverlo.
    expect((await servicio.consultar(admin, 'curso')).faltantes).toEqual(
      expect.arrayContaining([expect.stringMatching(/Configura la cantidad/)]),
    );
    tx.capacitacion.update.mockClear();
    await expect(servicio.transicion(admin, 'curso', 'publicar')).rejects.toMatchObject({
      status: 400,
    });
    expect(tx.capacitacion.update).not.toHaveBeenCalled();
  });

  test.each(['DRAFT', 'OBSERVED'] as const)(
    'CA2: si el supervisor intenta publicar desde %s, se envía a revisión',
    async (estado) => {
      const { servicio, tx } = montar(estado);
      const r = await servicio.transicion(supervisor, 'curso', 'publicar');
      expect(r.curso.estado).toBe('IN_REVIEW');
      expect(r.publicadaEn).toBeNull();
      expect(tx.capacitacion.update).toHaveBeenCalledWith({
        where: { id: 'curso' },
        data: expect.objectContaining({ estado: 'IN_REVIEW' }),
      });
    },
  );

  test('CA2: el supervisor no publica una capacitación que ya está en revisión', async () => {
    const { servicio, tx } = montar('IN_REVIEW');
    await expect(servicio.transicion(supervisor, 'curso', 'publicar')).rejects.toThrow(
      'ya está en revisión',
    );
    expect(tx.capacitacion.update).not.toHaveBeenCalled();
  });

  test('CA2: el supervisor no puede devolver ni cambiar el modo', async () => {
    const { servicio, tx } = montar('IN_REVIEW');
    await expect(servicio.transicion(supervisor, 'curso', 'devolver', 'x')).rejects.toThrow(
      'Solo el administrador',
    );
    await expect(servicio.transicion(supervisor, 'curso', 'demo')).rejects.toThrow();
    expect(tx.capacitacion.update).not.toHaveBeenCalled();
  });

  test('una capacitación en revisión debe devolverse con observaciones, no pasar a demo', async () => {
    const { servicio, tx } = montar('IN_REVIEW');
    await expect(servicio.transicion(admin, 'curso', 'demo')).rejects.toMatchObject({
      status: 409,
    });
    await expect(servicio.transicion(admin, 'curso', 'devolver', '  ')).rejects.toMatchObject({
      status: 400,
    });
    expect(tx.capacitacion.update).not.toHaveBeenCalled();
  });

  test('el administrador devuelve: queda «Observada» y se avisa al supervisor', async () => {
    const { servicio, tx } = montar('IN_REVIEW');
    const r = await servicio.transicion(admin, 'curso', 'devolver', '  Falta el video.  ');
    expect(r.curso.estado).toBe('OBSERVED');
    expect(r.observaciones).toBe('Falta el video.');
    expect(r.notificaCreadorAlDevolver).toBe(true);
    expect(tx.notificacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        usuarioId: 'autor',
        tipo: 'CAPACITACION_OBSERVADA',
        mensaje: 'Corrige y vuelve a enviarla. Observaciones: Falta el video.',
      }),
    });
  });

  test('la devolución notifica también al administrador que creó el curso si es otra persona', async () => {
    const { servicio, tx, resumen } = montar('IN_REVIEW');
    resumen.creadoPor = { ...resumen.creadoPor, rol: 'ADMINISTRADOR_EMPRESA' };
    const resultado = await servicio.transicion(admin, 'curso', 'devolver', 'Revisar contenido');
    expect(resultado.notificaCreadorAlDevolver).toBe(true);
    expect(tx.notificacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ usuarioId: 'autor', tipo: 'CAPACITACION_OBSERVADA' }),
    });
  });

  test('el administrador publica y se avisa al supervisor que la creó', async () => {
    const { servicio, tx, resumen } = montar('IN_REVIEW');
    resumen._count = { asignaciones: 1, asignacionesDirectas: 0 };
    resumen.capsulas = [
      {
        id: 'p',
        titulo: 'Inicio',
        tipo: 'DIAPOSITIVAS',
        contenido: { texto: 'Hola' },
        material: null,
        revisionesJuego: [],
      },
    ];
    const r = await servicio.transicion(admin, 'curso', 'publicar');
    expect(r.curso.estado).toBe('PUBLISHED');
    expect(tx.notificacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ usuarioId: 'autor', tipo: 'CAPACITACION_PUBLICADA' }),
    });
  });

  test('no se avisa a sí mismo el administrador que creó y publicó su capacitación', async () => {
    const { servicio, tx, resumen } = montar('IN_REVIEW');
    resumen.creadoPorId = 'admin';
    resumen.creadoPor = { ...resumen.creadoPor, id: 'admin', rol: 'ADMINISTRADOR_EMPRESA' };
    const resultado = await servicio.transicion(admin, 'curso', 'devolver', 'Ajustar');
    expect(resultado.notificaCreadorAlDevolver).toBe(false);
    expect(tx.notificacion.create).not.toHaveBeenCalled();
  });
});
