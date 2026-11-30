import { ValidationPipe, ForbiddenException } from '@nestjs/common';
import { CrearCapacitacionDto } from './crear-capacitacion.dto';
import { CapacitacionesService } from './capacitaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../auth/decoradores';
import { CapacitacionesController } from './capacitaciones.module';
import { ROLES } from '../auth/decoradores';

const valido = {
  titulo: ' Inducción ',
  descripcion: 'Seguridad en planta',
  categoria: 'SST',
  duracionMinutos: 60,
  intentos: 3,
};
const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});
const validar = (body: unknown) =>
  pipe.transform(body, {
    type: 'body',
    metatype: CrearCapacitacionDto,
  }) as Promise<CrearCapacitacionDto>;
const sesion: UsuarioSesion = {
  id: 'creador',
  empresaId: 'empresa-a',
  usuario: 'supervisor',
  email: null,
  rol: 'SUPERVISOR',
};

describe('HU-17: creación de capacitación', () => {
  const prisma = {
    capacitacion: {
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'nueva', ...data }),
        ),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const service = new CapacitacionesService(prisma as unknown as PrismaService);
  beforeEach(() => jest.clearAllMocks());
  it('registra Borrador con nota 11 por defecto y el tenant/creador de la sesión', async () => {
    const dto = await validar(valido);
    expect(await service.crear(sesion, dto)).toMatchObject({
      estado: 'DRAFT',
      notaMinima: 11,
      titulo: 'Inducción',
      empresaId: 'empresa-a',
      creadoPorId: 'creador',
    });
  });
  it.each([0, 11, 14.5, 20])(
    'permite cambiar la nota a %s',
    async (notaMinima) => {
      expect(
        (await service.crear(sesion, await validar({ ...valido, notaMinima })))
          .notaMinima,
      ).toBe(notaMinima);
    },
  );
  it.each([
    'titulo',
    'descripcion',
    'categoria',
    'duracionMinutos',
    'intentos',
  ])('rechaza omitir %s sin persistir', async (campo) => {
    const body = { ...valido };
    delete body[campo];
    await expect(
      validar(body).then((dto) => service.crear(sesion, dto)),
    ).rejects.toThrow();
    expect(prisma.capacitacion.create).not.toHaveBeenCalled();
  });
  it.each(['titulo', 'descripcion', 'categoria'])(
    'rechaza espacios en %s',
    async (campo) => {
      await expect(validar({ ...valido, [campo]: '   ' })).rejects.toThrow();
    },
  );
  it.each([-1, 21, null, '', '11', 11.111])(
    'rechaza nota inválida %s',
    async (notaMinima) => {
      await expect(validar({ ...valido, notaMinima })).rejects.toThrow();
    },
  );
  it.each([
    { intentos: 0 },
    { intentos: 1.5 },
    { duracionMinutos: 0 },
    { duracionMinutos: 1.5 },
    { estado: 'PUBLISHED' },
    { empresaId: 'otra' },
    { creadoPorId: 'otro' },
  ])('rechaza datos inválidos o suplantación %j', async (extra) => {
    await expect(validar({ ...valido, ...extra })).rejects.toThrow();
  });
  it('limita las rutas a administrador y supervisor', () => {
    expect(Reflect.getMetadata(ROLES, CapacitacionesController)).toEqual([
      'ADMINISTRADOR_EMPRESA',
      'SUPERVISOR',
    ]);
  });
  it.each(['TRABAJADOR', 'SUPERADMIN'] as const)(
    'impide crear al rol %s',
    (rol) => {
      expect(() =>
        service.crear({ ...sesion, rol }, new CrearCapacitacionDto()),
      ).toThrow(ForbiddenException);
      expect(prisma.capacitacion.create).not.toHaveBeenCalled();
    },
  );
  it('rechaza creadores sin empresa', () => {
    expect(() =>
      service.crear({ ...sesion, empresaId: null }, new CrearCapacitacionDto()),
    ).toThrow(ForbiddenException);
  });
  it('el supervisor consulta solo sus registros de su empresa', async () => {
    await service.listar(sesion);
    expect(prisma.capacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { empresaId: 'empresa-a', creadoPorId: 'creador' },
      }),
    );
  });
  it('el administrador consulta solo su empresa', async () => {
    await service.listar({ ...sesion, rol: 'ADMINISTRADOR_EMPRESA' });
    expect(prisma.capacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { empresaId: 'empresa-a' } }),
    );
  });
});
