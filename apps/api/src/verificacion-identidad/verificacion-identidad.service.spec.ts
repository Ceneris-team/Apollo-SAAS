import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import { versionConsentimiento } from '../auth/consentimiento-biometrico';
import type { PrismaService } from '../prisma/prisma.service';
import { VerificacionIdentidadService } from './verificacion-identidad.service';

const admin: UsuarioSesion = {
  id: 'revisor',
  usuario: 'admin',
  email: null,
  rol: 'ADMINISTRADOR_EMPRESA',
  empresaId: 'empresa',
};
const envio = { usuarioId: 'trabajador', version: versionConsentimiento, enviadoEn: new Date() };
const aprobacion = { estado: 'APROBADA' } as const;

describe('HU-61: registrar una verificación de identidad', () => {
  const tx = {
    $executeRaw: jest.fn(),
    usuario: {
      findFirst: jest.fn().mockResolvedValue({
        versionDatosIdentidad: 'actual',
        nombres: 'Ana',
        apellidos: 'Pérez',
        tipoDocumento: 'DNI',
        numeroDocumento: '01234567',
      }),
    },
    avanceCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },
    recertificacion: { findMany: jest.fn().mockResolvedValue([]) },
    envioIdentidad: { updateMany: jest.fn(), findFirst: jest.fn() },
    verificacionIdentidad: { create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((accion: (db: typeof tx) => Promise<unknown>) => accion(tx)),
  };
  const servicio = new VerificacionIdentidadService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    tx.envioIdentidad.updateMany.mockResolvedValue({ count: 1 });
  });

  it('toma el autor de la sesión y deja la hora a PostgreSQL', async () => {
    const decision = { ...aprobacion, verificadoPorId: 'otro', verificadoEn: new Date(0) };
    await servicio.registrar(admin, envio, decision);
    expect(tx.avanceCapacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          usuarioId: envio.usuarioId,
          capacitacion: { empresaId: admin.empresaId },
          OR: [{ aprobadoEn: { not: null } }, { certificadoGanadoEn: { not: null } }],
          certificadoCodigo: null,
        },
      }),
    );
    expect(tx.verificacionIdentidad.create).toHaveBeenCalledWith({
      data: {
        ...envio,
        empresaId: admin.empresaId,
        estado: 'APROBADA',
        motivoRechazo: null,
        verificadoPorId: admin.id,
        nombreVerificado: 'Ana Pérez',
        tipoDocumentoVerificado: 'DNI',
        numeroDocumentoVerificado: '01234567',
      },
      select: { estado: true, motivoRechazo: true, verificadoPorId: true, verificadoEn: true },
    });
  });

  it('HU-62: una aprobación anterior al consentimiento vigente no libera certificados', async () => {
    await servicio.registrar(admin, { ...envio, version: 'anterior' }, aprobacion);
    expect(tx.avanceCapacitacion.findMany).not.toHaveBeenCalled();
  });

  it.each(['', '   ', '\t\n'])(
    'exige un motivo no vacío al rechazar (%j)',
    async (motivoRechazo) => {
      await expect(
        servicio.registrar(admin, envio, { estado: 'RECHAZADA', motivoRechazo }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it.each([
    { rol: 'TRABAJADOR' as const },
    { rol: 'SUPERADMIN' as const },
    { empresaId: null },
    { rol: 'SUPERVISOR' as const, sedeId: null },
  ])('impide revisar sin el rol o ámbito requerido: %j', async (restriccion) => {
    await expect(
      servicio.registrar({ ...admin, ...restriccion }, envio, aprobacion),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('limita al supervisor a su sede sin restringirlo a su área', async () => {
    const supervisor = { ...admin, rol: 'SUPERVISOR' as const, sedeId: 'norte', areaId: 'ventas' };
    await servicio.registrar(supervisor, envio, {
      estado: 'RECHAZADA',
      motivoRechazo: '  Foto borrosa.  ',
    });
    expect(tx.avanceCapacitacion.findMany).not.toHaveBeenCalled();
    expect(tx.envioIdentidad.updateMany).toHaveBeenCalledWith({
      where: {
        ...envio,
        empresaId: 'empresa',
        estado: 'PENDIENTE',
        versionDatos: 'actual',
        consentimiento: { usuario: { rol: 'TRABAJADOR', empresaId: 'empresa', sedeId: 'norte' } },
      },
      data: { estado: 'RECHAZADA', motivoRechazo: 'Foto borrosa.' },
    });
  });

  it('distingue un envío fuera del alcance de una revisión desactualizada', async () => {
    tx.envioIdentidad.updateMany.mockResolvedValue({ count: 0 });
    tx.envioIdentidad.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(envio);
    await expect(servicio.registrar(admin, envio, aprobacion)).rejects.toThrow(NotFoundException);
    await expect(servicio.registrar(admin, envio, aprobacion)).rejects.toThrow(ConflictException);
    expect(tx.verificacionIdentidad.create).not.toHaveBeenCalled();
    expect(tx.avanceCapacitacion.findMany).not.toHaveBeenCalled();
  });
});
