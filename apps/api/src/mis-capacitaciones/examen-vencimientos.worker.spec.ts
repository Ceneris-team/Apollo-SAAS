import { CierreCursoService } from './cierre-curso.service';
import { ExamenVencimientosWorker } from './examen-vencimientos.worker';
import { PrismaService } from '../prisma/prisma.service';

test('cierra exámenes vencidos en el contexto de su empresa y usa solo el progreso guardado', async () => {
  const ahora = new Date('2026-12-17T15:00:00.000Z');
  const seccion = '00000000-0000-4000-8000-000000000001';
  const consulta = jest.fn().mockResolvedValue([
    {
      id: 'avance',
      usuarioId: 'trabajador',
      capacitacionId: 'curso',
      reiniciadoEn: null,
      puntoGuardado: { version: '2:7', completadas: [seccion], respuestas: {}, posiciones: {} },
      capacitacion: { empresaId: 'empresa', versionCapsulas: 2, versionPreguntas: 7, capsulas: [] },
    },
  ]);
  const contexto = jest.fn((_empresa, _plataforma, accion: () => Promise<unknown>) => accion());
  const finalizar = jest.fn().mockResolvedValue({ vencido: true });
  const worker = new ExamenVencimientosWorker(
    {
      withTenantContext: contexto,
      avanceCapacitacion: { findMany: consulta },
    } as unknown as PrismaService,
    { finalizar } as unknown as CierreCursoService,
  );
  await worker.tick(ahora);
  expect(consulta).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        completadoEn: null,
        examenVenceEn: { lte: ahora },
      }),
    }),
  );
  expect(contexto).toHaveBeenNthCalledWith(1, null, true, expect.any(Function));
  expect(contexto).toHaveBeenNthCalledWith(2, 'empresa', false, expect.any(Function));
  expect(finalizar).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'trabajador', empresaId: 'empresa', rol: 'TRABAJADOR' }),
    'curso',
    { version: '2:7', intento: undefined, secciones: [seccion], respuestas: {} },
    true,
  );
});
