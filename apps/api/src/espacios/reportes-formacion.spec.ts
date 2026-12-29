import { consultaFormacion, filaFormacion, type FilaFormacionBD } from './reportes-formacion';

const hoy = '2026-12-17';
const sinAvance: FilaFormacionBD = {
  id: 'usuario:curso',
  trabajador: 'Ana',
  sede: 'Arequipa',
  area: 'SST',
  capacitacion: 'EPP',
  tieneAvance: false,
  capsulasCompletadas: 0,
  mejorNota: null,
  intentosUsados: 0,
  iniciadoEn: null,
  notaMinima: 14,
  intentos: 3,
  totalCapsulas: 4,
  fechaLimite: '2026-12-16',
};

test('una asignación vencida sin iniciar aparece con cero avance y sin consumir intentos', () => {
  expect(filaFormacion(sinAvance, hoy)).toMatchObject({
    estado: 'PENDIENTE',
    urgencia: 'VENCIDA',
    diasRestantes: -1,
    avance: 0,
    nota: null,
    aprobada: false,
  });
});

test('el propio día límite aún no ha vencido; las aprobadas y las que no tienen plazo no vencen', () => {
  expect(filaFormacion({ ...sinAvance, fechaLimite: hoy }, hoy).urgencia).toBe('HOY');
  expect(filaFormacion({ ...sinAvance, fechaLimite: null }, hoy).urgencia).toBeNull();
  expect(filaFormacion({ ...sinAvance, tieneAvance: true, mejorNota: 15 }, hoy)).toMatchObject({
    estado: 'APROBADA',
    urgencia: null,
    avance: 100,
  });
});

test('DEF-191: una fecha pasada antes del ingreso se oculta en el reporte', () => {
  expect(
    filaFormacion(
      { ...sinAvance, creadoEn: '2026-12-21', fechaLimite: '2026-12-10' },
      '2026-12-21',
    ),
  ).toMatchObject({ fechaLimite: null, diasRestantes: null, urgencia: null });
});

test('un curso iniciado conserva la nota y su avance aunque venza el plazo', () => {
  expect(
    filaFormacion(
      { ...sinAvance, tieneAvance: true, capsulasCompletadas: 3, intentosUsados: 1, mejorNota: 8 },
      hoy,
    ),
  ).toMatchObject({
    estado: 'EN_CURSO',
    urgencia: 'VENCIDA',
    avance: 75,
    nota: 8,
  });
});

test('un trabajador que completó, desaprobó y agotó los intentos figura como desaprobado', () => {
  expect(
    filaFormacion(
      {
        ...sinAvance,
        tieneAvance: true,
        capsulasCompletadas: 4,
        mejorNota: 12,
        intentosUsados: 3,
      },
      hoy,
    ),
  ).toMatchObject({ estado: 'DESAPROBADA', aprobada: false, avance: 100 });
});

test('la consulta pagina los pares únicos, da prioridad a la fecha del puesto y conserva los históricos', () => {
  const sql = consultaFormacion({ empresaId: 'empresa', sedeId: 'sede' }, hoy, 2, 25, true);
  expect(sql.sql).toContain('COALESCE(p.fecha_limite, c.fecha_limite)');
  expect(sql.sql).toContain('t.creado_en');
  expect(sql.sql).toContain("t.creado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima'");
  expect(sql.sql).toContain(
    "TO_CHAR((f.creado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima')::date",
  );
  expect(sql.sql).toContain('BOOL_OR(vigente)');
  expect(sql.sql).toContain('GROUP BY usuario_id, capacitacion_id');
  expect(sql.sql).toContain('WHERE f.fecha_limite <');
  expect(sql.values.slice(-2)).toEqual([26, 25]);
});
