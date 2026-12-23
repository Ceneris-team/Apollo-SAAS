import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AvanceVideoService, MSJ_SIN_AVANCE } from './avance-video.service';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { PrismaService } from '../prisma/prisma.service';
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
    saldo_seg?: number;
  } | null;
  /** Respuesta de la consulta «asignada hoy» (puesto actual o asignación directa). */
  let vigente: { id: string } | null;
  const tx = {
    avanceCapsula: { createMany: jest.fn(), update: jest.fn() },
    avanceCapacitacion: { createMany: jest.fn(), updateMany: jest.fn() },
    // HU-46: preguntas del video y respuestas correctas del intento.
    pregunta: { findMany: jest.fn() },
    eventoAprendizaje: { findMany: jest.fn(), create: jest.fn() },
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
  const db = {
    usuario: { findFirst: jest.fn() },
    historialPuesto: { findMany: jest.fn() },
    capacitacion: { findFirst: jest.fn() },
    capsula: { findFirst: jest.fn() },
    avanceCapacitacion: { findFirst: jest.fn() },
    avanceCapsula: { findUnique: jest.fn() },
    pregunta: { findMany: jest.fn() },
    eventoAprendizaje: { findMany: jest.fn(), create: jest.fn() },
    intentoManipulacion: { create: jest.fn() },
    // El servicio también usa usuario/historialPuesto/capacitacion/capsula dentro de
    // la transacción (contextoVideoTrabajador): el cliente los expone desde `db` para
    // que las aserciones sobre esos mocks sigan viendo las llamadas.
    $transaction: jest.fn((fn: (t: Record<string, unknown>) => unknown) =>
      fn({
        usuario: db.usuario,
        historialPuesto: db.historialPuesto,
        capacitacion: db.capacitacion,
        capsula: db.capsula,
        ...tx,
        avanceCapacitacion: { ...db.avanceCapacitacion, ...tx.avanceCapacitacion },
      }),
    ),
  };
  let servicio: AvanceVideoService;
  /** Primera consulta: la capacitación visible; segunda: si está asignada hoy. */
  const armar = () =>
    db.capacitacion.findFirst
      .mockReset()
      .mockResolvedValueOnce({ id: CURSO, empresaId: 'empresa', intentos: 3 })
      .mockImplementationOnce(() => Promise.resolve(vigente))
      .mockResolvedValueOnce({ capsulas: [{ id: CAPSULA, tipo: 'VIDEO' }], avances: [] });

  beforeEach(() => {
    jest.clearAllMocks();
    db.usuario.findFirst.mockResolvedValue({ puestoId: 'operario' });
    db.historialPuesto.findMany.mockResolvedValue([]);
    vigente = { id: CURSO };
    armar();
    db.capsula.findFirst.mockResolvedValue({
      tipo: 'VIDEO',
      contenido: { inicioSeg: 10, finSeg: 610 },
      material: { estado: 'LISTO' },
    });
    db.avanceCapacitacion.findFirst.mockResolvedValue(null);
    db.avanceCapsula.findUnique.mockResolvedValue(null);
    db.pregunta.findMany.mockResolvedValue([]);
    db.eventoAprendizaje.findMany.mockResolvedValue([]);
    fila = { segundo_maximo: 100, ultimo_reporte_en: t0, completada_en: null };
    tx.$queryRaw.mockImplementation(() => Promise.resolve(fila ? [{ saldo_seg: 2, ...fila }] : []));
    db.intentoManipulacion.create.mockResolvedValue({});
    tx.pregunta.findMany.mockResolvedValue([]);
    tx.eventoAprendizaje.findMany.mockResolvedValue([]);
    servicio = new AvanceVideoService(db as unknown as PrismaService);
  });

  describe('obtener', () => {
    it('devuelve hasta dónde vio para retomar y limitar el adelanto', async () => {
      db.avanceCapsula.findUnique.mockResolvedValue({ segundoMaximo: 250, completadaEn: null });
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).resolves.toEqual({
        segundoMaximo: 250,
        completada: false,
        registra: true,
      });
      expect(db.capacitacion.findFirst.mock.calls[0][0].where).toEqual(
        expect.objectContaining({ id: CURSO, empresaId: 'empresa', estado: 'PUBLISHED' }),
      );
      // Asignada hoy: puesto actual o asignación directa (HU-16).
      expect(db.capacitacion.findFirst.mock.calls[1][0].where).toEqual({
        id: CURSO,
        empresaId: 'empresa',
        estado: 'PUBLISHED',
        OR: [
          { asignacionesDirectas: { some: { empresaId: 'empresa', usuarioId: sesion.id } } },
          { asignaciones: { some: { puestoId: 'operario' } } },
        ],
      });
    });

    it('sin avance empieza en el inicio del fragmento', async () => {
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).resolves.toEqual({
        segundoMaximo: 10,
        completada: false,
        registra: true,
      });
    });

    it('una cápsula completada se repasa libremente', async () => {
      db.avanceCapsula.findUnique.mockResolvedValue({ segundoMaximo: 610, completadaEn: t0 });
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).resolves.toEqual({
        segundoMaximo: 610,
        completada: true,
        registra: true,
      });
    });

    it('un curso aprobado se repasa libremente y ya no registra avance', async () => {
      db.avanceCapacitacion.findFirst.mockResolvedValue({
        aprobadoEn: t0,
        completadoEn: t0,
        intentosUsados: 1,
      });
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).resolves.toEqual({
        segundoMaximo: 610,
        completada: true,
        registra: false,
      });
    });

    it('rechaza otros roles', async () => {
      await expect(
        servicio.obtener({ ...sesion, rol: 'SUPERVISOR' }, CURSO, CAPSULA),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('lo que no le toca responde 404', async () => {
      db.capacitacion.findFirst.mockReset().mockResolvedValue(null);
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('una cápsula que no es de video responde 400', async () => {
      db.capsula.findFirst.mockResolvedValue({
        tipo: 'DIAPOSITIVAS',
        contenido: {},
        material: { estado: 'LISTO' },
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
        // Saldo: 2 + 10 s × 1,1 − 10 s avanzados.
        data: { ultimoReporteEn: mas(10), saldoSeg: expect.closeTo(3), segundoMaximo: 110 },
      });
      // No es el primer reporte: no toca el avance del curso.
      expect(tx.avanceCapacitacion.createMany).not.toHaveBeenCalled();
    });

    it('CA2: rechaza con 422 un salto que no cabe en el tiempo real y no reconoce avance', async () => {
      const error = await servicio
        .registrar(sesion, CURSO, CAPSULA, 610, mas(10))
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect((error as UnprocessableEntityException).getResponse()).toEqual(
        expect.objectContaining({ segundoMaximo: 100 }),
      );
      // Solo avanza el reloj del saldo: ni máximo, ni completada, ni evento.
      expect(tx.avanceCapsula.update).toHaveBeenCalledWith({
        where: { usuarioId_capsulaId: { usuarioId: sesion.id, capsulaId: CAPSULA } },
        data: { ultimoReporteEn: mas(10), saldoSeg: expect.closeTo(13) },
      });
      expect(tx.eventoAprendizaje.create).not.toHaveBeenCalled();
    });

    it('APO-411 (DEF-156, CP-797): el salto rechazado queda en la auditoría', async () => {
      await servicio.registrar(sesion, CURSO, CAPSULA, 610, mas(10)).catch(() => undefined);
      expect(db.intentoManipulacion.create).toHaveBeenCalledWith({
        data: {
          empresaId: 'empresa',
          usuarioId: sesion.id,
          capacitacionId: CURSO,
          capsulaId: CAPSULA,
          tipo: 'AVANCE_VIDEO',
          valorEnviado: 610,
          avanceValidado: 100,
          ocurridoEn: mas(10),
        },
      });
      // Se escribe con el cliente normal, fuera de la transacción que responde 422.
      expect(tx).not.toHaveProperty('intentoManipulacion');
    });

    it('APO-411: si la auditoría falla, el rechazo se responde igual', async () => {
      db.intentoManipulacion.create.mockRejectedValue(new Error('caída'));
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 610, mas(10))).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
    });

    it('DEF-85 (CP-787): el primer reporte no completa un video corto sin reproducirlo', async () => {
      db.capsula.findFirst.mockResolvedValue({
        tipo: 'VIDEO',
        contenido: { inicioSeg: 0, finSeg: 20 },
        material: { estado: 'LISTO' },
      });
      fila = { segundo_maximo: 0, ultimo_reporte_en: null, completada_en: null };
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 20, t0)).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      expect(tx.avanceCapsula.update.mock.calls[0][0].data).not.toHaveProperty('completadaEn');
      expect(tx.avanceCapsula.update.mock.calls[0][0].data).not.toHaveProperty('segundoMaximo');
    });

    it('el primer reporte crea el registro y marca la capacitación como iniciada', async () => {
      fila = { segundo_maximo: 10, ultimo_reporte_en: null, completada_en: null };
      // Sin reportes previos solo cabe la holgura de red (2 s).
      await servicio.registrar(sesion, CURSO, CAPSULA, 12, t0);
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
    });

    it('al llegar al final completa la cápsula', async () => {
      fila = { segundo_maximo: 600, ultimo_reporte_en: t0, completada_en: null };
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 610, mas(10))).resolves.toEqual({
        segundoMaximo: 610,
        completada: true,
      });
      expect(tx.avanceCapsula.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            ultimoReporteEn: mas(10),
            saldoSeg: expect.closeTo(3),
            segundoMaximo: 610,
            completadaEn: mas(10),
          },
        }),
      );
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

    it('HU-16: lo que ya no está asignado queda solo para consulta', async () => {
      vigente = null;
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 110, mas(10))).rejects.toThrow(
        MSJ_SOLO_CONSULTA,
      );
      expect(tx.avanceCapsula.createMany).not.toHaveBeenCalled();
      expect(tx.eventoAprendizaje.create).not.toHaveBeenCalled();
    });

    it('un intento terminado o sin intentos ya no admite avance', async () => {
      db.avanceCapacitacion.findFirst.mockResolvedValue({
        aprobadoEn: null,
        completadoEn: t0,
        intentosUsados: 1,
      });
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 110, mas(10))).rejects.toThrow(
        MSJ_SIN_AVANCE,
      );
      expect(tx.avanceCapsula.createMany).not.toHaveBeenCalled();
      expect(tx.eventoAprendizaje.create).not.toHaveBeenCalled();
    });
  });

  describe('HU-46: preguntas pendientes en el video', () => {
    it('el avance no pasa de la primera pregunta sin responder', async () => {
      tx.pregunta.findMany.mockResolvedValue([
        { id: 'p1', segundo: 110 },
        { id: 'p2', segundo: 200 },
      ]);
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 125, mas(25))).resolves.toEqual({
        segundoMaximo: 110.5,
        completada: false,
      });
      expect(tx.avanceCapsula.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ segundoMaximo: 110.5 }),
        }),
      );
    });

    it('una pregunta respondida bien ya no frena el avance', async () => {
      tx.pregunta.findMany.mockResolvedValue([
        { id: 'p1', segundo: 110 },
        { id: 'p2', segundo: 200 },
      ]);
      tx.eventoAprendizaje.findMany.mockResolvedValue([{ preguntaId: 'p1' }]);
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 125, mas(25))).resolves.toEqual({
        segundoMaximo: 125,
        completada: false,
      });
      expect(tx.eventoAprendizaje.findMany).toHaveBeenCalledWith({
        where: {
          usuarioId: sesion.id,
          capsulaId: CAPSULA,
          tipo: 'RESPUESTA_PREGUNTA_VIDEO',
          correcta: true,
        },
        select: { preguntaId: true },
      });
    });

    it('con una pregunta pendiente al final, el video no se completa', async () => {
      fila = { segundo_maximo: 600, ultimo_reporte_en: t0, completada_en: null };
      tx.pregunta.findMany.mockResolvedValue([{ id: 'p9', segundo: 609 }]);
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 610, mas(15))).resolves.toEqual({
        segundoMaximo: 609.5,
        completada: false,
      });
      expect(tx.avanceCapsula.update.mock.calls[0][0].data).not.toHaveProperty('completadaEn');
    });

    it('un video completo con una pregunta agregada después no cuenta y retoma en ella', async () => {
      db.avanceCapsula.findUnique.mockResolvedValue({ segundoMaximo: 610, completadaEn: t0 });
      db.pregunta.findMany.mockResolvedValue([{ id: 'nueva', segundo: 300 }]);
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).resolves.toEqual({
        segundoMaximo: 300.5,
        completada: false,
        registra: true,
      });
    });

    it('con la pregunta respondida, un video completo sigue siéndolo', async () => {
      db.avanceCapsula.findUnique.mockResolvedValue({ segundoMaximo: 610, completadaEn: t0 });
      db.pregunta.findMany.mockResolvedValue([{ id: 'nueva', segundo: 300 }]);
      db.eventoAprendizaje.findMany.mockResolvedValue([{ preguntaId: 'nueva' }]);
      await expect(servicio.obtener(sesion, CURSO, CAPSULA)).resolves.toEqual({
        segundoMaximo: 610,
        completada: true,
        registra: true,
      });
    });

    it('al registrar, un video ya completo con una pregunta pendiente no se da por completo', async () => {
      fila = { segundo_maximo: 610, ultimo_reporte_en: t0, completada_en: t0 };
      tx.pregunta.findMany.mockResolvedValue([{ id: 'nueva', segundo: 300 }]);
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 305, mas(10))).resolves.toEqual({
        segundoMaximo: 610,
        completada: false,
      });
      // Respondida: vuelve a contar como completo.
      tx.eventoAprendizaje.findMany.mockResolvedValue([{ preguntaId: 'nueva' }]);
      armar();
      await expect(servicio.registrar(sesion, CURSO, CAPSULA, 320, mas(30))).resolves.toEqual({
        segundoMaximo: 610,
        completada: true,
      });
    });
  });
});
