import { ConflictException, NotFoundException } from '@nestjs/common';
import { MaterialesService, publico } from './materiales.service';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from './almacen';
import type { UsuarioSesion } from '../auth/decoradores';
import type { MaterialCapacitacion } from '../generated/prisma/client';

describe('HU20: reintento de diapositivas desde materiales', () => {
  const sesion: UsuarioSesion = {
    id: 'admin',
    usuario: 'a',
    email: null,
    rol: 'ADMINISTRADOR_EMPRESA',
    empresaId: 'empresa',
  };
  const material = {
    id: 'm1',
    capacitacionId: 'curso',
    estado: 'LISTO',
    renderEstado: 'ERROR',
    renderMotivo: 'LibreOffice no instalado',
  };
  const db = {
    capacitacion: { findFirst: jest.fn() },
    materialCapacitacion: {
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };
  let servicio: MaterialesService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.capacitacion.findFirst.mockResolvedValue({
      id: 'curso',
      estado: 'PUBLISHED',
      empresa: { maxArchivoBytes: 100 },
    });
    db.materialCapacitacion.findFirst.mockResolvedValue(material);
    db.materialCapacitacion.findUniqueOrThrow.mockResolvedValue({
      ...material,
      renderEstado: 'PENDIENTE',
      renderMotivo: null,
    });
    db.materialCapacitacion.updateMany.mockResolvedValue({ count: 1 });
    servicio = new MaterialesService(
      db as unknown as PrismaService,
      {} as AlmacenMaterial,
      {} as never,
    );
  });

  it('vuelve a poner en cola un render en error y reinicia los intentos', async () => {
    const r = await servicio.reintentarRender(sesion, 'curso', 'm1');
    expect(db.materialCapacitacion.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', renderEstado: 'ERROR' },
      data: {
        renderEstado: 'PENDIENTE',
        renderMotivo: null,
        renderIntentos: 0,
        renderLeaseHasta: null,
        renderLeaseToken: null,
      },
    });
    expect(r.renderEstado).toBe('PENDIENTE');
  });

  it('se permite aunque la capacitación ya no sea editable (no cambia el contenido)', async () => {
    await expect(servicio.reintentarRender(sesion, 'curso', 'm1')).resolves.toBeDefined();
  });

  it('rechaza el reintento si las diapositivas ya están en la mejor calidad', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...material,
      renderEstado: 'LISTO',
      render: { anchos: [480, 960, 1280, 2560, 5120] },
    });
    await expect(servicio.reintentarRender(sesion, 'curso', 'm1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(db.materialCapacitacion.updateMany).not.toHaveBeenCalled();
  });

  it('DEF-184: vuelve a generar un render listo anterior a la versión de 5120 px', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...material,
      renderEstado: 'LISTO',
      renderMotivo: null,
      render: { anchos: [480, 1280, 2560] },
    });
    await expect(servicio.reintentarRender(sesion, 'curso', 'm1')).resolves.toBeDefined();
    expect(db.materialCapacitacion.updateMany).toHaveBeenCalledWith({
      // El estado en el where evita pisar al worker si ya lo tomó.
      where: { id: 'm1', renderEstado: 'LISTO' },
      data: {
        renderEstado: 'PENDIENTE',
        renderMotivo: null,
        renderIntentos: 0,
        renderLeaseHasta: null,
        renderLeaseToken: null,
      },
    });
  });

  it('DEF-184: la lista de materiales marca el render que se puede volver a generar', () => {
    const base = {
      clienteId: 'c',
      nombre: 'a.pdf',
      bytes: 1,
      motivo: null,
      metadatos: null,
      hashes: [],
      creadoEn: new Date(),
    };
    const vista = (render: unknown, renderEstado = 'LISTO') =>
      publico({
        ...material,
        ...base,
        renderEstado,
        render,
      } as unknown as MaterialCapacitacion);
    expect(vista({ anchos: [480, 1280, 2560] }).renderReprocesable).toBe(true);
    expect(vista({ anchos: [480, 960, 1280, 2560, 5120] }).renderReprocesable).toBe(false);
    // DEF-183: un render con 5120 pero sin la versión de celular también se rehace.
    expect(vista({ anchos: [480, 1280, 2560, 5120] }).renderReprocesable).toBe(true);
    // Sin render o aún en proceso no hay nada que volver a generar.
    expect(vista(null).renderReprocesable).toBe(false);
    expect(vista({ anchos: [480, 1280, 2560] }, 'PROCESANDO').renderReprocesable).toBe(false);
  });

  it('DEF-184: el listado de materiales trae el dato que habilita volver a generar', async () => {
    const base = {
      id: 'm1',
      clienteId: 'c',
      nombre: 'a.pdf',
      extension: 'pdf',
      bytes: 1n,
      estado: 'LISTO',
      motivo: null,
      metadatos: null,
      hashes: [],
      creadoEn: new Date(),
      renderMotivo: null,
      transcripcionDisponible: false,
      transcripcionEstado: 'NO_APLICA',
      transcripcionMotivo: null,
      transcripcionAudioKey: null,
      videoEstado: 'NO_APLICA',
      videoMotivo: null,
      videoJobId: null,
      videoManifestKey: null,
      videoThumbnailKey: null,
      videoIntentos: 0,
    };
    db.materialCapacitacion.findMany.mockResolvedValue([
      { ...base, id: 'antiguo', renderEstado: 'LISTO' },
      { ...base, id: 'nuevo', renderEstado: 'LISTO' },
      { ...base, id: 'sin-render', renderEstado: 'NO_APLICA' },
    ]);
    // El listado no trae el manifiesto entero (pesa cientos de KB): solo sus anchos.
    db.$queryRaw.mockResolvedValue([
      { id: 'antiguo', anchos: [480, 1280, 2560] },
      { id: 'nuevo', anchos: [480, 960, 1280, 2560, 5120] },
    ]);
    const r = await servicio.listar(sesion, 'curso');
    expect(db.materialCapacitacion.findMany.mock.calls[0][0].select.render).toBeUndefined();
    expect(r.materiales.map((m) => [m.id, m.renderReprocesable])).toEqual([
      ['antiguo', true],
      ['nuevo', false],
      ['sin-render', false],
    ]);
  });

  it('no permite reintentar materiales de capacitaciones ajenas', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    await expect(
      servicio.reintentarRender({ ...sesion, rol: 'SUPERVISOR' }, 'curso', 'm1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(db.materialCapacitacion.updateMany).not.toHaveBeenCalled();
  });

  it('la lista de materiales informa el estado de las diapositivas', () => {
    const vista = publico({
      ...material,
      clienteId: 'c',
      nombre: 'a.pdf',
      bytes: 1,
      motivo: null,
      metadatos: null,
      hashes: [],
      creadoEn: new Date(),
    } as unknown as MaterialCapacitacion);
    expect(vista).toMatchObject({
      renderEstado: 'ERROR',
      renderMotivo: 'LibreOffice no instalado',
    });
  });
});
