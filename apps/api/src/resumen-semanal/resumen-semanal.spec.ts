import { ForbiddenException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import { CorreoService, ErrorEnvioCorreo } from '../correo/correo.service';
import type { PrismaService } from '../prisma/prisma.service';
import {
  correspondeEnviarEnVentana,
  esCorreoValido,
  MAX_INTENTOS_RESUMEN_SEMANAL,
  NOTA_ACEPTACION_PROVEEDOR,
  periodoSemanalPeru,
} from './resumen-semanal.periodo';
import { construirCorreoResumenSemanal } from './resumen-semanal.plantilla';
import { ResumenSemanalService } from './resumen-semanal.service';

const EMPRESA_A = '11111111-1111-4111-8111-111111111111';
const SUP_1 = '22222222-2222-4222-8222-222222222222';
const SUP_2 = '33333333-3333-4333-8333-333333333333';
const SUP_3 = '44444444-4444-4444-8444-444444444444';

function crearPrismaMock() {
  const prisma = {
    withTenantContext: jest.fn(
      (_empresaId: string | null, _plataforma: boolean, fn: () => unknown) => fn(),
    ),
    empresa: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    usuario: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    envioResumenSemanal: {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn().mockResolvedValue({}),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
  };
  return prisma;
}

describe('HU-74 · Periodo semanal, plantilla de correo y ResumenSemanalService', () => {
  it('calcula el periodo semanal ISO y la ventana de envío en hora de Perú (America/Lima)', () => {
    // Lunes 28/12/2026 07:59 en Perú = 12:59Z -> aún antes de las 08:00.
    const antes = new Date('2026-12-28T12:59:00.000Z');
    const periodoAntes = periodoSemanalPeru(antes);
    expect(periodoAntes.periodo).toBe('2026-W53');
    expect(periodoAntes.inicio).toBe('2026-12-28');
    expect(periodoAntes.fin).toBe('2027-01-03');
    expect(periodoAntes.diaSemanaActual).toBe(1);
    expect(periodoAntes.horaActual).toBe(7);
    expect(correspondeEnviarEnVentana(antes)).toBe(false);

    // Lunes 28/12/2026 08:00 en Perú = 13:00Z -> dentro de la ventana semanal.
    const enHora = new Date('2026-12-28T13:00:00.000Z');
    expect(correspondeEnviarEnVentana(enHora)).toBe(true);

    // Domingo 27/12/2026 23:30 en Perú = lunes 28/12 04:30Z -> sigue siendo 2026-W52 en Perú.
    const domingoNochePeru = new Date('2026-12-28T04:30:00.000Z');
    expect(periodoSemanalPeru(domingoNochePeru).periodo).toBe('2026-W52');
    expect(periodoSemanalPeru(domingoNochePeru).diaSemanaActual).toBe(7);

    expect(esCorreoValido('sup@empresa.pe')).toBe(true);
    expect(esCorreoValido('sin-arroba')).toBe(false);
    expect(esCorreoValido(null)).toBe(false);
  });

  it('CA-2 y CA-5: genera correo con periodo, pendientes y fecha límite (y cubre el caso sin pendientes escapando HTML)', () => {
    const periodo = periodoSemanalPeru(new Date('2026-12-28T13:00:00.000Z'));

    const conPendientes = construirCorreoResumenSemanal({
      empresaNombre: 'Minera Andina <S.A.C.>',
      supervisorNombre: 'Mario Salas',
      sedeNombre: 'Planta Norte',
      areaNombre: 'Operaciones',
      periodo,
      pendientes: [
        {
          trabajadorId: 't-1',
          trabajador: 'Rosa Huamán',
          sede: 'Planta Norte',
          area: 'Operaciones',
          capacitacionId: 'c-1',
          capacitacion: 'Bloqueo y etiquetado',
          estado: 'EN_CURSO',
          avance: 50,
          fechaLimite: '2026-12-20',
          diasRestantes: -8,
          vencida: true,
        },
        {
          trabajadorId: 't-2',
          trabajador: 'Luis Quispe',
          sede: 'Planta Norte',
          area: 'Operaciones',
          capacitacionId: 'c-2',
          capacitacion: 'Uso de EPP',
          estado: 'PENDIENTE',
          avance: 0,
          fechaLimite: null,
          diasRestantes: null,
          vencida: false,
        },
      ],
    });

    expect(conPendientes.asunto).toContain('2026-W53');
    expect(conPendientes.asunto).not.toMatch(/[\r\n]/);
    expect(conPendientes.texto).toContain('Semana 2026-W53');
    expect(conPendientes.texto).toContain('Rosa Huamán');
    expect(conPendientes.texto).toContain('Bloqueo y etiquetado');
    expect(conPendientes.texto).toContain('20/12/2026 (vencida)');
    expect(conPendientes.texto).toContain('Sin fecha límite');
    expect(conPendientes.html).toContain('Minera Andina &lt;S.A.C.&gt;');
    expect(conPendientes.html).not.toContain('<S.A.C.>');

    const sinPendientes = construirCorreoResumenSemanal({
      empresaNombre: 'Minera Andina S.A.C.',
      supervisorNombre: 'Ana Torres',
      sedeNombre: 'Planta Sur',
      areaNombre: null,
      periodo,
      pendientes: [],
    });

    expect(sinPendientes.asunto).toContain('sin pendientes');
    expect(sinPendientes.texto).toContain('no tiene capacitaciones pendientes');
    expect(sinPendientes.html).toContain('Equipo al día');
  });

  it('CA-3 y CA-4: usa CorreoService (HT-30), registra sin correo o fallo sin frenar a los demás y previene duplicados', async () => {
    const prisma = crearPrismaMock();
    const enviarMock = jest
      .fn()
      .mockRejectedValueOnce(new ErrorEnvioCorreo('SES_RECHAZADO', 'int-err-1'))
      .mockResolvedValueOnce({
        estado: 'aceptado',
        intentoId: 'int-ok-1',
        mensajeId: 'ses-msg-123',
      });
    const correo = { enviar: enviarMock } as unknown as CorreoService;

    prisma.empresa.findMany.mockResolvedValue([
      { id: EMPRESA_A, razonSocial: 'Minera Andina S.A.C.' },
    ]);
    prisma.usuario.findMany.mockResolvedValue([
      {
        id: SUP_1,
        nombres: 'Sin',
        apellidos: 'Correo',
        usuario: 'sup.sincorreo',
        email: 'correo-invalido',
        sedeId: 'sede-1',
        areaId: null,
        sede: { nombre: 'Norte' },
        area: null,
      },
      {
        id: SUP_2,
        nombres: 'Falla',
        apellidos: 'Proveedor',
        usuario: 'sup.falla',
        email: 'falla@minera.pe',
        sedeId: 'sede-1',
        areaId: null,
        sede: { nombre: 'Norte' },
        area: null,
      },
      {
        id: SUP_3,
        nombres: 'Exito',
        apellidos: 'Aceptado',
        usuario: 'sup.exito',
        email: 'exito@minera.pe',
        sedeId: 'sede-1',
        areaId: null,
        sede: { nombre: 'Norte' },
        area: null,
      },
    ]);

    const servicio = new ResumenSemanalService(prisma as unknown as PrismaService, correo);
    const lunes0800Peru = new Date('2026-12-28T13:00:00.000Z');
    const res = await servicio.procesarCicloSemanal(lunes0800Peru);

    expect(res).toEqual({
      periodo: '2026-W53',
      fueraDeVentana: false,
      aceptados: 1,
      sinCorreoValido: 1,
      sinAlcance: 0,
      fallidos: 1,
      omitidos: 0,
    });
    expect(enviarMock).toHaveBeenCalledTimes(2);
    expect(prisma.envioResumenSemanal.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          supervisorId: SUP_1,
          estado: 'SIN_CORREO_VALIDO',
          codigoError: 'CORREO_INVALIDO',
        }),
      }),
    );
    expect(prisma.envioResumenSemanal.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          supervisorId: SUP_2,
          estado: 'FALLIDO',
          codigoError: 'SES_RECHAZADO',
          proveedorIntentoId: 'int-err-1',
        }),
      }),
    );
    expect(prisma.envioResumenSemanal.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          supervisorId: SUP_3,
          estado: 'ACEPTADO_PROVEEDOR',
          proveedorIntentoId: 'int-ok-1',
          proveedorMensajeId: 'ses-msg-123',
        }),
      }),
    );

    // Segunda ejecución: el aceptado y el fallido con intentos agotados se omiten sin duplicar.
    enviarMock.mockClear();
    prisma.envioResumenSemanal.findUnique
      .mockResolvedValueOnce({
        id: 'e1',
        estado: 'SIN_CORREO_VALIDO',
        intentos: 1,
        correoDestino: 'correo-invalido',
      })
      .mockResolvedValueOnce({
        id: 'e2',
        estado: 'FALLIDO',
        intentos: MAX_INTENTOS_RESUMEN_SEMANAL,
        correoDestino: 'falla@minera.pe',
      })
      .mockResolvedValueOnce({
        id: 'e3',
        estado: 'ACEPTADO_PROVEEDOR',
        intentos: 1,
        correoDestino: 'exito@minera.pe',
      });

    const segunda = await servicio.procesarCicloSemanal(lunes0800Peru);
    expect(segunda.omitidos).toBe(3);
    expect(enviarMock).not.toHaveBeenCalled();
  });

  it('deniega roles sin autorización en historial y vista previa y aclara alcance del proveedor', async () => {
    const prisma = crearPrismaMock();
    const correo = { enviar: jest.fn() } as unknown as CorreoService;
    const servicio = new ResumenSemanalService(prisma as unknown as PrismaService, correo);

    const trabajador: UsuarioSesion = {
      id: 'u-trab',
      usuario: 'trab.demo',
      email: null,
      rol: 'TRABAJADOR',
      empresaId: EMPRESA_A,
      sedeId: 's1',
      areaId: 'a1',
      subdominioEmpresa: 'minera',
      debeCambiarPassword: false,
    };
    const superadmin: UsuarioSesion = {
      ...trabajador,
      id: 'u-super',
      rol: 'SUPERADMIN',
      empresaId: null,
    };
    const admin: UsuarioSesion = {
      ...trabajador,
      id: 'u-admin',
      rol: 'ADMINISTRADOR_EMPRESA',
    };

    await expect(servicio.consultarHistorial(trabajador)).rejects.toThrow(ForbiddenException);
    await expect(servicio.consultarHistorial(superadmin)).rejects.toThrow(ForbiddenException);
    await expect(servicio.obtenerVistaPreviaSupervisor(admin)).rejects.toThrow(ForbiddenException);

    const historialAdmin = await servicio.consultarHistorial(admin);
    expect(historialAdmin.notaProveedor).toBe(NOTA_ACEPTACION_PROVEEDOR);
    expect(historialAdmin.notaProveedor).toContain('no confirma la entrega al buzón');
    expect(historialAdmin.vistaPrevia).toBeNull();
  });
});
