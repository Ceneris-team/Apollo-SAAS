import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { estadoCertificado, vencimientoDe } from './vigencia';
import { GuardarVigenciaDto } from './vigencia.controller';
import { MSJ_VIGENCIA_INVALIDA, VigenciaService } from './vigencia.service';

describe('HU-77: vencimiento en calendario de Perú', () => {
  it.each([
    ['2026-03-15T15:00:00Z', 12, '2027-03-15'],
    // Fin de mes: el mes de destino no tiene ese día.
    ['2027-01-31T15:00:00Z', 1, '2027-02-28'],
    ['2028-01-31T15:00:00Z', 1, '2028-02-29'],
    ['2026-08-31T15:00:00Z', 1, '2026-09-30'],
    // 29 de febrero más un año no bisiesto, y cambio de año.
    ['2028-02-29T15:00:00Z', 12, '2029-02-28'],
    ['2026-12-10T15:00:00Z', 1, '2027-01-10'],
    // 23:30 del 31 en Lima ya es día 1 en UTC: cuenta el día de Perú.
    ['2026-04-01T04:30:00Z', 1, '2026-04-30'],
    ['2026-05-20T15:00:00Z', 120, '2036-05-20'],
  ])('%s + %i meses vence el %s', (aprobadoEn, meses, vence) => {
    expect(vencimientoDe(new Date(aprobadoEn), meses)).toBe(vence);
  });
});

describe('HU-77: estado del certificado', () => {
  const base = {
    aprobadoEn: new Date('2026-01-10T15:00:00Z'),
    capacitacion: { vigenciaMeses: 12 },
  };
  const vispera = new Date('2027-01-10T04:59:59Z'); // 9 de enero, 23:59:59 en Lima
  const vence = new Date('2027-01-10T05:00:00Z'); // 10 de enero, 00:00 en Lima

  it('pasa de Vigente a Vencido a medianoche de Perú', () => {
    expect(estadoCertificado(base, vispera)).toBe('Vigente');
    expect(estadoCertificado(base, vence)).toBe('Vencido');
  });
  it('sin vigencia no vence', () => {
    const c = { ...base, capacitacion: { vigenciaMeses: null } };
    expect(estadoCertificado(c, new Date('2099-01-01'))).toBe('Vigente');
  });
  it('sigue vencido tras generar la recertificación, aunque se quite la vigencia', () => {
    const c = { ...base, capacitacion: { vigenciaMeses: null }, recertificacion: { id: 'r' } };
    expect(estadoCertificado(c, vispera)).toBe('Vencido');
  });
  it('una reemisión sigue siendo Reemplazado', () => {
    expect(estadoCertificado({ ...base, reemplazadoPor: { codigo: 'x' } }, vence)).toBe(
      'Reemplazado',
    );
  });
  it('tras una reactivación cuenta desde la última aprobación (HU-57 conserva el certificado)', () => {
    const c = { ...base, avance: { aprobadoEn: new Date('2026-06-10T15:00:00Z') } };
    expect(estadoCertificado(c, vence)).toBe('Vigente');
  });
});

describe('HU-77: validación de la vigencia', () => {
  const errores = async (cuerpo: object) =>
    (await validate(plainToInstance(GuardarVigenciaDto, cuerpo))).flatMap((e) =>
      Object.values(e.constraints ?? {}),
    );
  it.each([1, 12, 120, null])('acepta %p', async (vigenciaMeses) => {
    expect(await errores({ vigenciaMeses })).toEqual([]);
  });
  it.each([0, -1, 121, 1.5, 'doce', '12', true, undefined])(
    'rechaza %p con un mensaje claro',
    async (vigenciaMeses) => {
      expect(await errores({ vigenciaMeses })).toContain(MSJ_VIGENCIA_INVALIDA);
    },
  );
  it('el cálculo previo rechaza los mismos valores', async () => {
    const admin = { id: 'a', rol: 'ADMINISTRADOR_EMPRESA', empresaId: 'e' } as UsuarioSesion;
    const servicio = new VigenciaService({} as PrismaService);
    for (const meses of [0, -1, 121, 1.5, NaN])
      await expect(servicio.impacto(admin, 'c', meses)).rejects.toThrow(BadRequestException);
  });
});
