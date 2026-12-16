import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { CertificadosConfiguracionController } from './certificados-configuracion.controller';
import { CertificadosConfiguracionService } from './certificados-configuracion.service';

const sesion: UsuarioSesion = {
  id: randomUUID(),
  empresaId: randomUUID(),
  usuario: 'admin.demo',
  email: null,
  rol: 'ADMINISTRADOR_EMPRESA',
};

test('rechaza la tercera firma por el endpoint y en el servicio', async () => {
  const transaccion = jest.fn();
  const servicio = new CertificadosConfiguracionService({
    $transaction: transaccion,
  } as unknown as PrismaService);
  const controller = new CertificadosConfiguracionController(servicio);
  const curso = randomUUID();
  const datos = { fechaLimite: null, firmaIds: [randomUUID(), randomUUID(), randomUUID()] };

  expect(() => controller.guardarConfiguracion(sesion, curso, undefined, datos)).toThrow(
    BadRequestException,
  );
  await expect(servicio.guardarConfiguracion(sesion, curso, undefined, datos)).rejects.toThrow(
    'hasta 2 firmas',
  );
  expect(transaccion).not.toHaveBeenCalled();
});

test('guarda dos firmas reutilizables de la empresa en el orden elegido', async () => {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ fechaLimite: null }]),
    firmaCertificado: {
      findMany: jest.fn().mockResolvedValue([{ cargo: 'Gerencia' }, { cargo: 'Dirección' }]),
    },
    capacitacion: { update: jest.fn() },
    firmaCapacitacion: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  const servicio = new CertificadosConfiguracionService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const curso = randomUUID();
  const datos = { fechaLimite: null, firmaIds: [randomUUID(), randomUUID()] };

  await expect(servicio.guardarConfiguracion(sesion, curso, undefined, datos)).resolves.toEqual(
    datos,
  );
  expect(tx.firmaCertificado.findMany).toHaveBeenCalledWith({
    where: { empresaId: sesion.empresaId, id: { in: datos.firmaIds }, imagen: { not: null } },
    select: { cargo: true },
  });
  expect(tx.firmaCapacitacion.createMany).toHaveBeenCalledWith({
    data: datos.firmaIds.map((firmaId, i) => ({
      empresaId: sesion.empresaId,
      capacitacionId: curso,
      firmaId,
      orden: i + 1,
    })),
  });
});
