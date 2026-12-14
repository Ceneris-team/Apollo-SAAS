import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AvanceVideoService, MSJ_SIN_AVANCE } from './avance-video.service';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from '../materiales/almacen';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU45: avance del video del trabajador', () => {
  const sesion: UsuarioSesion = {
    id: '11111111-1111-4111-8111-111111111111',
    usuario: 'juan',
    email: null,
    rol: 'TRABAJADOR',
    empresaId: 'empresa',
  };
  const CURSO = 'curso';
  const CAPSULA = 'capsula';
  const t0 = new Date('2026-12-14T15:00:00Z');
  const mas = (seg: number) => new Date(t0.getTime() + seg * 1000);

  let fila: {
    segundo_maximo: number;
    ultimo_reporte_en: Date | null;
    completada_en: Date | null;
  } | null;
  const tx = {
    avanceCapsula: { createMany: jest.fn(), update: jest.fn(), count: jest.fn() },
    avanceCapacitacion: { createMany: jest.fn(), updateMany: jest.fn() },
    $queryRaw: jest.fn(),
  };
  const db = {
    usuario: { findFirst: jest.fn() },
    historialPuesto: { findMany: jest.fn() },
    capacitacion: { findFirst: jest.fn() },
    capsula: { findFirst: jest.fn() },
    avanceCapacitacion: { findFirst: jest.fn() },
    avanceCapsula: { findUnique: jest.fn() },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const almacen = {
    firmarLectura: jest.fn((clave: string) => Promise.resolve(`https://s3/${clave}?firma`)),
  };
  let servicio: AvanceVideoService;

  beforeEach(() => {
    jest.clearAllMocks();
    db.usuario.findFirst.mockResolvedValue({ puestoId: 'operario' });
    db.historialPuesto.findMany.mockResolvedValue([]);
    db.capacitacion.findFirst.mockResolvedValue({
      id: CURSO,
      empresaId: 'empresa',
      notaMinima: 11,
      intentos: 3,
      asignaciones: [{ puestoId: 'operario' }],
    });
    db.capsula.findFirst.mockResolvedValue({
      id: CAPSULA,
      titulo: 'Uso de EPP',
      tipo: 'VIDEO',
      contenido: { inicioSeg: 10, finSeg: 610 },
      material: { claveS3: 'videos/epp.mp4', estado: 'LISTO', extension: 'mp4' },
    });
    db.avanceCapacitacion.findFirst.mockResolvedValue(null);
    db.avanceCapsula.findUnique.mockResolvedValue(null);
    fila = { segundo_maximo: 100, ultimo_reporte_en: t0, completada_en: null };
    // Primera llamada: la fila bloqueada; siguientes: el bloqueo del avance del curso.
    tx.$queryRaw.mockImplementation(() => Promise.resolve(fila ? [fila] : []));
    tx.avanceCapsula.count.mockResolvedValue(1);
    servicio = new AvanceVideoService(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
    );
  });

  describe('obtener', () => {
    it('firma el video y devuelve desde dónde puede seguir', async () => {
      db.avanceCapsula.findUnique.mockResolvedValue({ segundoMaximo: 250, completadaEn: null });
      const r = await servicio.obtener(sesion, CURSO, CAPSULA);
      expect(r).toEqual(
        expect.objectContaining({
          url: 'https://s3/videos/epp.mp4?firma',
          tipo: 'video/mp4',
          inicioSeg: 10,
          finSeg: 610,
          avance: { segundoMaximo: 250, completada: false, registra: true },
        }),
      );
      expect(db.capacitacion.findFirst.mock.calls[0][0].where).toEqual(
        expect.objectContaining({ id: CURSO, empresaId: 'empresa', estado: 'PUBLISHED' }),
      );
    });

    it('sin avance empieza en el inicio del fragmento', async () => {
      const r = await servicio.obtener(sesion, CURSO, CAPSULA);
      expect(r.avance).toEqual({ segundoMaximo: 10, completada: false, registra: true });
    });

    it('una cápsula completada o un curso aprobado se repasa libremente', async () => {
      db.avanceCapsula.findUnique.mockResolvedValue({ segundoMaximo: 610, completadaEn: t0 });
      expect((await servicio.obtener(sesion, CURSO, CAPSULA)).avance).toEqual({
        segundoMaximo: 610,
        completada: true,
        registra: true,
      });
      db.avanceCapsula.findUnique.mockResolvedValue(null);
      db.avanceCapacitacion.findFirst.mockResolvedValue({
        capsulasCompletadas: 4,
        mejorNota: 18,
        intentosUsados: 1,
        iniciadoEn: t0,
      });
      expect((await servicio.obtener(sesion, CURSO, CAPSULA)).avance).toEqual({
        segundoMaximo: 610,
        completada: true,
        registra: false,
      });
    });

    it('rechaza otros roles, lo que no le toca y cápsulas que no son de video', async () => {
      await expect(
        servicio.obtener({ ...sesion, rol: 'SUPERVISOR' }, CURSO, CAPSULA),
      ).rejects.toBeInstanceOf(ForbiddenException);
      db.capacitacion.findFirst.mockResolvedValueOnce(null);
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      db.capsula.findFirst.mockResolvedValueOnce({
        id: CAPSULA,
        titulo: 'x',
        tipo: 'DIAPOSITIVAS',
        contenido: {},
        material: { claveS3: 'a.pdf', estado: 'LISTO', extension: 'pdf' },
      });
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('registrar', () => {
    it('acepta el avance normal y guarda el nuevo máximo', async () => {
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 110, mas(10))).resolves.toEqual({
        segundoMaximo: 110,
        completada: false,
      });
      expect(tx.avanceCapsula.update).toHaveBeenCalledWith({
        where: { usuarioId_capsulaId: { usuarioId: sesion.id, capsulaId: CAPSULA } },
        data: { ultimoReporteEn: mas(10), segundoMaximo: 110 },
      });
      // No es el primer reporte ni completa: no toca el avance del curso.
      expect(tx.avanceCapacitacion.createMany).not.toHaveBeenCalled();
    });

    it('CA2: rechaza con 422 un salto que no cabe en el tiempo real y no guarda nada', async () => {
      const error = await servicio
        .registrar(sesion, CURSO, CAPSULA, 610, mas(10))
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect((error as UnprocessableEntityException).getResponse()).toEqual(
        expect.objectContaining({ segundoMaximo: 100 }),
      );
      expect(tx.avanceCapsula.update).not.toHaveBeenCalled();
      expect(tx.avanceCapacitacion.createMany).not.toHaveBeenCalled();
    });

    it('el primer reporte marca la capacitación como iniciada', async () => {
      fila = { segundo_maximo: 10, ultimo_reporte_en: null, completada_en: null };
      await servicio.registrar(sesion, CURSO, CAPSULA, 20, t0);
      expect(tx.avanceCapsula.createMany).toHaveBeenCalledWith({
        data: [
          {
            empresaId: 'empresa',
            usuarioId: sesion.id,
            capacitacionId: CURSO,
            capsulaId: CAPSULA,
            segundoMaximo: 10,
          },
        ],
        skipDuplicates: true,
      });
      expect(tx.avanceCapacitacion.createMany).toHaveBeenCalledWith({
        data: [{ usuarioId: sesion.id, capacitacionId: CURSO, iniciadoEn: t0 }],
        skipDuplicates: true,
      });
      expect(tx.avanceCapacitacion.updateMany).toHaveBeenCalledWith({
        where: { usuarioId: sesion.id, capacitacionId: CURSO, iniciadoEn: null },
        data: { iniciadoEn: t0 },
      });
      expect(tx.avanceCapsula.count).not.toHaveBeenCalled();
    });

    it('al llegar al final completa la cápsula y recalcula las completadas del curso', async () => {
      fila = { segundo_maximo: 600, ultimo_reporte_en: t0, completada_en: null };
      tx.avanceCapsula.count.mockResolvedValue(2);
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 610, mas(10))).resolves.toEqual({
        segundoMaximo: 610,
        completada: true,
      });
      expect(tx.avanceCapsula.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { ultimoReporteEn: mas(10), segundoMaximo: 610, completadaEn: mas(10) },
        }),
      );
      expect(tx.avanceCapsula.count).toHaveBeenCalledWith({
        where: { usuarioId: sesion.id, capacitacionId: CURSO, completadaEn: { not: null } },
      });
      expect(tx.avanceCapacitacion.updateMany).toHaveBeenCalledWith({
        where: { usuarioId: sesion.id, capacitacionId: CURSO },
        data: { capsulasCompletadas: 2 },
      });
    });

    it('una cápsula ya completada no se vuelve a escribir', async () => {
      fila = { segundo_maximo: 610, ultimo_reporte_en: t0, completada_en: t0 };
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 50, mas(5))).resolves.toEqual({
        segundoMaximo: 610,
        completada: true,
      });
      expect(tx.avanceCapsula.update).not.toHaveBeenCalled();
    });

    it('rechaza posiciones fuera del fragmento', async () => {
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 2, mas(10))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('HU-16: una capacitación de un puesto anterior queda solo para consulta', async () => {
      db.usuario.findFirst.mockResolvedValue({ puestoId: 'operario' });
      db.historialPuesto.findMany.mockResolvedValue([{ puestoAnteriorId: 'soldador' }]);
      db.capacitacion.findFirst.mockResolvedValue({
        id: CURSO,
        empresaId: 'empresa',
        notaMinima: 11,
        intentos: 3,
        asignaciones: [{ puestoId: 'soldador' }],
      });
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 110, mas(10))).rejects.toThrow(
        MSJ_SOLO_CONSULTA,
      );
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('una capacitación aprobada o sin intentos ya no admite avance', async () => {
      db.avanceCapacitacion.findFirst.mockResolvedValue({
        capsulasCompletadas: 1,
        mejorNota: 8,
        intentosUsados: 3,
        iniciadoEn: t0,
      });
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 110, mas(10))).rejects.toThrow(
        MSJ_SIN_AVANCE,
      );
    });
  });
});
