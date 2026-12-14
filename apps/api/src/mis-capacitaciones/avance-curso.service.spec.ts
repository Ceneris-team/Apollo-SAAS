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
  const revision = '00000000-0000-4000-8000-0000000000aa';
  const punto = {
    version: '3:2',
    seccionId: d,
    completadas: [v, 'preguntas', '00000000-0000-4000-8000-0000000000ff'],
    respuestas: {},
    posiciones: {
      [v]: { segundo: 42.5 },
      [d]: { diapositiva: 7 },
      [j]: { juego: { revisionId: revision, estado: { indice: 2 } } },
    },
  };
  const db = {
    usuario: { findFirst: jest.fn() },
    historialPuesto: { findMany: jest.fn() },
    capacitacion: { findFirst: jest.fn() },
    avanceCapacitacion: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };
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
      capsulas: [{ id: v }, { id: d }, { id: j }],
    });
    db.avanceCapacitacion.findUnique.mockResolvedValue(null);
    db.avanceCapacitacion.updateMany.mockResolvedValue({ count: 0 });
    db.avanceCapacitacion.create.mockResolvedValue({});
    servicio = new AvanceCursoService(db as unknown as PrismaService);
  });

  it('CA1: el primer guardado crea el avance con el punto y marca el curso como iniciado', async () => {
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).resolves.toEqual({
      guardado: true,
      guardadoEn: ahora.toISOString(),
    });
    expect(db.avanceCapacitacion.create).toHaveBeenCalledWith({
      data: {
        usuarioId: 'juan',
        capacitacionId: 'epp',
        puntoGuardado: punto,
        puntoGuardadoEn: ahora,
        // Solo cuentan las cápsulas del curso (no «preguntas» ni ids ajenos).
        capsulasCompletadas: 1,
        iniciadoEn: ahora,
      },
    });
  });

  it('CA1: los siguientes guardados actualizan solo el intento en curso, sin pisar un cierre', async () => {
    const iniciado = new Date('2026-12-10T10:00:00Z');
    db.avanceCapacitacion.findUnique.mockResolvedValue({
      reiniciadoEn: null,
      completadoEn: null,
      mejorNota: null,
      intentosUsados: 0,
      iniciadoEn: iniciado,
    });
    db.avanceCapacitacion.updateMany.mockResolvedValue({ count: 1 });
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).resolves.toMatchObject({
      guardado: true,
    });
    expect(db.avanceCapacitacion.updateMany).toHaveBeenCalledWith({
      where: { usuarioId: 'juan', capacitacionId: 'epp', completadoEn: null, reiniciadoEn: null },
      data: expect.objectContaining({ iniciadoEn: iniciado, puntoGuardado: punto }),
    });
    expect(db.avanceCapacitacion.create).not.toHaveBeenCalled();
  });

  it('si otro dispositivo cerró el intento entre la lectura y la escritura, no guarda', async () => {
    db.avanceCapacitacion.findUnique.mockResolvedValue({
      reiniciadoEn: null,
      completadoEn: null,
      mejorNota: null,
      intentosUsados: 0,
      iniciadoEn: ahora,
    });
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).resolves.toEqual({
      guardado: false,
    });
    expect(db.avanceCapacitacion.create).not.toHaveBeenCalled();
  });

  it('un intento ya finalizado o aprobado no se vuelve a abrir con un punto viejo', async () => {
    db.avanceCapacitacion.findUnique.mockResolvedValue({
      reiniciadoEn: null,
      completadoEn: ahora,
      mejorNota: 9,
      intentosUsados: 1,
      iniciadoEn: ahora,
    });
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).resolves.toEqual({
      guardado: false,
    });
    expect(db.avanceCapacitacion.updateMany).not.toHaveBeenCalled();
  });

  it('rechaza un punto de otra versión del recorrido o de otro intento', async () => {
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, version: '2:2' }, ahora),
    ).rejects.toThrow(ConflictException);
    db.avanceCapacitacion.findUnique.mockResolvedValue({
      reiniciadoEn: new Date('2026-12-12T00:00:00Z'),
      completadoEn: null,
      mejorNota: 8,
      intentosUsados: 1,
      iniciadoEn: ahora,
    });
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).rejects.toThrow(
      'El intento cambió',
    );
  });

  it('valida la forma y el tamaño del punto', async () => {
    await expect(
      servicio.guardar(sesion, 'epp', { ...punto, extra: true }, ahora),
    ).rejects.toThrow(BadRequestException);
    await expect(
      servicio.guardar(
        sesion,
        'epp',
        { ...punto, posiciones: { [v]: { segundo: -1 } } },
        ahora,
      ),
    ).rejects.toThrow(BadRequestException);
    const enorme = {
      ...punto,
      posiciones: { [j]: { juego: { revisionId: revision, estado: 'x'.repeat(MAX_BYTES_PUNTO) } } },
    };
    await expect(servicio.guardar(sesion, 'epp', enorme, ahora)).rejects.toThrow(
      'demasiado grande',
    );
  });

  it('HU-16: un curso de un puesto anterior queda solo para consulta', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    db.avanceCapacitacion.findFirst.mockResolvedValue({ id: 'a' });
    await expect(servicio.guardar(sesion, 'epp', punto, ahora)).rejects.toThrow(
      MSJ_SOLO_CONSULTA,
    );
    await expect(
      servicio.guardar({ ...sesion, rol: 'SUPERVISOR' }, 'epp', punto, ahora),
    ).rejects.toThrow(ForbiddenException);
  });

  it('CA2: el punto solo se retoma en la misma versión e intento', () => {
    expect(puntoVigente(punto, '3:2', undefined)).toEqual(punto);
    expect(puntoVigente(punto, '4:2', undefined)).toBeNull();
    expect(puntoVigente(punto, '3:2', '2026-12-12T00:00:00.000Z')).toBeNull();
    expect(puntoVigente({ basura: 1 }, '3:2', undefined)).toBeNull();
    expect(puntoVigente(null, '3:2', undefined)).toBeNull();
  });
});
