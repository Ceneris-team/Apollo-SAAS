import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PreguntasService } from './preguntas.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import type { AiGatewayConfigService } from '../ai-gateway/ai-gateway.config';
import type { CreditosIaService } from '../limites/creditos-ia.service';
import type { AlmacenMaterial } from '../materiales/almacen';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU-25: fuente, revisión y regeneración de preguntas', () => {
  const sesion: UsuarioSesion = {
    id: 'sup-1',
    usuario: 'supervisor',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'emp-1',
  };

  const curso = {
    id: 'curso-1',
    empresaId: 'emp-1',
    titulo: 'Seguridad en altura',
    estado: 'DRAFT',
    versionPreguntas: 3,
  };

  const tx = {
    capacitacion: { updateMany: jest.fn() },
    capsula: { findFirst: jest.fn() },
    pregunta: {
      count: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
  };

  const db = {
    capacitacion: { findFirst: jest.fn() },
    capsula: { findMany: jest.fn() },
    materialCapacitacion: { findFirst: jest.fn() },
    pregunta: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };

  const ai = { completar: jest.fn() };
  const aiConfig = { read: jest.fn() };
  const creditos = { consumir: jest.fn(), devolver: jest.fn() };
  const almacen = {
    firmarLectura: jest.fn(),
    existe: jest.fn(),
    descargar: jest.fn(),
  };

  let servicio: PreguntasService;

  beforeEach(() => {
    jest.clearAllMocks();
    db.capacitacion.findFirst.mockResolvedValue(curso);
    db.capsula.findMany.mockResolvedValue([]);
    db.pregunta.findMany.mockResolvedValue([]);
    tx.capacitacion.updateMany.mockResolvedValue({ count: 1 });
    tx.pregunta.updateMany.mockResolvedValue({ count: 1 });
    aiConfig.read.mockReturnValue({ provider: 'bedrock', modelId: 'sonnet' });
    creditos.consumir.mockResolvedValue({ id: 'mov-1', creditos: 10 });
    almacen.firmarLectura.mockResolvedValue('https://cdn.test/slide-7.webp?sig=1');
    almacen.existe.mockResolvedValue(0);

    servicio = new PreguntasService(
      db as unknown as PrismaService,
      ai as unknown as AiGatewayService,
      aiConfig as unknown as AiGatewayConfigService,
      creditos as unknown as CreditosIaService,
      almacen as unknown as AlmacenMaterial,
    );
  });

  it('listar incluye cápsulas DIAPOSITIVAS con material y resuelve fuente exacta o aproximada', async () => {
    db.capsula.findMany.mockResolvedValue([
      {
        id: 'cap-slide',
        tipo: 'DIAPOSITIVAS',
        titulo: 'Uso de arnés',
        orden: 1,
        materialId: 'mat-pdf',
        contenido: { desde: 5, hasta: 10 },
        material: { id: 'mat-pdf', nombre: 'guia.pdf' },
      },
      {
        id: 'cap-vid',
        tipo: 'VIDEO',
        titulo: 'Inspección',
        orden: 2,
        materialId: 'mat-vid',
        contenido: { inicioSeg: 0, finSeg: 120 },
        material: { id: 'mat-vid', nombre: 'video.mp4' },
      },
    ]);
    db.pregunta.findMany.mockResolvedValue([
      {
        id: 'p-slide-exacta',
        tipo: 'OPCION_UNICA',
        origen: 'IA',
        enunciado: '¿Qué revisar en el arnés?',
        opciones: [{ id: 'a', texto: 'Costuras', correcta: true }],
        explicacion: 'Revisar costuras.',
        capsulaId: 'cap-slide',
        segundo: null,
        orden: 1,
        actualizadoEn: new Date('2026-12-15T10:00:00Z'),
        fuente: { tipo: 'DIAPOSITIVA', materialId: 'mat-pdf', numero: 7 },
        regeneraciones: 1,
        editadaPorHumano: false,
        revisada: true,
      },
      {
        id: 'p-slide-backfill',
        tipo: 'OPCION_UNICA',
        origen: 'IA',
        enunciado: '¿Cuándo cambiarlo?',
        opciones: [{ id: 'a', texto: 'Si tiene cortes', correcta: true }],
        explicacion: 'Ante cualquier corte.',
        capsulaId: 'cap-slide',
        segundo: null,
        orden: 2,
        actualizadoEn: new Date('2026-12-15T10:00:00Z'),
        fuente: null,
        regeneraciones: 0,
        editadaPorHumano: false,
        revisada: false,
      },
    ]);

    const res = await servicio.listar(sesion, 'curso-1');

    expect(db.capsula.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          capacitacionId: 'curso-1',
          OR: [{ tipo: 'VIDEO' }, { tipo: 'DIAPOSITIVAS' }],
        },
      }),
    );
    expect(res.capsulasDiapositivas).toEqual([
      expect.objectContaining({ id: 'cap-slide', materialId: 'mat-pdf', desde: 5, hasta: 10 }),
    ]);
    expect(res.iaDisponible).toBe(true);
    expect(res.preguntas[0].fuente).toMatchObject({
      tipo: 'DIAPOSITIVA',
      etiqueta: 'Diapositiva 7',
      numero: 7,
      aproximada: false,
    });
    expect(res.preguntas[0].revisada).toBe(true);
    expect(res.preguntas[1].fuente).toMatchObject({
      tipo: 'DIAPOSITIVA',
      etiqueta: 'Diapositivas 5–10',
      desde: 5,
      hasta: 10,
      aproximada: true,
    });
  });

  it('fuente devuelve segmentos resaltados para VIDEO y URL firmada para DIAPOSITIVA', async () => {
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-vid',
      origen: 'IA',
      capsulaId: 'cap-vid',
      segundo: 45,
      fuente: {
        tipo: 'VIDEO',
        inicioSeg: 30,
        finSeg: 50,
        texto: 'Revisa el mosquetón antes de subir.',
      },
      capsula: {
        id: 'cap-vid',
        titulo: 'Inspección',
        materialId: 'mat-vid',
        contenido: { inicioSeg: 0, finSeg: 120 },
        material: {
          id: 'mat-vid',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcion: [
            { inicioSeg: 0, finSeg: 25, texto: 'Bienvenidos al módulo.' },
            { inicioSeg: 32, finSeg: 48, texto: 'Revisa el mosquetón antes de subir.' },
            { inicioSeg: 60, finSeg: 90, texto: 'Luego asegura la línea de vida.' },
          ],
        },
      },
    });

    const resVideo = await servicio.fuente(sesion, 'curso-1', 'p-vid');
    expect(resVideo.tipo).toBe('VIDEO');
    expect(resVideo.video?.segmentos).toEqual([
      { inicioSeg: 0, finSeg: 25, texto: 'Bienvenidos al módulo.', resaltado: false },
      { inicioSeg: 32, finSeg: 48, texto: 'Revisa el mosquetón antes de subir.', resaltado: true },
      { inicioSeg: 60, finSeg: 90, texto: 'Luego asegura la línea de vida.', resaltado: false },
    ]);

    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-slide',
      origen: 'IA',
      capsulaId: 'cap-slide',
      segundo: null,
      fuente: { tipo: 'DIAPOSITIVA', materialId: 'mat-pdf', numero: 2 },
      capsula: {
        id: 'cap-slide',
        titulo: 'Uso de arnés',
        materialId: 'mat-pdf',
        contenido: { desde: 1, hasta: 3 },
        material: {
          id: 'mat-pdf',
          renderEstado: 'LISTO',
          render: {
            prefijo: 'emp-1/mat-pdf/',
            paginas: 3,
            anchos: [480, 1280],
            hojas: [
              { pagina: 1, ancho: 1280, alto: 720, lqip: 'data:image/webp;base64,1' },
              { pagina: 2, ancho: 1280, alto: 720, lqip: 'data:image/webp;base64,2' },
              { pagina: 3, ancho: 1280, alto: 720, lqip: 'data:image/webp;base64,3' },
            ],
          },
          transcripcion: null,
        },
      },
    });

    const resSlide = await servicio.fuente(sesion, 'curso-1', 'p-slide');
    expect(resSlide.tipo).toBe('DIAPOSITIVA');
    expect(resSlide.diapositiva).toMatchObject({
      numero: 2,
      totalPaginas: 3,
      lqip: 'data:image/webp;base64,2',
      url: 'https://cdn.test/slide-7.webp?sig=1',
    });
  });

  it('regenerar consume créditos, reemplaza solo esa pregunta y conserva orden y anclaje', async () => {
    db.pregunta.findFirst.mockResolvedValue({
      id: 'p-1',
      origen: 'IA',
      enunciado: 'Pregunta original',
      capsulaId: 'cap-vid',
      segundo: 45,
      orden: 2,
      fuente: {
        tipo: 'VIDEO',
        inicioSeg: 30,
        finSeg: 50,
        texto: 'Revisa el mosquetón antes de subir.',
      },
      capsula: {
        id: 'cap-vid',
        tipo: 'VIDEO',
        titulo: 'Inspección',
        descripcion: 'Inspección previa',
        materialId: 'mat-vid',
        contenido: { inicioSeg: 0, finSeg: 120 },
        material: {
          id: 'mat-vid',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcion: [
            { inicioSeg: 30, finSeg: 50, texto: 'Revisa el mosquetón antes de subir.' },
          ],
        },
      },
    });
    db.pregunta.findMany.mockResolvedValue([{ enunciado: 'Pregunta hermana' }]);
    ai.completar.mockResolvedValue(
      JSON.stringify({
        id: 'p-new',
        type: 'OPCION_UNICA',
        questionText: '¿Qué elemento debes verificar antes de ascender?',
        options: [
          { id: 'a', text: 'El mosquetón' },
          { id: 'b', text: 'El color del casco' },
        ],
        correctOptionIds: ['a'],
        explanation: 'El video indica revisar el mosquetón antes de subir.',
      }),
    );

    await servicio.regenerar(sesion, 'curso-1', 'p-1', {
      version: 3,
      instruccion: 'hazla más práctica',
    });

    expect(creditos.consumir).toHaveBeenCalledWith('emp-1', 'GENERAR_PREGUNTAS', {
      usuarioId: 'sup-1',
      referencia: 'p-1',
    });
    expect(creditos.devolver).not.toHaveBeenCalled();
    expect(ai.completar).toHaveBeenCalledWith(
      expect.objectContaining({
        operacion: 'REGENERAR_PREGUNTA',
        messages: expect.arrayContaining([
          expect.objectContaining({
            role: 'user',
            content: expect.stringContaining('hazla más práctica'),
          }),
        ]),
      }),
    );
    expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-1', capacitacionId: 'curso-1' },
      data: expect.objectContaining({
        tipo: 'OPCION_UNICA',
        enunciado: '¿Qué elemento debes verificar antes de ascender?',
        regeneraciones: { increment: 1 },
        revisada: false,
      }),
    });
    expect(tx.capacitacion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ versionPreguntas: 3 }),
        data: { versionPreguntas: { increment: 1 } },
      }),
    );
  });

  it('regenerar devuelve los créditos si la IA falla y rechaza preguntas manuales o versión obsoleta', async () => {
    await expect(
      servicio.regenerar(sesion, 'curso-1', 'p-1', { version: 2 }),
    ).rejects.toThrow(ConflictException);

    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-manual',
      origen: 'MANUAL',
      capsulaId: null,
      fuente: null,
      capsula: null,
    });
    await expect(
      servicio.regenerar(sesion, 'curso-1', 'p-manual', { version: 3 }),
    ).rejects.toThrow(BadRequestException);

    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-ia',
      origen: 'IA',
      enunciado: 'Vieja',
      capsulaId: 'cap-vid',
      fuente: { tipo: 'VIDEO', inicioSeg: 0, finSeg: 30, texto: 'Texto fuente' },
      capsula: null,
    });
    ai.completar.mockRejectedValue(new Error('timeout'));

    await expect(
      servicio.regenerar(sesion, 'curso-1', 'p-ia', { version: 3 }),
    ).rejects.toThrow(BadGatewayException);
    expect(creditos.devolver).toHaveBeenCalledWith('mov-1');
  });

  it('revisar actualiza la marca de revisión de la pregunta', async () => {
    db.pregunta.updateMany.mockResolvedValue({ count: 1 });
    const res = await servicio.revisar(sesion, 'curso-1', 'p-1', true);
    expect(res).toEqual({ id: 'p-1', revisada: true });
    expect(db.pregunta.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-1', capacitacionId: 'curso-1' },
      data: { revisada: true },
    });
  });
});
