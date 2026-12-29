import { ForbiddenException } from '@nestjs/common';
import { anchosDelRender, DiapositivasService, paginasCapsula } from './diapositivas.service';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenMaterial } from '../materiales/almacen';
import type { UsuarioSesion } from '../auth/decoradores';

describe('HU20: diapositivas de una cápsula', () => {
  const sesion: UsuarioSesion = {
    id: 'admin',
    usuario: 'a',
    email: null,
    rol: 'ADMINISTRADOR_EMPRESA',
    empresaId: 'empresa',
  };
  const hojas = Array.from({ length: 10 }, (_, i) => ({
    ancho: 2560,
    alto: 1440,
    lqip: `data:image/webp;base64,${i}`,
  }));
  const render = {
    version: 1,
    prefijo: 'empresas/e/capacitaciones/c/render/m/v1/',
    paginas: 10,
    anchos: [480, 1280, 2560],
    hojas,
  };
  const capsula = (extra: object = {}) => ({
    id: 'k',
    titulo: 'EPP',
    tipo: 'DIAPOSITIVAS',
    contenido: { desde: 3, hasta: 8 },
    material: { renderEstado: 'LISTO', renderMotivo: null, render },
    ...extra,
  });
  const db = {
    capacitacion: { findFirst: jest.fn() },
    capsula: { findFirst: jest.fn() },
    usuario: { findFirst: jest.fn() },
    historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const almacen = {
    firmarLectura: jest.fn<Promise<string>, [string, Date, number]>((clave) =>
      Promise.resolve(`https://s3/${clave}?firma`),
    ),
  };
  let servicio: DiapositivasService;
  beforeEach(() => {
    jest.clearAllMocks();
    db.capacitacion.findFirst.mockResolvedValue({
      id: 'c',
      capsulas: [{ id: 'k', tipo: 'DIAPOSITIVAS' }],
      avances: [],
    });
    db.capsula.findFirst.mockResolvedValue(capsula());
    servicio = new DiapositivasService(
      db as unknown as PrismaService,
      almacen as unknown as AlmacenMaterial,
    );
  });

  describe('DEF-16: el trabajador', () => {
    const trabajador: UsuarioSesion = { ...sesion, id: 'trab', rol: 'TRABAJADOR' };

    it('DEF-5004: no entrega las diapositivas de una cápsula posterior bloqueada', async () => {
      db.usuario.findFirst.mockResolvedValue({ puestoId: 'puesto' });
      db.capacitacion.findFirst.mockResolvedValue({
        id: 'c',
        capsulas: [
          { id: 'anterior', tipo: 'DIAPOSITIVAS' },
          { id: 'k', tipo: 'DIAPOSITIVAS' },
        ],
        avances: [],
      });
      await expect(servicio.listar(trabajador, 'c', 'k')).rejects.toMatchObject({ status: 409 });
      expect(almacen.firmarLectura).not.toHaveBeenCalled();
    });

    it('ve lo publicado de su puesto actual y, con avance, lo de un puesto que tuvo antes', async () => {
      db.usuario.findFirst.mockResolvedValue({ puestoId: 'puesto' });
      db.historialPuesto.findMany.mockResolvedValue([
        { puestoAnteriorId: 'antes' },
        { puestoAnteriorId: 'puesto' },
      ]);
      const r = await servicio.listar(trabajador, 'c', 'k');
      expect(r.estado).toBe('LISTO');
      expect(db.capacitacion.findFirst.mock.calls[0][0].where).toEqual({
        id: 'c',
        empresaId: 'empresa',
        estado: 'PUBLISHED',
        OR: [
          { asignacionesDirectas: { some: { empresaId: 'empresa', usuarioId: 'trab' } } },
          { asignaciones: { some: { puestoId: 'puesto' } } },
          { avances: { some: { usuarioId: 'trab', aprobadoEn: { not: null } } } },
          { recertificaciones: { some: { usuarioId: 'trab' } } },
          {
            asignaciones: { some: { puestoId: { in: ['antes'] } } },
            avances: { some: { usuarioId: 'trab' } },
          },
        ],
      });
    });

    it('DEF-22: sin puesto ni historial no ve nada, aunque tenga avances', async () => {
      db.usuario.findFirst.mockResolvedValue({ puestoId: null });
      db.historialPuesto.findMany.mockResolvedValue([]);
      await servicio.listar(trabajador, 'c', 'k').catch(() => undefined);
      expect(db.capacitacion.findFirst.mock.calls[0][0].where.OR).toEqual([
        { asignacionesDirectas: { some: { empresaId: 'empresa', usuarioId: 'trab' } } },
        // DEF-67: solo lo que ya aprobó, para consulta.
        { avances: { some: { usuarioId: 'trab', aprobadoEn: { not: null } } } },
        { recertificaciones: { some: { usuarioId: 'trab' } } },
      ]);
    });

    it('CP-225: de otra empresa o no asignada responde 404 sin firmar nada', async () => {
      db.usuario.findFirst.mockResolvedValue({ puestoId: 'puesto' });
      db.capacitacion.findFirst.mockResolvedValue(null);
      await expect(servicio.listar(trabajador, 'otra', 'k')).rejects.toThrow('no tienes acceso');
      expect(db.capsula.findFirst).not.toHaveBeenCalled();
      expect(almacen.firmarLectura).not.toHaveBeenCalled();
    });

    it('un trabajador inactivo o de otra empresa no pasa', async () => {
      db.usuario.findFirst.mockResolvedValue(null);
      await expect(servicio.listar(trabajador, 'c', 'k')).rejects.toThrow(ForbiddenException);
    });
  });

  it('devuelve solo las páginas de la cápsula, numeradas desde 1', async () => {
    const r = await servicio.listar(sesion, 'c', 'k');
    expect(r.total).toBe(6);
    expect(r.diapositivas.map((d) => [d.numero, d.pagina])).toEqual([
      [1, 3],
      [2, 4],
      [3, 5],
      [4, 6],
      [5, 7],
      [6, 8],
    ]);
  });

  it('firma solo el tramo pedido para que la primera respuesta sea ligera', async () => {
    const r = await servicio.listar(sesion, 'c', 'k', 2, 2);
    expect(r.diapositivas.filter((d) => d.urls).map((d) => d.numero)).toEqual([2, 3]);
    expect(r.diapositivas[1].urls?.[1280]).toBe(
      'https://s3/empresas/e/capacitaciones/c/render/m/v1/4-1280.webp?firma',
    );
    expect(almacen.firmarLectura).toHaveBeenCalledTimes(6);
    // Todas llevan las dimensiones para reservar el espacio.
    expect(r.diapositivas.every((d) => d.ancho && d.alto)).toBe(true);
    // DEF-183: la vista previa solo viaja con el tramo pedido; 100 data URLs pesan demasiado.
    expect(r.diapositivas.filter((d) => d.lqip).map((d) => d.numero)).toEqual([2, 3]);
  });

  it('DEF-42: un render anterior no recibe URLs de 5120 px que no existen', async () => {
    const r = await servicio.listar(sesion, 'c', 'k', 1, 1);
    expect(r.anchos).toEqual([480, 1280, 2560]);
    expect(Object.keys(r.diapositivas[0].urls ?? {})).toEqual(['480', '1280', '2560']);
  });

  it('usa la misma fecha de firma para todas las URLs (caché del navegador)', async () => {
    await servicio.listar(sesion, 'c', 'k');
    const fechas = new Set(almacen.firmarLectura.mock.calls.map((c) => c[1].getTime()));
    expect(fechas.size).toBe(1);
  });

  it('informa que aún se procesa sin firmar nada', async () => {
    db.capsula.findFirst.mockResolvedValue(
      capsula({
        material: {
          renderEstado: 'PROCESANDO',
          renderMotivo: null,
          render: null,
        },
      }),
    );
    const r = await servicio.listar(sesion, 'c', 'k');
    expect(r).toMatchObject({ estado: 'PROCESANDO', diapositivas: [] });
    expect(almacen.firmarLectura).not.toHaveBeenCalled();
  });

  it('transmite el motivo del error de conversión', async () => {
    db.capsula.findFirst.mockResolvedValue(
      capsula({
        material: {
          renderEstado: 'ERROR',
          renderMotivo: 'LibreOffice no instalado',
          render: null,
        },
      }),
    );
    expect(await servicio.listar(sesion, 'c', 'k')).toMatchObject({
      estado: 'ERROR',
      motivo: 'LibreOffice no instalado',
    });
  });

  it('DEF-184: mientras se vuelve a generar, sigue mostrando el render anterior', async () => {
    db.capsula.findFirst.mockResolvedValue(
      capsula({
        material: { renderEstado: 'PROCESANDO', renderMotivo: null, render },
      }),
    );
    const r = await servicio.listar(sesion, 'c', 'k');
    // Las imágenes del render anterior siguen en su carpeta: el trabajador no se queda esperando.
    expect(r).toMatchObject({ estado: 'LISTO', total: 6 });
    expect(r.diapositivas[0].urls).toBeDefined();
  });

  it('DEF-184: si el reproceso falla, se sigue viendo el render anterior', async () => {
    db.capsula.findFirst.mockResolvedValue(
      capsula({
        material: {
          renderEstado: 'ERROR',
          renderMotivo: 'La conversión excedió el tiempo',
          render,
        },
      }),
    );
    expect(await servicio.listar(sesion, 'c', 'k')).toMatchObject({ estado: 'LISTO', total: 6 });
  });

  it('respeta el acceso por empresa y creador antes de buscar la cápsula', async () => {
    db.capacitacion.findFirst.mockResolvedValue(null);
    await expect(servicio.listar({ ...sesion, rol: 'SUPERVISOR' }, 'c', 'k')).rejects.toThrow(
      'no tienes acceso',
    );
    expect(db.capacitacion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'c',
          empresaId: 'empresa',
          creadoPorId: 'admin',
        },
      }),
    );
    expect(db.capsula.findFirst).not.toHaveBeenCalled();
  });

  it('rechaza cápsulas que no son de diapositivas', async () => {
    db.capsula.findFirst.mockResolvedValue(capsula({ tipo: 'VIDEO' }));
    await expect(servicio.listar(sesion, 'c', 'k')).rejects.toThrow('no es de diapositivas');
  });

  it('acota el rango al número real de páginas (PPT «hasta el final»)', () => {
    expect(paginasCapsula({ desde: 2, hasta: null }, 7)).toEqual({
      desde: 2,
      hasta: 7,
    });
    expect(paginasCapsula({ desde: 5, hasta: 40 }, 7)).toEqual({
      desde: 5,
      hasta: 7,
    });
  });
});

describe('DEF-42 (CP-822): un documento de 101 páginas sí puede ampliarse', () => {
  const sesion: UsuarioSesion = {
    id: 'admin',
    usuario: 'a',
    email: null,
    rol: 'ADMINISTRADOR_EMPRESA',
    empresaId: 'empresa',
  };
  /** 101 páginas; las 2 últimas se quedaron sin la densa (presupuesto agotado). */
  const hojas = Array.from({ length: 101 }, (_, i) => {
    const densa = i < 99;
    return {
      ancho: densa ? 5120 : 2560,
      alto: densa ? 2880 : 1440,
      lqip: `data:image/webp;base64,${i}`,
      densa,
    };
  });
  const render = {
    version: 1,
    prefijo: 'empresas/e/capacitaciones/c/render/m/v1/',
    paginas: 101,
    anchos: [480, 1280, 2560, 5120],
    hojas,
  };
  const db = {
    capacitacion: { findFirst: jest.fn().mockResolvedValue({ id: 'c' }) },
    capsula: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'k',
        titulo: 'EPP',
        tipo: 'DIAPOSITIVAS',
        contenido: { desde: 1, hasta: 101 },
        material: { renderEstado: 'LISTO', renderMotivo: null, render },
      }),
    },
  };
  const almacen = {
    firmarLectura: jest.fn((clave: string) => Promise.resolve(`https://s3/${clave}?firma`)),
  };
  const servicio = new DiapositivasService(
    db as unknown as PrismaService,
    almacen as unknown as AlmacenMaterial,
  );

  it('firma la versión de 5120 px en las páginas que la tienen', async () => {
    // El corte de 100 páginas dejaba todo el documento sin 5120: el visor se
    // quedaba en 100 % en pantallas densas. Ahora se decide página por página.
    const r = await servicio.listar(sesion, 'c', 'k', 1, 3);
    expect(r.total).toBe(101);
    expect(r.anchos).toEqual([480, 1280, 2560, 5120]);
    expect(Object.keys(r.diapositivas[0].urls ?? {})).toEqual(['480', '1280', '2560', '5120']);
    expect(r.diapositivas[0].urls?.[5120]).toBe(
      'https://s3/empresas/e/capacitaciones/c/render/m/v1/1-5120.webp?firma',
    );
    // La hoja informa el tamaño de la mayor: con eso el visor calcula el zoom máximo.
    expect([r.diapositivas[0].ancho, r.diapositivas[0].alto]).toEqual([5120, 2880]);
  });

  it('no firma URLs de 5120 px en las páginas que se quedaron sin ella', async () => {
    const r = await servicio.listar(sesion, 'c', 'k', 100, 2);
    const ultimas = r.diapositivas.filter((d) => d.urls);
    expect(ultimas.map((d) => d.numero)).toEqual([100, 101]);
    for (const d of ultimas) expect(Object.keys(d.urls ?? {})).toEqual(['480', '1280', '2560']);
  });
});

describe('DEF-42: anchosDelRender', () => {
  it('un render nuevo firma también la versión de 5120 px', () => {
    expect(anchosDelRender({ anchos: [480, 1280, 2560, 5120] })).toEqual([480, 1280, 2560, 5120]);
  });
  it('un manifiesto sin anchos se trata como render anterior', () => {
    expect(anchosDelRender({ anchos: [] })).toEqual([480, 1280, 2560]);
  });
});
