import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from './decoradores';
import { PerfilService } from './perfil.service';

const trabajador: UsuarioSesion = {
  id: 'trabajador',
  usuario: 'ana',
  email: null,
  empresaId: 'empresa',
  rol: 'TRABAJADOR',
};

describe('Consentimiento biométrico', () => {
  const tabla = { findUnique: jest.fn(), createMany: jest.fn() };
  const perfil = new PerfilService({ consentimientoBiometrico: tabla } as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    tabla.findUnique.mockResolvedValue(null);
  });

  it.each([false, 'true', 1, undefined])('rechaza la aceptación %p', async (acepto) => {
    const { version } = await perfil.consentimiento(trabajador);
    await expect(perfil.aceptarConsentimiento(trabajador, { acepto, version })).rejects.toThrow(
      BadRequestException,
    );
    expect(tabla.createMany).not.toHaveBeenCalled();
  });

  it('requiere el texto vigente', async () => {
    await expect(
      perfil.aceptarConsentimiento(trabajador, { acepto: true, version: 'vieja' }),
    ).rejects.toThrow(ConflictException);
    expect(tabla.createMany).not.toHaveBeenCalled();
  });

  it('requiere un trabajador con empresa', async () => {
    await expect(perfil.consentimiento({ ...trabajador, empresaId: null })).rejects.toThrow(
      ForbiddenException,
    );
    await expect(perfil.consentimiento({ ...trabajador, rol: 'SUPERVISOR' })).rejects.toThrow(
      ForbiddenException,
    );
    expect(tabla.findUnique).not.toHaveBeenCalled();
  });

  it('conserva el texto del servidor y la fecha original para la cuenta en sesión', async () => {
    const { texto, version, aceptadoEn } = await perfil.consentimiento(trabajador);
    expect(aceptadoEn).toBeNull();
    const fecha = new Date();
    tabla.findUnique.mockResolvedValue({ aceptadoEn: fecha });
    const respuesta = await perfil.aceptarConsentimiento(trabajador, {
      acepto: true,
      version,
      usuarioId: 'otro',
      empresaId: 'otra',
      texto: 'otro',
    });
    const clave = { empresaId: 'empresa', usuarioId: 'trabajador', version };
    expect(tabla.createMany).toHaveBeenCalledWith({
      data: [{ ...clave, texto }],
      skipDuplicates: true,
    });
    expect(tabla.findUnique).toHaveBeenLastCalledWith({
      where: { empresaId_usuarioId_version: clave },
      select: {
        aceptadoEn: true,
        usuario: { select: { versionDatosIdentidad: true } },
        envio: {
          select: { estado: true, enviadoEn: true, motivoRechazo: true, versionDatos: true },
        },
      },
    });
    expect(respuesta.aceptadoEn).toEqual(fecha);
  });
});
