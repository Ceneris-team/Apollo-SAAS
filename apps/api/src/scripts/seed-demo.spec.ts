import type { Prisma } from '../generated/prisma/client';
import { cursosDemo, limpiarCursoDemo } from './seed-demo';

describe('HT-28: lotes de demostración', () => {
  it('mantiene los dos IDs y títulos de la demo original', () => {
    const cursos = cursosDemo();
    expect(cursos.map((c) => c.id)).toEqual([
      '34ad882a-67e1-4e50-9407-000000000020',
      '34ad882a-67e1-4e50-9407-000000000021',
    ]);
  });

  it('duplica sin modificar los cursos originales y es idempotente por lote', () => {
    const original = cursosDemo();
    const primera = cursosDemo('qa-r2');
    const segunda = cursosDemo('qa-r3');
    expect(cursosDemo('qa-r2')).toEqual(primera);
    expect(new Set([...original, ...primera, ...segunda].map((c) => c.id)).size).toBe(6);
    expect(primera.every((c) => c.ficha.titulo.endsWith('[qa-r2]'))).toBe(true);
    expect(primera.map((c) => c.recorrido)).toEqual(original.map((c) => c.recorrido));
    expect(
      primera.every((c) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(c.id),
      ),
    ).toBe(true);
  });

  it.each(['', 'QA 2', '../dev', 'a'.repeat(41)])('rechaza un lote inválido (%s)', (lote) => {
    expect(() => cursosDemo(lote)).toThrow(/El lote/);
  });

  it('DEF-5019: borra sesiones e intentos antes de las cápsulas y protege aprobaciones previas', async () => {
    const orden: string[] = [];
    const nombres = [
      'sesionJuegoTemporizado',
      'intentoJuego',
      'avanceCapsula',
      'avanceCapacitacion',
      'asignacionTrabajador',
      'asignacionCapacitacion',
      'pregunta',
      'capsula',
    ];
    const tx = Object.fromEntries(
      nombres.map((nombre) => [
        nombre,
        {
          deleteMany: jest.fn().mockImplementation(async () => {
            orden.push(nombre);
            return { count: 1 };
          }),
        },
      ]),
    );
    const capacitacionId = cursosDemo()[0].id;
    const empresaId = '34ad882a-67e1-4e50-9407-000000000001';
    await limpiarCursoDemo(tx as unknown as Prisma.TransactionClient, capacitacionId);
    expect(orden).toEqual(nombres);
    expect(tx.sesionJuegoTemporizado.deleteMany).toHaveBeenCalledWith({
      where: { empresaId, revision: { capsula: { empresaId, capacitacionId } } },
    });
    expect(tx.avanceCapacitacion.deleteMany).toHaveBeenCalledWith({
      where: {
        capacitacionId,
        capacitacion: { empresaId },
        certificadoCodigo: null,
        aprobadoEn: null,
        certificadoGanadoEn: null,
        certificadosAnteriores: { none: {} },
      },
    });
  });
});
