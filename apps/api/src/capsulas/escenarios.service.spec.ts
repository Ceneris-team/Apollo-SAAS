import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import { ClaudeService } from '../ia/claude.service';
import type { CreditosIaService } from '../limites/creditos-ia.service';
import type { PrismaService } from '../prisma/prisma.service';
import { pasosDelEscenario, pedidoEscenario } from './escenario-ia';
import { EscenariosService } from './escenarios.service';

const opcion = (id: string, siguienteNodoId: string | null) => ({
  id,
  texto: `Opción ${id}`,
  consecuencia: `Consecuencia ${id}`,
  siguienteNodoId,
});
const escenario = {
  tipo: 'escenario' as const,
  nodoInicialId: 'p1',
  nodos: [
    { id: 'p1', situacion: 'Ves un derrame.', opciones: [opcion('a', 'p2'), opcion('b', null)] },
    { id: 'p2', situacion: 'Llega tu jefe.', opciones: [opcion('a', null), opcion('b', null)] },
  ],
};
const respuestaClaude = (contenido: unknown, stop_reason = 'end_turn') => ({
  model: 'claude-sonnet-5-5',
  stop_reason,
  usage: { input_tokens: 900, output_tokens: 1200 },
  content: [
    { type: 'thinking', thinking: '' },
    { type: 'text', text: JSON.stringify(contenido) },
  ],
});

describe('HU-27: escenarios de decisión', () => {
  const sesion: UsuarioSesion = {
    id: 'supervisor',
    usuario: 'test',
    email: null,
    rol: 'SUPERVISOR',
    empresaId: 'empresa',
  };
  const curso = {
    id: 'curso',
    titulo: 'Manejo de químicos',
    descripcion: 'Almacenamiento y derrames',
    categoria: 'SST',
    estado: 'DRAFT',
  };
  const capsula = {
    id: 'capsula',
    tipo: 'JUEGO',
    titulo: '¿Qué harías ante un derrame?',
    descripcion: null,
    contenido: {},
    actualizadoEn: new Date('2026-12-10T10:00:00.000Z'),
  };
  const db = {
    capacitacion: { findFirst: jest.fn() },
    capsula: { findFirst: jest.fn(), updateMany: jest.fn() },
  };
  const creditos = {
    consumir: jest.fn().mockResolvedValue({ id: 'consumo' }),
    devolver: jest.fn().mockResolvedValue(null),
  };
  const claude = new ClaudeService();
  const servicio = new EscenariosService(
    db as unknown as PrismaService,
    claude,
    creditos as unknown as CreditosIaService,
  );
  const pedido = { tema: 'Derrame de ácido', pasos: 2, opcionesPorPaso: 2 };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.replaceProperty(process, 'env', { ...process.env, ANTHROPIC_API_KEY: 'clave-prueba' });
    db.capacitacion.findFirst.mockResolvedValue(curso);
    db.capsula.findFirst.mockResolvedValue(capsula);
    db.capsula.updateMany.mockResolvedValue({ count: 1 });
  });
  afterEach(() => jest.restoreAllMocks());

  it('genera con Sonnet y salida estructurada, guarda el escenario y descuenta créditos', async () => {
    const crear = jest
      .spyOn(claude, 'crearMensaje')
      .mockResolvedValue(respuestaClaude(escenario) as never);

    await servicio.generar(sesion, 'curso', 'capsula', pedido);

    const params = crear.mock.calls[0][0];
    expect(params.model).toBe('claude-sonnet-5-5');
    expect(params.output_config?.format?.type).toBe('json_schema');
    expect(params.fallbacks).toBe('default');
    expect(params.messages[0].content).toContain('Derrame de ácido');
    expect(creditos.consumir).toHaveBeenCalledWith('empresa', 'GENERAR_ESCENARIO', {
      usuarioId: 'supervisor',
      referencia: 'capsula',
    });
    expect(db.capsula.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { contenido: escenario } }),
    );
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('reintenta con los errores cuando un paso no trae las opciones pedidas', async () => {
    const corto = structuredClone(escenario);
    corto.nodos[1].opciones.push(opcion('c', null));
    const crear = jest
      .spyOn(claude, 'crearMensaje')
      .mockResolvedValueOnce(respuestaClaude(corto) as never)
      .mockResolvedValueOnce(respuestaClaude(escenario) as never);

    await servicio.generar(sesion, 'curso', 'capsula', pedido);

    expect(crear).toHaveBeenCalledTimes(2);
    const correccion = crear.mock.calls[1][0].messages[1].content as string;
    expect(correccion).toContain('nodos.1.opciones');
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('devuelve los créditos y no guarda si la IA rechaza el pedido', async () => {
    jest.spyOn(claude, 'crearMensaje').mockResolvedValue(respuestaClaude({}, 'refusal') as never);

    await expect(servicio.generar(sesion, 'curso', 'capsula', pedido)).rejects.toMatchObject({
      status: 502,
    });
    expect(creditos.devolver).toHaveBeenCalledWith('consumo');
    expect(db.capsula.updateMany).not.toHaveBeenCalled();
  });

  it('sin clave de Anthropic responde 503 sin tocar los créditos', async () => {
    jest.replaceProperty(process, 'env', { ...process.env, ANTHROPIC_API_KEY: '' });
    await expect(servicio.generar(sesion, 'curso', 'capsula', pedido)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(creditos.consumir).not.toHaveBeenCalled();
  });

  it('guarda la edición válida y señala los campos inválidos', async () => {
    await servicio.guardar(sesion, 'curso', 'capsula', {
      escenario,
      actualizadoEn: capsula.actualizadoEn.toISOString(),
    });
    expect(db.capsula.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: 'capsula', actualizadoEn: capsula.actualizadoEn }),
      data: { contenido: escenario },
    });

    const sinConsecuencia = structuredClone(escenario);
    sinConsecuencia.nodos[0].opciones[1].consecuencia = '  ';
    await expect(
      servicio.guardar(sesion, 'curso', 'capsula', { escenario: sinConsecuencia }),
    ).rejects.toMatchObject({
      response: {
        codigo: 'ESCENARIO_INVALIDO',
        errores: [expect.objectContaining({ ruta: 'nodos.0.opciones.1.consecuencia' })],
      },
    });
  });

  it('responde 409 si el escenario cambió desde que se abrió', async () => {
    db.capsula.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      servicio.guardar(sesion, 'curso', 'capsula', {
        escenario,
        actualizadoEn: '2026-12-09T00:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('no permite editar una capacitación publicada', async () => {
    db.capacitacion.findFirst.mockResolvedValue({ ...curso, estado: 'PUBLISHED' });
    await expect(servicio.guardar(sesion, 'curso', 'capsula', { escenario })).rejects.toMatchObject(
      { status: 409 },
    );
    expect(db.capsula.updateMany).not.toHaveBeenCalled();
  });

  it('el pedido lleva el contexto de la capacitación y calcula la profundidad', () => {
    const texto = pedidoEscenario({
      capacitacion: curso,
      capsula: { titulo: 'Derrames', descripcion: 'Actuar ante un derrame' },
      tema: 'Ácido sulfúrico',
      pasos: 1,
      opcionesPorPaso: 3,
      indicaciones: 'En un almacén',
    });
    expect(texto).toContain('<capacitacion>');
    expect(texto).toContain('Objetivo: Actuar ante un derrame');
    expect(texto).toContain('exactamente 3 opciones');
    expect(texto).toContain('siguienteNodoId null');
    expect(pasosDelEscenario(escenario)).toBe(2);
  });
});
