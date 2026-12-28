import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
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
      tipo: 'IA_SIN_FUENTE',
      etiqueta: 'Sin fuente registrada',
      capsulaId: 'cap-slide',
    });
  });

  it('DEF-171: una pregunta de IA sin fuente no se reporta como MANUAL', async () => {
    db.capsula.findMany.mockResolvedValue([]);
    db.pregunta.findMany.mockResolvedValue([
      {
        id: 'p-ia-sin-fuente',
        tipo: 'OPCION_UNICA',
        origen: 'IA',
        enunciado: '¿Cada cuánto se revisa el extintor?',
        opciones: [{ id: 'a', texto: 'Cada mes', correcta: true }],
        explicacion: 'Revisión mensual.',
        capsulaId: null,
        segundo: null,
        orden: 1,
        actualizadoEn: new Date('2026-12-15T10:00:00Z'),
        fuente: null,
        regeneraciones: 0,
        editadaPorHumano: false,
        revisada: false,
      },
    ]);

    const res = await servicio.listar(sesion, 'curso-1');

    expect(res.preguntas[0].fuente).toMatchObject({
      tipo: 'IA_SIN_FUENTE',
      etiqueta: 'Sin fuente registrada',
    });
  });

  it.each(['VIDEO', 'DIAPOSITIVAS'] as const)(
    'DEF-229: no deduce el origen de una pregunta IA ubicada en una cápsula %s',
    async (tipo) => {
      const materialId = tipo === 'VIDEO' ? 'mat-vid' : 'mat-pdf';
      const capsulaId = tipo === 'VIDEO' ? 'cap-vid' : 'cap-slide';
      db.capsula.findMany.mockResolvedValueOnce([
        {
          id: capsulaId,
          tipo,
          titulo: 'Manual de anclajes',
          orden: 1,
          materialId,
          contenido: tipo === 'VIDEO' ? { inicioSeg: 0, finSeg: 60 } : { desde: 1, hasta: 3 },
          material: { id: materialId, nombre: tipo === 'VIDEO' ? 'Altura.mp4' : 'Manual.pdf' },
        },
      ]);
      db.pregunta.findMany.mockResolvedValueOnce([
        {
          id: 'p-ia-ubicada',
          tipo: 'OPCION_UNICA',
          origen: 'IA',
          enunciado: '¿Qué debes revisar?',
          opciones: [{ id: 'a', texto: 'El equipo', correcta: true }],
          explicacion: 'Revisa el equipo.',
          capsulaId,
          segundo: tipo === 'VIDEO' ? 10 : null,
          orden: 1,
          actualizadoEn: new Date('2026-12-15T10:00:00Z'),
          fuente: null,
          regeneraciones: 0,
          editadaPorHumano: false,
          revisada: false,
        },
      ]);

      const res = await servicio.listar(sesion, 'curso-1');

      expect(res.preguntas[0].fuente).toMatchObject({
        tipo: 'IA_SIN_FUENTE',
        etiqueta: 'Sin fuente registrada',
        capsulaId,
      });
    },
  );

  it('DEF-229: mover dos veces una pregunta sin fuente no inventa fuente ni permite regenerar', async () => {
    const preguntaSinFuente = {
      id: 'p-sin-fuente',
      origen: 'IA',
      capsulaId: null,
      fuente: null,
      capsula: null,
    };
    tx.pregunta.findFirst.mockResolvedValue(preguntaSinFuente);
    tx.capsula.findFirst.mockResolvedValue({
      id: 'cap-video',
      tipo: 'VIDEO',
      contenido: { inicioSeg: 0, finSeg: 60 },
    });
    tx.pregunta.findMany.mockResolvedValue([]);
    const guardar = (capsulaId: string | null) =>
      servicio.actualizar(sesion, 'curso-1', 'p-sin-fuente', {
        tipo: 'VERDADERO_FALSO',
        enunciado: 'Pregunta sin origen',
        esVerdadera: true,
        explicacion: 'Explicación',
        capsulaId,
        segundo: capsulaId ? 10 : null,
        version: 3,
      });
    await guardar('cap-video');
    await guardar(null);
    for (const [args] of tx.pregunta.updateMany.mock.calls) {
      expect(args.data).not.toHaveProperty('fuente');
    }
    db.pregunta.findFirst.mockResolvedValueOnce(preguntaSinFuente);
    await expect(
      servicio.regenerar(sesion, 'curso-1', 'p-sin-fuente', { version: 3 }),
    ).rejects.toThrow('Esta pregunta no tiene una fuente asociada para regenerar.');
    expect(creditos.consumir).not.toHaveBeenCalled();
    expect(ai.completar).not.toHaveBeenCalled();
  });

  it('fuente devuelve segmentos resaltados para VIDEO y URL firmada para DIAPOSITIVA', async () => {
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-vid',
      origen: 'IA',
      capsulaId: 'cap-vid',
      segundo: 45,
      fuente: {
        tipo: 'VIDEO',
        materialId: 'mat-vid',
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

  it('DEF-228: resuelve el video citado aunque la pregunta esté en otra cápsula del mismo minuto', async () => {
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-escaleras',
      origen: 'IA',
      capsulaId: 'cap-altura',
      segundo: 10,
      fuente: {
        tipo: 'VIDEO',
        materialId: 'mat-escaleras',
        inicioSeg: 10,
        finSeg: 20,
        texto: 'Frase de escaleras.',
      },
      capsula: {
        id: 'cap-altura',
        tipo: 'VIDEO',
        titulo: 'Altura',
        materialId: 'mat-altura',
        contenido: { inicioSeg: 0, finSeg: 60 },
        material: {
          id: 'mat-altura',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcion: [{ inicioSeg: 10, finSeg: 20, texto: 'Frase de altura.' }],
        },
      },
    });
    db.capsula.findMany.mockResolvedValueOnce([
      {
        id: 'cap-escaleras',
        tipo: 'VIDEO',
        titulo: 'Escaleras',
        materialId: 'mat-escaleras',
        contenido: { inicioSeg: 0, finSeg: 60 },
        material: {
          id: 'mat-escaleras',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcion: [{ inicioSeg: 10, finSeg: 20, texto: 'Frase de escaleras.' }],
        },
      },
    ]);

    const res = await servicio.fuente(sesion, 'curso-1', 'p-escaleras');

    expect(db.capsula.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { capacitacionId: 'curso-1', tipo: 'VIDEO', materialId: 'mat-escaleras' },
      }),
    );
    expect(res.capsula).toEqual({ id: 'cap-escaleras', titulo: 'Escaleras' });
    expect(res.video).toMatchObject({
      materialId: 'mat-escaleras',
      segmentos: [{ texto: 'Frase de escaleras.', resaltado: true }],
    });
  });

  it('DEF-228: conserva la fuente de video por material aunque la pregunta no tenga cápsula', async () => {
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-sin-capsula',
      origen: 'IA',
      capsulaId: null,
      segundo: null,
      fuente: {
        tipo: 'VIDEO',
        materialId: 'mat-escaleras',
        inicioSeg: 10,
        finSeg: 20,
        texto: 'Frase de escaleras.',
      },
      capsula: null,
    });
    db.capsula.findMany.mockResolvedValueOnce([]);
    db.materialCapacitacion.findFirst.mockResolvedValueOnce({
      id: 'mat-escaleras',
      renderEstado: 'NO_APLICA',
      render: null,
      transcripcion: [{ inicioSeg: 10, finSeg: 20, texto: 'Frase de escaleras.' }],
    });

    const res = await servicio.fuente(sesion, 'curso-1', 'p-sin-capsula');

    expect(db.materialCapacitacion.findFirst).toHaveBeenCalledWith({
      where: { id: 'mat-escaleras', capacitacionId: 'curso-1' },
      select: { id: true, renderEstado: true, render: true, transcripcion: true },
    });
    expect(res).toMatchObject({
      tipo: 'VIDEO',
      capsula: null,
      video: {
        materialId: 'mat-escaleras',
        segmentos: [{ texto: 'Frase de escaleras.', resaltado: true }],
      },
    });
  });

  it('DEF-228: no asigna un video a una pregunta antigua sin materialId verificable', async () => {
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-antigua',
      origen: 'IA',
      capsulaId: 'cap-altura',
      segundo: 10,
      fuente: { tipo: 'VIDEO', inicioSeg: 10, finSeg: 20 },
      capsula: {
        id: 'cap-altura',
        tipo: 'VIDEO',
        titulo: 'Altura',
        materialId: 'mat-altura',
        contenido: { inicioSeg: 0, finSeg: 60 },
        material: {
          id: 'mat-altura',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcion: [{ inicioSeg: 10, finSeg: 20, texto: 'Frase de altura.' }],
        },
      },
    });

    await expect(servicio.fuente(sesion, 'curso-1', 'p-antigua')).resolves.toMatchObject({
      tipo: 'IA_SIN_FUENTE',
      etiqueta: 'Sin fuente registrada',
    });
    expect(db.capsula.findMany).not.toHaveBeenCalled();
    expect(db.materialCapacitacion.findFirst).not.toHaveBeenCalled();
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
        materialId: 'mat-vid',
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
    await expect(servicio.regenerar(sesion, 'curso-1', 'p-1', { version: 2 })).rejects.toThrow(
      ConflictException,
    );

    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-manual',
      origen: 'MANUAL',
      capsulaId: null,
      fuente: null,
      capsula: null,
    });
    await expect(servicio.regenerar(sesion, 'curso-1', 'p-manual', { version: 3 })).rejects.toThrow(
      BadRequestException,
    );

    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-ia',
      origen: 'IA',
      enunciado: 'Vieja',
      capsulaId: 'cap-vid',
      fuente: {
        tipo: 'VIDEO',
        materialId: 'mat-vid',
        inicioSeg: 0,
        finSeg: 30,
        texto: 'Texto fuente',
      },
      capsula: null,
    });
    ai.completar.mockRejectedValue(new Error('timeout'));

    await expect(servicio.regenerar(sesion, 'curso-1', 'p-ia', { version: 3 })).rejects.toThrow(
      BadGatewayException,
    );
    expect(creditos.devolver).toHaveBeenCalledWith('mov-1');
  });

  it.each(['VIDEO', 'DIAPOSITIVAS'] as const)(
    'DEF-229: no regenera una pregunta IA sin fuente dentro de una cápsula %s ni consume recursos',
    async (tipo) => {
      db.pregunta.findFirst.mockResolvedValueOnce({
        id: 'p-sin-fuente',
        origen: 'IA',
        enunciado: 'Pregunta sin fuente.',
        capsulaId: 'cap-ubicada',
        segundo: tipo === 'VIDEO' ? 10 : null,
        fuente: null,
        capsula: {
          id: 'cap-ubicada',
          tipo,
          titulo: 'Manual de anclajes',
          materialId: tipo === 'VIDEO' ? 'mat-vid' : 'mat-pdf',
          contenido: tipo === 'VIDEO' ? { inicioSeg: 0, finSeg: 60 } : { desde: 1, hasta: 3 },
        },
      });

      await expect(
        servicio.regenerar(sesion, 'curso-1', 'p-sin-fuente', { version: 3 }),
      ).rejects.toThrow('Esta pregunta no tiene una fuente asociada para regenerar.');
      expect(creditos.consumir).not.toHaveBeenCalled();
      expect(ai.completar).not.toHaveBeenCalled();
      expect(tx.pregunta.updateMany).not.toHaveBeenCalled();
    },
  );

  it('revisar actualiza la marca de revisión de la pregunta', async () => {
    db.pregunta.updateMany.mockResolvedValue({ count: 1 });
    const res = await servicio.revisar(sesion, 'curso-1', 'p-1', true);
    expect(res).toEqual({ id: 'p-1', revisada: true });
    expect(db.pregunta.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-1', capacitacionId: 'curso-1' },
      data: { revisada: true },
    });
  });

  it('DEF-169: muestra el minuto de origen (inicioSeg) y no el segundo donde aparece la pregunta', async () => {
    db.capsula.findMany.mockResolvedValue([
      {
        id: 'cap-vid',
        tipo: 'VIDEO',
        titulo: 'Inspección',
        orden: 1,
        materialId: 'mat-vid',
        contenido: { inicioSeg: 0, finSeg: 120 },
        material: { id: 'mat-vid', nombre: 'video.mp4' },
      },
    ]);
    db.pregunta.findMany.mockResolvedValue([
      {
        id: 'p-vid-origen',
        tipo: 'OPCION_UNICA',
        origen: 'IA',
        enunciado: '¿Qué se explica al inicio?',
        opciones: [{ id: 'a', texto: 'Uso del arnés', correcta: true }],
        explicacion: 'Se explica en 0:10.',
        capsulaId: 'cap-vid',
        segundo: 48,
        orden: 1,
        actualizadoEn: new Date('2026-12-15T10:00:00Z'),
        fuente: {
          tipo: 'VIDEO',
          materialId: 'mat-vid',
          inicioSeg: 10,
          finSeg: 20,
          texto: 'Revisa el arnés.',
        },
        regeneraciones: 0,
        editadaPorHumano: false,
        revisada: false,
      },
    ]);

    const res = await servicio.listar(sesion, 'curso-1');
    expect(res.preguntas[0].fuente?.etiqueta).toBe('Minuto 0:10');
    expect(res.preguntas[0].fuente?.inicioSeg).toBe(10);
  });

  it('DEF-170: al mover una pregunta de diapositiva o video a otra cápsula conserva su fuente original', async () => {
    // 1) Diapositiva movida al manual de anclajes (mat-anclajes) pero salida de mat-arnes
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-slide-movida',
      origen: 'IA',
      capsulaId: 'cap-anclajes',
      segundo: null,
      fuente: { tipo: 'DIAPOSITIVA', materialId: 'mat-arnes', numero: 2 },
      capsula: {
        id: 'cap-anclajes',
        tipo: 'DIAPOSITIVAS',
        titulo: 'Manual de anclajes',
        materialId: 'mat-anclajes',
        contenido: { desde: 1, hasta: 5 },
        material: {
          id: 'mat-anclajes',
          renderEstado: 'LISTO',
          render: { prefijo: 'emp-1/mat-anclajes/', paginas: 5, anchos: [1280], hojas: [] },
          transcripcion: null,
        },
      },
    });
    db.materialCapacitacion.findFirst.mockResolvedValueOnce({
      id: 'mat-arnes',
      renderEstado: 'LISTO',
      render: {
        prefijo: 'emp-1/mat-arnes/',
        paginas: 4,
        anchos: [1280],
        hojas: [
          { pagina: 1, ancho: 1280, alto: 720, lqip: 'lqip-1' },
          { pagina: 2, ancho: 1280, alto: 720, lqip: 'lqip-arnes-2' },
        ],
      },
      transcripcion: null,
    });
    db.capsula.findMany.mockResolvedValueOnce([{ id: 'cap-arnes', titulo: 'Manual del arnés' }]);

    const resSlide = await servicio.fuente(sesion, 'curso-1', 'p-slide-movida');
    expect(resSlide.capsula?.titulo).toBe('Manual del arnés');
    expect(resSlide.diapositiva?.materialId).toBe('mat-arnes');
    expect(resSlide.diapositiva?.lqip).toBe('lqip-arnes-2');
    expect(almacen.firmarLectura).toHaveBeenCalledWith(
      expect.stringContaining('emp-1/mat-arnes/'),
      expect.any(Date),
      expect.any(Number),
    );

    // 2) Video movido a otra cápsula de video [120, 240] cuando su fuente era [10, 20]
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-vid-movida',
      origen: 'IA',
      capsulaId: 'cap-vid-2',
      segundo: 150,
      fuente: {
        tipo: 'VIDEO',
        materialId: 'mat-vid',
        inicioSeg: 10,
        finSeg: 20,
        texto: 'Frase origen.',
      },
      capsula: {
        id: 'cap-vid-2',
        tipo: 'VIDEO',
        titulo: 'Bloque 2',
        materialId: 'mat-vid',
        contenido: { inicioSeg: 120, finSeg: 240 },
        material: {
          id: 'mat-vid',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcion: [{ inicioSeg: 130, finSeg: 160, texto: 'Otro bloque.' }],
        },
      },
    });
    db.capsula.findMany.mockResolvedValueOnce([
      {
        id: 'cap-vid-1',
        tipo: 'VIDEO',
        titulo: 'Bloque 1',
        materialId: 'mat-vid',
        contenido: { inicioSeg: 0, finSeg: 60 },
        material: {
          id: 'mat-vid',
          renderEstado: 'NO_APLICA',
          render: null,
          transcripcion: [
            { inicioSeg: 10, finSeg: 20, texto: 'Frase origen.' },
            { inicioSeg: 30, finSeg: 50, texto: 'Otra frase.' },
          ],
        },
      },
    ]);

    const resVid = await servicio.fuente(sesion, 'curso-1', 'p-vid-movida');
    expect(resVid.capsula?.id).toBe('cap-vid-1');
    expect(resVid.video?.segmentos.some((s) => s.resaltado && s.texto === 'Frase origen.')).toBe(
      true,
    );
  });

  it('DEF-172: devuelve los créditos si falla el guardado por conflicto concurrente al regenerar', async () => {
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-1',
      tipo: 'OPCION_UNICA',
      origen: 'IA',
      enunciado: 'Original',
      capsulaId: 'cap-vid',
      segundo: 45,
      fuente: {
        tipo: 'VIDEO',
        materialId: 'mat-vid',
        inicioSeg: 10,
        finSeg: 20,
        texto: 'Texto fuente.',
      },
      capsula: null,
    });
    db.pregunta.findMany.mockResolvedValueOnce([]);
    ai.completar.mockResolvedValueOnce(
      JSON.stringify({
        id: 'p-new',
        type: 'OPCION_UNICA',
        questionText: 'Nueva pregunta',
        options: [
          { id: 'a', text: 'Opción A' },
          { id: 'b', text: 'Opción B' },
        ],
        correctOptionIds: ['a'],
        explanation: 'Explicación válida.',
      }),
    );
    tx.capacitacion.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(servicio.regenerar(sesion, 'curso-1', 'p-1', { version: 3 })).rejects.toThrow(
      ConflictException,
    );
    expect(creditos.devolver).toHaveBeenCalledWith('mov-1');
  });

  it('DEF-173: regenerar conserva el tipo VERDADERO_FALSO de la pregunta original', async () => {
    db.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-vf',
      tipo: 'VERDADERO_FALSO',
      origen: 'IA',
      enunciado: 'El arnés debe revisarse cada año.',
      capsulaId: 'cap-vid',
      segundo: 30,
      fuente: {
        tipo: 'VIDEO',
        materialId: 'mat-vid',
        inicioSeg: 10,
        finSeg: 20,
        texto: 'Revisar antes de cada uso.',
      },
      capsula: null,
    });
    db.pregunta.findMany.mockResolvedValueOnce([]);
    ai.completar.mockResolvedValueOnce(
      JSON.stringify({
        id: 'p-vf-new',
        type: 'VERDADERO_FALSO',
        questionText: 'El arnés debe inspeccionarse antes de cada uso.',
        options: [
          { id: 'v', text: 'Verdadero' },
          { id: 'f', text: 'Falso' },
        ],
        correctOptionIds: ['v'],
        explanation: 'El video indica inspeccionarlo antes de cada uso.',
      }),
    );

    await servicio.regenerar(sesion, 'curso-1', 'p-vf', { version: 3 });

    expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-vf', capacitacionId: 'curso-1' },
      data: expect.objectContaining({
        tipo: 'VERDADERO_FALSO',
        opciones: [
          { id: 'v', texto: 'Verdadero', correcta: true },
          { id: 'f', texto: 'Falso', correcta: false },
        ],
      }),
    });
  });

  it('DEF-175: revisar rechaza cambios cuando la capacitación está en modo lectura', async () => {
    db.capacitacion.findFirst.mockResolvedValueOnce({ ...curso, estado: 'PUBLISHED' });
    await expect(servicio.revisar(sesion, 'curso-1', 'p-1', true)).rejects.toThrow(
      ConflictException,
    );
    expect(db.pregunta.updateMany).not.toHaveBeenCalled();
  });

  it('DEF-176: actualizar marca la pregunta editada como no revisada', async () => {
    tx.pregunta.findFirst.mockResolvedValueOnce({
      id: 'p-1',
      origen: 'IA',
      capsulaId: null,
      fuente: null,
      capsula: null,
    });
    await servicio.actualizar(sesion, 'curso-1', 'p-1', {
      tipo: 'VERDADERO_FALSO',
      enunciado: 'Enunciado editado',
      esVerdadera: false,
      explicacion: 'Nueva explicación',
      capsulaId: null,
      segundo: null,
      version: 3,
    });

    expect(tx.pregunta.updateMany).toHaveBeenCalledWith({
      where: { id: 'p-1', capacitacionId: 'curso-1' },
      data: expect.objectContaining({
        enunciado: 'Enunciado editado',
        editadaPorHumano: true,
        revisada: false,
      }),
    });
  });

  it('DEF-177: estadoIa no expone nombres técnicos como AI_GATEWAY_MODEL_ID', async () => {
    aiConfig.read.mockImplementationOnce(() => {
      throw new ServiceUnavailableException(
        'La generación con IA no está configurada: falta AI_GATEWAY_MODEL_ID.',
      );
    });
    const res = await servicio.listar(sesion, 'curso-1');
    expect(res.iaDisponible).toBe(false);
    expect(res.iaMotivo).not.toContain('AI_GATEWAY_MODEL_ID');
    expect(res.iaMotivo).toMatch(/editar la pregunta manualmente|administrador/i);
  });
});
