import { pendientesCurso, RevisionCursoService } from './revision-curso.service';
import type { PrismaService } from '../prisma/prisma.service';

const curso: Parameters<typeof pendientesCurso>[0] = {
  id: 'curso',
  titulo: 'Inducción',
  estado: 'IN_REVIEW',
  creadoPorId: 'autor',
  permitirRetroceder: true,
  permitirRepetirJuegos: false,
  observacionesRevision: null,
  publicadaEn: null,
  publicadaPor: null,
  _count: { asignaciones: 0, asignacionesDirectas: 0 },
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

test('bloquea publicar diapositivas sin render y juegos sin configuración', () => {
  const capsulas: typeof curso.capsulas = [
    {
      id: 'slide',
      titulo: 'Guía',
      tipo: 'DIAPOSITIVAS',
      contenido: { desde: 1, hasta: 2 },
      material: { estado: 'LISTO', renderEstado: 'PROCESANDO' },
      revisionesJuego: [],
    },
    {
      id: 'juego',
      titulo: 'Orden',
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
