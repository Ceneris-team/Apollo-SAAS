import {
  barajar,
  examenVencido,
  examenVigente,
  preguntasAnteriores,
  sortearExamen,
} from './examen-final';

test('el plazo del examen vence exactamente en el instante establecido por el servidor', () => {
  const examen = { intento: null, version: 1, preguntas: [], venceEn: '2026-12-17T15:00:00.000Z' };
  expect(examenVencido(examen, new Date('2026-12-17T14:59:59.999Z'))).toBe(false);
  expect(examenVencido(examen, new Date('2026-12-17T15:00:00.000Z'))).toBe(true);
  expect(examenVencido({ ...examen, venceEn: null }, new Date('2026-12-18T00:00:00.000Z'))).toBe(
    false,
  );
  expect(examenVencido(null, new Date())).toBe(false);
  expect(examenVigente(examen, null, 1)).toEqual(examen);
});

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const banco = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: uuid(i + 1),
    tipo: 'OPCION_UNICA',
    opciones: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  }));
/** Azar determinista: siempre elige el primer índice (invierte el orden). */
const primero = () => 0;
/** Azar determinista: nunca mueve nada (deja el orden original). */
const quieto = (max: number) => max - 1;

test('barajar no modifica la lista original y conserva sus elementos', () => {
  const lista = [1, 2, 3, 4];
  const resultado = barajar(lista);
  expect(lista).toEqual([1, 2, 3, 4]);
  expect([...resultado].sort()).toEqual([1, 2, 3, 4]);
});

test('CA1: sortea la cantidad configurada del banco, o todas si no hay cantidad', () => {
  const preguntas = banco(10);
  const ids = new Set(preguntas.map(({ id }) => id));
  const examen = sortearExamen(preguntas, 4, []);
  expect(examen).toHaveLength(4);
  expect(new Set(examen.map(({ id }) => id)).size).toBe(4);
  expect(examen.every(({ id }) => ids.has(id))).toBe(true);
  expect(sortearExamen(preguntas, null, [])).toHaveLength(10);
  // Pedir más de las que hay entrega todas.
  expect(sortearExamen(preguntas, 50, [])).toHaveLength(10);
});

test('CA2: si el banco alcanza, ninguna pregunta se repite respecto al intento anterior', () => {
  const preguntas = banco(10);
  for (let vez = 0; vez < 50; vez++) {
    const anterior = sortearExamen(preguntas, 5, []).map(({ id }) => id);
    const nuevo = sortearExamen(preguntas, 5, anterior).map(({ id }) => id);
    expect(nuevo.some((id) => anterior.includes(id))).toBe(false);
  }
});

test('CA2: si el banco no alcanza, usa primero las nuevas y cambia el orden', () => {
  const preguntas = banco(6);
  const anterior = preguntas.slice(0, 5).map(({ id }) => id);
  const nuevo = sortearExamen(preguntas, 5, anterior).map(({ id }) => id);
  expect(nuevo).toContain(uuid(6));
  expect(nuevo).toHaveLength(5);
});

test('CA2: con todo el banco nunca repite el mismo orden del intento anterior', () => {
  const preguntas = banco(3);
  const anterior = preguntas.map(({ id }) => id);
  // Un azar que dejaría el mismo orden: se rota para que cambie.
  const nuevo = sortearExamen(preguntas, null, anterior, quieto).map(({ id }) => id);
  expect(nuevo).not.toEqual(anterior);
  expect([...nuevo].sort()).toEqual([...anterior].sort());
});

test('baraja las opciones, salvo en verdadero o falso', () => {
  const [unica, vf] = sortearExamen(
    [
      { id: uuid(1), tipo: 'OPCION_UNICA', opciones: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
      { id: uuid(2), tipo: 'VERDADERO_FALSO', opciones: [{ id: 'v' }, { id: 'f' }] },
    ],
    null,
    [],
    primero,
  ).sort((x, y) => x.id.localeCompare(y.id));
  expect(unica.opciones).not.toEqual(['a', 'b', 'c']);
  expect([...unica.opciones].sort()).toEqual(['a', 'b', 'c']);
  expect(vf.opciones).toEqual(['v', 'f']);
});

test('el examen guardado solo vale para el mismo intento y la misma versión del banco', () => {
  const intento = new Date('2026-12-15T10:00:00.000Z');
  const examen = {
    intento: intento.toISOString(),
    version: 3,
    preguntas: [{ id: uuid(1), opciones: ['a', 'b'] }],
  };
  expect(examenVigente(examen, intento, 3)).toEqual(examen);
  expect(examenVigente(examen, new Date('2026-12-16T10:00:00.000Z'), 3)).toBeNull();
  expect(examenVigente(examen, intento, 4)).toBeNull();
  expect(examenVigente({ ...examen, intento: null }, null, 3)).not.toBeNull();
  expect(examenVigente({ ...examen, intento: null }, intento, 3)).toBeNull();
  expect(examenVigente('basura', intento, 3)).toBeNull();
});

test('lee las preguntas del intento anterior y descarta lo que no es válido', () => {
  expect(preguntasAnteriores([uuid(1)])).toEqual([uuid(1)]);
  expect(preguntasAnteriores(null)).toEqual([]);
  expect(preguntasAnteriores({ x: 1 })).toEqual([]);
});
