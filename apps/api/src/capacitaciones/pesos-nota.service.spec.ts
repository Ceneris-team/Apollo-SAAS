import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { PesosNotaService } from './pesos-nota.service';

const admin = {
  id: 'admin',
  rol: 'ADMINISTRADOR_EMPRESA' as const,
  empresaId: 'empresa',
  email: null,
  usuario: 'admin',
};
const supervisor = { ...admin, id: 'super', rol: 'SUPERVISOR' as const, usuario: 'super' };

function preparar(estado = 'DRAFT') {
  const curso = {
    id: 'curso',
    titulo: 'Uso de EPP',
    estado,
    notaMinima: 11,
    pesosNota: null as unknown,
    redondeoNota: 'DOS_DECIMALES',
    capsulas: [{ id: 'v1', tipo: 'VIDEO', titulo: 'Video 1', revisionesJuego: [] }],
    preguntas: [{ capsulaId: 'v1' }, { capsulaId: null }],
  };
  const update = jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
    ...curso,
    ...data,
    pesosNota: data.pesosNota && typeof data.pesosNota === 'object' ? data.pesosNota : null,
  }));
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    capacitacion: { findFirst: jest.fn().mockResolvedValue(curso), update },
  };
  const db = {
    ...tx,
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  return { servicio: new PesosNotaService(db), tx, update };
}

describe('HU-52: configurar los pesos de la nota', () => {
  test('lista las actividades calificables con la nota mínima y el redondeo', async () => {
    const { servicio } = preparar();
    await expect(servicio.consultar(admin, 'curso')).resolves.toEqual(
      expect.objectContaining({
        notaMinima: 11,
        redondeo: 'DOS_DECIMALES',
        pesos: null,
        error: null,
        capacitacion: expect.objectContaining({ editable: true }),
        actividades: [
          { id: 'v1', tipo: 'VIDEO', titulo: 'Video 1', elementos: 1 },
          { id: 'EVALUACION', tipo: 'EVALUACION', titulo: 'Evaluación final', elementos: 1 },
        ],
      }),
    );
  });

  test('DEF-5010: la evaluación cuenta las preguntas por intento, no todo el banco', async () => {
    const { servicio, tx } = preparar();
    const curso = await tx.capacitacion.findFirst();
    tx.capacitacion.findFirst.mockResolvedValue({
      ...curso,
      preguntasEvaluacion: 5,
      preguntas: [
        { capsulaId: 'v1' },
        { capsulaId: 'v1' },
        ...Array.from({ length: 10 }, () => ({ capsulaId: null })),
      ],
    });
    const respuesta = await servicio.consultar(admin, 'curso');
    expect(respuesta.actividades.map(({ id, elementos }) => [id, elementos])).toEqual([
      ['v1', 2],
      ['EVALUACION', 5],
    ]);
  });

  test('CA1: no guarda si la suma no es 100 % e indica la diferencia', async () => {
    const { servicio, update } = preparar();
    await expect(
      servicio.guardar(admin, 'curso', {
        pesos: { v1: 40, EVALUACION: 50 },
        redondeo: 'DOS_DECIMALES',
      }),
    ).rejects.toThrow(new BadRequestException('Los pesos deben sumar 100 %. Faltan 10 %.'));
    expect(update).not.toHaveBeenCalled();
  });

  test('el supervisor guarda pesos que suman 100 % en su capacitación', async () => {
    const { servicio, tx, update } = preparar();
    await expect(
      servicio.guardar(supervisor, 'curso', {
        pesos: { v1: 40, EVALUACION: 60 },
        redondeo: 'ENTERO_MEDIO_ARRIBA',
      }),
    ).resolves.toEqual(expect.objectContaining({ pesos: { v1: 40, EVALUACION: 60 } }));
    expect(tx.capacitacion.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'curso', empresaId: 'empresa', creadoPorId: 'super' },
      }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { pesosNota: { v1: 40, EVALUACION: 60 }, redondeoNota: 'ENTERO_MEDIO_ARRIBA' },
      }),
    );
  });

  test('pesos null vuelve a la distribución equitativa', async () => {
    const { servicio, update } = preparar();
    await servicio.guardar(admin, 'curso', { pesos: null, redondeo: 'DOS_DECIMALES' });
    expect(update.mock.calls[0][0].data.pesosNota).toBe(Prisma.DbNull);
  });

  test('no cambia los pesos de una capacitación aprobada o publicada', async () => {
    for (const estado of ['APPROVED', 'PUBLISHED']) {
      const { servicio, update } = preparar(estado);
      await expect(
        servicio.guardar(admin, 'curso', {
          pesos: { v1: 40, EVALUACION: 60 },
          redondeo: 'DOS_DECIMALES',
        }),
      ).rejects.toThrow(ConflictException);
      expect(update).not.toHaveBeenCalled();
    }
  });

  // HU-12 / DEF-197: al administrador le toca cuadrar la nota del curso que el
  // supervisor le envió; al supervisor, en cambio, ya no le corresponde tocarlo.
  test('DEF-197: en revisión los pesos son del administrador, no del supervisor', async () => {
    const { servicio, update } = preparar('IN_REVIEW');
    await expect(
      servicio.guardar(admin, 'curso', {
        pesos: { v1: 40, EVALUACION: 60 },
        redondeo: 'DOS_DECIMALES',
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        capacitacion: expect.objectContaining({ estado: 'IN_REVIEW', editable: true }),
      }),
    );
    expect(update).toHaveBeenCalled();

    const supervisorEnRevision = preparar('IN_REVIEW');
    await expect(
      supervisorEnRevision.servicio.guardar(supervisor, 'curso', {
        pesos: { v1: 40, EVALUACION: 60 },
        redondeo: 'DOS_DECIMALES',
      }),
    ).rejects.toThrow(ConflictException);
    expect(supervisorEnRevision.update).not.toHaveBeenCalled();
  });

  test('DEF-197: la consulta marca editable según el rol', async () => {
    const enRevision = preparar('IN_REVIEW');
    await expect(enRevision.servicio.consultar(admin, 'curso')).resolves.toEqual(
      expect.objectContaining({ capacitacion: expect.objectContaining({ editable: true }) }),
    );
    const paraSupervisor = preparar('IN_REVIEW');
    await expect(paraSupervisor.servicio.consultar(supervisor, 'curso')).resolves.toEqual(
      expect.objectContaining({ capacitacion: expect.objectContaining({ editable: false }) }),
    );
  });
});
