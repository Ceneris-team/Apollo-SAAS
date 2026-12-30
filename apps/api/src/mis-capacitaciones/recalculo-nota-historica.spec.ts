import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { CierreCursoService } from './cierre-curso.service';

const admin: UsuarioSesion = {
  id: 'admin',
  usuario: 'admin',
  email: null,
  rol: 'ADMINISTRADOR_EMPRESA',
  empresaId: 'empresa',
};
const datos = (aciertos: boolean[], mejorNotaAnterior = 0) => ({
  algoritmo: 1,
  mejorNotaAnterior,
  aportes: [{ aciertos }],
  notaRegistrada: mejorNotaAnterior,
});

describe('verificación de notas históricas', () => {
  const tx = {
    $executeRaw: jest.fn(),
    avanceCapacitacion: { findFirst: jest.fn() },
    eventoAprendizaje: { findFirst: jest.fn(), findMany: jest.fn() },
  };
  const servicio = new CierreCursoService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);

  beforeEach(() => jest.resetAllMocks());

  it('conserva la nota sin evento y no afirma que coincide', async () => {
    tx.avanceCapacitacion.findFirst.mockResolvedValue({ mejorNota: 15 });
    tx.eventoAprendizaje.findFirst.mockResolvedValue(null);
    await expect(servicio.recalcularNota(admin, 'curso', 'trabajador')).resolves.toMatchObject({
      notaRegistrada: 15,
      notaRecalculada: null,
      coincide: null,
      evento: null,
      estadoVerificacion: 'SIN_EVENTO_CALIFICACION',
    });
  });

  it('distingue un avance sin nota', async () => {
    tx.avanceCapacitacion.findFirst.mockResolvedValue({ mejorNota: null });
    tx.eventoAprendizaje.findFirst.mockResolvedValue(null);
    await expect(servicio.recalcularNota(admin, 'curso', 'trabajador')).resolves.toMatchObject({
      notaRegistrada: null,
      estadoVerificacion: 'SIN_NOTA',
    });
  });

  it('no atribuye al evento una mejor nota anterior sin evidencia', async () => {
    const evento = {
      id: 'evento',
      ocurridoEn: new Date('2026-12-17T00:00:00Z'),
      datos: datos([false], 15),
    };
    tx.avanceCapacitacion.findFirst.mockResolvedValue({ mejorNota: 15 });
    tx.eventoAprendizaje.findFirst.mockResolvedValue(evento);
    tx.eventoAprendizaje.findMany.mockResolvedValue([{ datos: evento.datos }]);
    await expect(servicio.recalcularNota(admin, 'curso', 'trabajador')).resolves.toMatchObject({
      notaRegistrada: 15,
      notaRecalculada: 15,
      coincide: true,
      estadoVerificacion: 'SIN_EVENTO_CALIFICACION',
    });
  });

  it('identifica evidencia del intento que obtuvo la mejor nota', async () => {
    const evento = {
      id: 'evento',
      ocurridoEn: new Date('2026-12-17T00:00:00Z'),
      datos: datos([true], 0),
    };
    tx.avanceCapacitacion.findFirst.mockResolvedValue({ mejorNota: 20 });
    tx.eventoAprendizaje.findFirst.mockResolvedValue(evento);
    tx.eventoAprendizaje.findMany.mockResolvedValue([{ datos: evento.datos }]);
    await expect(servicio.recalcularNota(admin, 'curso', 'trabajador')).resolves.toMatchObject({
      notaRegistrada: 20,
      notaRecalculada: 20,
      coincide: true,
      estadoVerificacion: 'EVENTO_DISPONIBLE',
    });
  });
});
