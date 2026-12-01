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
      updateMany: jest.fn(),
    },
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
    await expect(
      servicio.reintentarRender(sesion, 'curso', 'm1'),
    ).resolves.toBeDefined();
  });

  it('rechaza el reintento si las diapositivas no están en error', async () => {
    db.materialCapacitacion.findFirst.mockResolvedValue({
      ...material,
      renderEstado: 'LISTO',
    });
    await expect(
      servicio.reintentarRender(sesion, 'curso', 'm1'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(db.materialCapacitacion.updateMany).not.toHaveBeenCalled();
  });

  it('no permite reintentar materiales de capacitaciones ajenas', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    await expect(
      servicio.reintentarRender(
        { ...sesion, rol: 'SUPERVISOR' },
        'curso',
        'm1',
      ),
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
