import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { sanitizarTextoBitacora } from './bitacora.catalogo';
import { validarFiltrosBitacora } from './bitacora.filtros';
import { BitacoraService } from './bitacora.service';

const EMPRESA_A = '11111111-1111-4111-8111-111111111111';
const EMPRESA_B = '22222222-2222-4222-8222-222222222222';

const superadmin: UsuarioSesion = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  usuario: 'super.apollo',
  email: 'root@apollo.pe',
  rol: 'SUPERADMIN',
  empresaId: null,
  sedeId: null,
  areaId: null,
  subdominioEmpresa: null,
  debeCambiarPassword: false,
};

const adminEmpresaA: UsuarioSesion = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  usuario: 'admin.minera',
  email: 'admin@minera.pe',
  rol: 'ADMINISTRADOR_EMPRESA',
  empresaId: EMPRESA_A,
  sedeId: null,
  areaId: null,
  subdominioEmpresa: 'minera',
  debeCambiarPassword: false,
};

const supervisorA: UsuarioSesion = {
  ...adminEmpresaA,
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  usuario: 'sup.minera',
  rol: 'SUPERVISOR',
  sedeId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  areaId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
};

function crearPrismaMock() {
  return {
    auditoriaEmpresa: { findMany: jest.fn().mockResolvedValue([]) },
    cambioLimitesEmpresa: { findMany: jest.fn().mockResolvedValue([]) },
    accesoFotoIdentidad: { findMany: jest.fn().mockResolvedValue([]) },
    verificacionIdentidad: { findMany: jest.fn().mockResolvedValue([]) },
    historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
    eventoBitacora: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({}),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
    usuario: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    empresa: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
    },
  };
}

describe('HU-73 · BitacoraService y validaciones', () => {
  it('CA-1: devuelve eventos ordenados del más reciente al más antiguo con fecha, actor, acción y recurso afectado', async () => {
    const prisma = crearPrismaMock();
    prisma.eventoBitacora.findMany.mockResolvedValue([
      {
        id: 'evt-1',
        ambito: 'EMPRESA',
        empresaId: EMPRESA_A,
        actorId: adminEmpresaA.id,
        actorNombre: 'Carla Mendoza',
        actorUsuario: 'admin.minera',
        actorRol: 'ADMINISTRADOR_EMPRESA',
        accion: 'USUARIO_CREADO',
        recursoTipo: 'USUARIO',
        recursoId: 'usr-1',
        recursoEtiqueta: 'Luis Quispe (lquispe)',
        detalle: 'Alta de usuario con rol Trabajador',
        ocurridoEn: new Date('2026-12-28T14:00:00.000Z'),
      },
    ]);
    prisma.accesoFotoIdentidad.findMany.mockResolvedValue([
      {
        id: 'acc-1',
        empresaId: EMPRESA_A,
        usuarioId: 'trab-1',
        actorId: adminEmpresaA.id,
        foto: 'anverso',
        consultadoEn: new Date('2026-12-28T16:30:00.000Z'),
      },
    ]);
    prisma.usuario.findMany.mockResolvedValue([
      {
        id: adminEmpresaA.id,
        nombres: 'Carla',
        apellidos: 'Mendoza',
        usuario: 'admin.minera',
        rol: 'ADMINISTRADOR_EMPRESA',
      },
      {
        id: 'trab-1',
        nombres: 'Rosa',
        apellidos: 'Huamán',
        usuario: 'rhuaman',
        rol: 'TRABAJADOR',
      },
    ]);

    const servicio = new BitacoraService(prisma as unknown as PrismaService);
    const res = await servicio.consultar(adminEmpresaA, {});

    expect(res.total).toBe(2);
    expect(res.retencionAnios).toBe(5);
    expect(res.items[0]).toMatchObject({
      ocurridoEn: '2026-12-28T16:30:00.000Z',
      accion: 'ACCESO_DOCUMENTO_IDENTIDAD',
      accionEtiqueta: 'Acceso a documento de identidad',
      actor: { nombre: 'Carla Mendoza', usuario: 'admin.minera', rol: 'ADMINISTRADOR_EMPRESA' },
      recurso: { tipo: 'Documento de identidad', etiqueta: 'Rosa Huamán (rhuaman)' },
      detalle: 'Visualización de anverso del documento',
    });
    expect(res.items[1]).toMatchObject({
      ocurridoEn: '2026-12-28T14:00:00.000Z',
      accion: 'USUARIO_CREADO',
      accionEtiqueta: 'Creación de usuario',
      actor: { nombre: 'Carla Mendoza', usuario: 'admin.minera' },
      recurso: { tipo: 'Usuario', etiqueta: 'Luis Quispe (lquispe)' },
    });
  });

  it('CA-2: filtra por periodo en hora de Perú (UTC-05:00), por actor sin distinguir tildes y por tipo de acción, rechazando entradas inválidas en español', async () => {
    // 22:30 del 28/12 en Perú es 03:30Z del 29/12 en UTC: debe entrar en el día 2026-12-28 de Perú.
    const validados = validarFiltrosBitacora(
      {
        desde: '2026-12-28',
        hasta: '2026-12-28',
        actor: 'cárla mendóza',
        accion: 'USUARIO_CREADO',
      },
      adminEmpresaA,
    );
    expect(validados.desde?.toISOString()).toBe('2026-12-28T05:00:00.000Z');
    expect(validados.hasta?.toISOString()).toBe('2026-12-29T04:59:59.999Z');
    expect(validados.palabrasActor).toEqual(['carla', 'mendoza']);

    expect(() =>
      validarFiltrosBitacora({ desde: '2026-12-29', hasta: '2026-12-28' }, adminEmpresaA),
    ).toThrow(new BadRequestException('La fecha inicial no puede ser posterior a la fecha final.'));

    expect(() => validarFiltrosBitacora({ desde: '2026-02-30' }, adminEmpresaA)).toThrow(
      BadRequestException,
    );
    expect(() => validarFiltrosBitacora({ accion: 'ACCION_INEXISTENTE' }, adminEmpresaA)).toThrow(
      new BadRequestException('Selecciona un tipo de acción válido.'),
    );
    expect(() => validarFiltrosBitacora({ pagina: '0' }, adminEmpresaA)).toThrow(
      new BadRequestException('La página debe ser un número entero mayor o igual a 1.'),
    );
    expect(() => validarFiltrosBitacora({ tamano: '101' }, adminEmpresaA)).toThrow(
      new BadRequestException('El tamaño de página debe estar entre 1 y 100.'),
    );
    expect(() => validarFiltrosBitacora({ desconocido: 'x' }, adminEmpresaA)).toThrow(
      new BadRequestException('Parámetro de consulta no permitido: desconocido.'),
    );

    const prisma = crearPrismaMock();
    prisma.eventoBitacora.findMany.mockResolvedValue([
      {
        id: 'evt-carla',
        ambito: 'EMPRESA',
        empresaId: EMPRESA_A,
        actorId: adminEmpresaA.id,
        actorNombre: 'Carla Mendoza',
        actorUsuario: 'admin.minera',
        actorRol: 'ADMINISTRADOR_EMPRESA',
        accion: 'USUARIO_CREADO',
        recursoTipo: 'USUARIO',
        recursoId: 'u1',
        recursoEtiqueta: 'Juan Soto (jsoto)',
        detalle: 'Alta de usuario',
        ocurridoEn: new Date('2026-12-29T03:30:00.000Z'),
      },
      {
        id: 'evt-otro',
        ambito: 'EMPRESA',
        empresaId: EMPRESA_A,
        actorId: 'otro-id',
        actorNombre: 'Pedro Salazar',
        actorUsuario: 'psalazar',
        actorRol: 'ADMINISTRADOR_EMPRESA',
        accion: 'USUARIO_CREADO',
        recursoTipo: 'USUARIO',
        recursoId: 'u2',
        recursoEtiqueta: 'Ana Díaz (adiaz)',
        detalle: 'Alta de usuario',
        ocurridoEn: new Date('2026-12-29T03:40:00.000Z'),
      },
    ]);

    const servicio = new BitacoraService(prisma as unknown as PrismaService);
    const res = await servicio.consultar(adminEmpresaA, {
      desde: '2026-12-28',
      hasta: '2026-12-28',
      actor: 'Mendoza',
      accion: 'USUARIO_CREADO',
    });
    expect(res.total).toBe(1);
    expect(res.items[0].actor.nombre).toBe('Carla Mendoza');
    expect(prisma.auditoriaEmpresa.findMany).not.toHaveBeenCalled();
  });

  it('CA-3: deniega roles sin permiso, impide que un admin de empresa consulte otra empresa y restringe acciones fuera del ámbito del superadmin', async () => {
    const prisma = crearPrismaMock();
    const servicio = new BitacoraService(prisma as unknown as PrismaService);

    await expect(servicio.consultar(supervisorA, {})).rejects.toThrow(ForbiddenException);
    await expect(servicio.consultar(adminEmpresaA, { empresaId: EMPRESA_B })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      servicio.consultar(superadmin, { accion: 'ACCESO_DOCUMENTO_IDENTIDAD' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('CA-4: redacta contraseñas, hashes, tokens y firmas sensibles y devuelve lista vacía limpia si no hay eventos', async () => {
    const sucio =
      'Cambio aplicado passwordTemporal=ClaveSecreta99 hash=$argon2id$v=19$m=65536,t=3,p=4$abcdef token: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sgn1234567890 url=/foto?token=abc123secret';
    const limpio = sanitizarTextoBitacora(sucio)!;
    expect(limpio).not.toContain('ClaveSecreta99');
    expect(limpio).not.toContain('$argon2id$');
    expect(limpio).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(limpio).not.toContain('abc123secret');
    expect(limpio).toContain('[DATO REDACTADO]');

    const prisma = crearPrismaMock();
    const servicio = new BitacoraService(prisma as unknown as PrismaService);
    await servicio.registrar({
      ambito: 'EMPRESA',
      empresaId: EMPRESA_A,
      actor: { ...adminEmpresaA, nombreCompleto: 'Carla Mendoza' },
      accion: 'PASSWORD_USUARIO_RESTABLECIDO',
      recursoTipo: 'USUARIO',
      recursoId: 'u-1',
      recursoEtiqueta: 'Trabajador Uno (tuno)',
      detalle: 'contraseña=Temporal12345',
    });
    expect(prisma.eventoBitacora.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        detalle: '[DATO REDACTADO]',
      }),
    });

    const vacia = await servicio.consultar(adminEmpresaA, {});
    expect(vacia.items).toEqual([]);
    expect(vacia.total).toBe(0);
    expect(vacia.paginas).toBe(0);
  });

  it('DEF-272: redacta contraseñas, claves y tokens sin signo o con verbo copulativo sin dañar mensajes del sistema', () => {
    expect(sanitizarTextoBitacora('La contraseña es Secreta99')).not.toContain('Secreta99');
    expect(sanitizarTextoBitacora('clave: Secreta99')).not.toContain('Secreta99');
    expect(sanitizarTextoBitacora('clave Secreta99')).not.toContain('Secreta99');
    expect(sanitizarTextoBitacora('su clave era MiClave88')).not.toContain('MiClave88');
    expect(sanitizarTextoBitacora('token abcdef1234567890')).not.toContain('abcdef1234567890');
    expect(sanitizarTextoBitacora('La contraseña es Secreta99')).toContain('[DATO REDACTADO]');

    // Frases propias del sistema deben permanecer intactas.
    const msgReset = 'Emisión de nueva contraseña temporal y cierre de sesiones activas';
    const msgAdmin = 'Alta de administrador inicial de empresa (contraseña temporal emitida)';
    const msgUser = 'Restablecimiento de contraseña de usuario';
    expect(sanitizarTextoBitacora(msgReset)).toBe(msgReset);
    expect(sanitizarTextoBitacora(msgAdmin)).toBe(msgAdmin);
    expect(sanitizarTextoBitacora(msgUser)).toBe(msgUser);
  });

  it('DEF-271: resuelve el nombre y usuario real del superadmin cuando RLS oculta realizadoPor y el filtro por actor incluye todas sus acciones', async () => {
    const prisma = crearPrismaMock();
    prisma.auditoriaEmpresa.findMany.mockResolvedValue([
      {
        id: 'aud-sup-1',
        accion: 'SUSPENDER',
        motivo: 'Mantenimiento',
        realizadoPorId: superadmin.id,
        realizadoEn: new Date('2026-12-28T18:00:00.000Z'),
        empresa: { razonSocial: 'Minera Andina S.A.C.' },
        realizadoPor: null,
      },
    ]);
    prisma.eventoBitacora.findMany.mockResolvedValue([
      {
        id: 'evt-sup-1',
        ambito: 'PLATAFORMA',
        empresaId: EMPRESA_A,
        actorId: superadmin.id,
        actorNombre: 'Elena Vargas',
        actorUsuario: 'super.apollo',
        actorRol: 'SUPERADMIN',
        accion: 'USUARIO_DESACTIVADO',
        recursoTipo: 'USUARIO',
        recursoId: 'u-1',
        recursoEtiqueta: 'Luis Quispe (lquispe)',
        detalle: 'Cambio de estado a inactivo',
        ocurridoEn: new Date('2026-12-28T19:00:00.000Z'),
      },
    ]);
    prisma.$queryRaw.mockResolvedValue([
      {
        id: superadmin.id,
        nombres: 'Elena',
        apellidos: 'Vargas',
        usuario: 'super.apollo',
        rol: 'SUPERADMIN',
      },
    ]);

    const servicio = new BitacoraService(prisma as unknown as PrismaService);
    const res = await servicio.consultar(adminEmpresaA, { actor: 'super.apollo' });

    expect(res.total).toBe(2);
    expect(res.items.every((i) => i.actor.nombre === 'Elena Vargas')).toBe(true);
    expect(res.items.every((i) => i.actor.usuario === 'super.apollo')).toBe(true);
  });

  it('DEF-268: el superadmin puede consultar y filtrar acciones de soporte sobre usuarios en ámbito PLATAFORMA', async () => {
    const prisma = crearPrismaMock();
    prisma.eventoBitacora.findMany.mockResolvedValue([
      {
        id: 'evt-plat-1',
        ambito: 'PLATAFORMA',
        empresaId: EMPRESA_A,
        actorId: superadmin.id,
        actorNombre: 'Elena Vargas',
        actorUsuario: 'super.apollo',
        actorRol: 'SUPERADMIN',
        accion: 'USUARIO_DESACTIVADO',
        recursoTipo: 'USUARIO',
        recursoId: 'u-1',
        recursoEtiqueta: 'Luis Quispe (lquispe)',
        detalle: 'Cambio de estado a inactivo',
        ocurridoEn: new Date('2026-12-28T19:00:00.000Z'),
      },
    ]);

    const servicio = new BitacoraService(prisma as unknown as PrismaService);
    const res = await servicio.consultar(superadmin, { accion: 'USUARIO_DESACTIVADO' });

    expect(res.total).toBe(1);
    expect(res.items[0].accion).toBe('USUARIO_DESACTIVADO');
    expect(res.tiposAccionDisponibles.map((a) => a.codigo)).toEqual(
      expect.arrayContaining(['USUARIO_EDITADO', 'USUARIO_DESACTIVADO', 'USUARIO_REACTIVADO']),
    );
    expect(prisma.eventoBitacora.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ ambito: 'PLATAFORMA' }),
      }),
    );
  });

  it('CA-5: muestra suspensión/reactivación de empresa a superadmin y admin de la empresa, pero acceso a identidad solo al admin de empresa', async () => {
    const prisma = crearPrismaMock();
    prisma.auditoriaEmpresa.findMany.mockResolvedValue([
      {
        id: 'aud-1',
        accion: 'SUSPENDER',
        motivo: 'Mantenimiento contractual',
        realizadoPorId: superadmin.id,
        realizadoEn: new Date('2026-12-28T18:00:00.000Z'),
        empresa: { razonSocial: 'Minera Andina S.A.C.' },
        // En contexto ADMINISTRADOR_EMPRESA, RLS puede ocultar la fila de usuarios del SUPERADMIN (null).
        realizadoPor: null,
      },
    ]);

    const servicio = new BitacoraService(prisma as unknown as PrismaService);

    // Superadmin ve suspensión/reactivación y NO consulta accesos_fotos_identidad.
    const vistaSuper = await servicio.consultar(superadmin, {});
    expect(vistaSuper.items).toHaveLength(1);
    expect(vistaSuper.items[0].accion).toBe('EMPRESA_SUSPENDIDA');
    expect(
      vistaSuper.tiposAccionDisponibles.some((a) => a.codigo === 'ACCESO_DOCUMENTO_IDENTIDAD'),
    ).toBe(false);
    expect(prisma.accesoFotoIdentidad.findMany).not.toHaveBeenCalled();

    // Admin de la empresa ve suspensión de su empresa (con actor de respaldo seguro) y tiene habilitado acceso a identidad.
    const vistaAdmin = await servicio.consultar(adminEmpresaA, {});
    expect(vistaAdmin.items).toHaveLength(1);
    expect(vistaAdmin.items[0].actor.nombre).toBe('Superadministrador de plataforma');
    expect(
      vistaAdmin.tiposAccionDisponibles.some((a) => a.codigo === 'ACCESO_DOCUMENTO_IDENTIDAD'),
    ).toBe(true);
    expect(prisma.accesoFotoIdentidad.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ empresaId: EMPRESA_A }),
      }),
    );
  });
});
