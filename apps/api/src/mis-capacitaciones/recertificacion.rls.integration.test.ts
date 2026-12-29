import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { versionConsentimiento } from '../auth/consentimiento-biometrico';
import type { UsuarioSesion } from '../auth/decoradores';
import { VigenciaService } from '../capacitaciones/vigencia.service';
import { consultaFormacion, type FilaFormacionBD } from '../espacios/reportes-formacion';
import { historialCapacitaciones } from '../espacios/historial-capacitaciones';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { VerificacionIdentidadService } from '../verificacion-identidad/verificacion-identidad.service';
import { AvanceCursoService } from './avance-curso.service';
import { CierreCursoService } from './cierre-curso.service';
import { MisCapacitacionesService } from './mis-capacitaciones.service';
import { RecertificacionWorker } from './recertificacion.worker';

/** HU-77 contra PostgreSQL, con el rol restringido de la API (RLS activa). */
describe('HU-77: vigencia y recertificación (PostgreSQL)', () => {
  jest.setTimeout(60_000);
  let db: PrismaService;
  let worker: RecertificacionWorker;
  let vigencia: VigenciaService;
  let anteriorUrl: string | undefined;

  beforeAll(() => {
    const url = process.env.RLS_TEST_DATABASE_URL;
    if (!url) throw new Error('RLS_TEST_DATABASE_URL is required for this integration test.');
    anteriorUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    worker = new RecertificacionWorker(db);
    vigencia = new VigenciaService(db);
  });
  afterAll(async () => {
    await db?.$disconnect();
    if (anteriorUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = anteriorUrl;
  });

  const plataforma = <T>(accion: () => Promise<T>) => db.withTenantContext(null, true, accion);
  const ahora = new Date('2026-12-29T15:00:00Z');
  const hace = (iso: string) => new Date(iso);
  const VENCIDA = hace('2025-03-10T15:00:00Z');

  type Trabajador = Awaited<ReturnType<typeof trabajador>>;

  async function empresa() {
    return plataforma(() =>
      db.$transaction(async (tx) => {
        const e = await tx.empresa.create({
          data: {
            razonSocial: 'HU-77',
            ruc: `2${String(Date.now()).slice(-6)}${String(Math.random()).slice(2, 6)}`,
            subdominio: `hu77-${randomUUID().slice(0, 8)}`,
          },
        });
        const admin = await tx.usuario.create({
          data: {
            empresaId: e.id,
            nombres: 'Ada',
            apellidos: 'Admin',
            usuario: `adm-${randomUUID().slice(0, 8)}`,
            passwordHash: 'no-se-utiliza',
            rol: 'ADMINISTRADOR_EMPRESA',
          },
        });
        const sesion: UsuarioSesion = {
          id: admin.id,
          empresaId: e.id,
          rol: 'ADMINISTRADOR_EMPRESA',
          email: null,
          usuario: admin.usuario,
        };
        return { id: e.id, admin: sesion };
      }),
    );
  }

  /** Curso publicado con una pantalla y una pregunta en la evaluación final. */
  async function curso(e: { id: string; admin: UsuarioSesion }, extra: object = {}) {
    return plataforma(() =>
      db.$transaction(async (tx) => {
        const base = { empresaId: e.id, creadoPorId: e.admin.id };
        const c = await tx.capacitacion.create({
          data: {
            ...base,
            titulo: 'Trabajo en altura',
            descripcion: 'HU-77',
            categoria: 'SST',
            duracionMinutos: 5,
            intentos: 2,
            estado: 'PUBLISHED',
            ...extra,
          },
        });
        const capsula = await tx.capsula.create({
          data: {
            ...base,
            capacitacionId: c.id,
            tipo: 'DIAPOSITIVAS',
            titulo: 'Pantalla',
            orden: 1,
            contenido: { texto: 'Usa el arnés.' },
          },
        });
        const pregunta = await tx.pregunta.create({
          data: {
            ...base,
            capacitacionId: c.id,
            tipo: 'OPCION_UNICA',
            enunciado: '¿Qué usas?',
            opciones: [
              { id: 'a', texto: 'Arnés', correcta: true },
              { id: 'b', texto: 'Nada', correcta: false },
            ],
            explicacion: 'Arnés',
            orden: 1,
          },
        });
        return { id: c.id, capsulaId: capsula.id, preguntaId: pregunta.id };
      }),
    );
  }

  /** Trabajador asignado directamente y, si se indica, con el curso aprobado. */
  async function trabajador(
    e: { id: string },
    cursoId: string,
    op: {
      aprobadoEn?: Date | null;
      activo?: boolean;
      asignado?: boolean;
      certificado?: boolean;
    } = {},
  ) {
    const { aprobadoEn = VENCIDA, activo = true, asignado = true, certificado = true } = op;
    return plataforma(() =>
      db.$transaction(async (tx) => {
        const u = await tx.usuario.create({
          data: {
            empresaId: e.id,
            nombres: 'Ana',
            apellidos: 'Quispe',
            usuario: `tra-${randomUUID().slice(0, 8)}`,
            tipoDocumento: 'DNI',
            numeroDocumento: String(Math.random()).slice(2, 10),
            passwordHash: 'no-se-utiliza',
            rol: 'TRABAJADOR',
            activo,
          },
        });
        // asignaciones_trabajador no admite el contexto de plataforma.
        await enEmpresa(tx, e.id);
        if (asignado)
          await tx.asignacionTrabajador.create({
            data: { empresaId: e.id, capacitacionId: cursoId, usuarioId: u.id },
          });
        let codigo: string | null = null;
        if (aprobadoEn && certificado)
          ({ codigo } = await tx.certificado.create({
            data: {
              codigo: randomUUID(),
              empresaId: e.id,
              usuarioId: u.id,
              capacitacionId: cursoId,
              nombreCompleto: 'Ana Quispe',
              capacitacionTitulo: 'Trabajo en altura',
              nota: 17,
              aprobadoEn,
              empresaRazonSocial: 'HU-77',
              estadoPdf: 'GENERADO',
              pdfClave: 'x.pdf',
              pdfSha256: 'a'.repeat(64),
              pdfGeneradoEn: aprobadoEn,
            },
          }));
        if (aprobadoEn) {
          await tx.avanceCapacitacion.create({
            data: {
              usuarioId: u.id,
              capacitacionId: cursoId,
              capsulasCompletadas: 1,
              mejorNota: 17,
              intentosUsados: 1,
              iniciadoEn: aprobadoEn,
              completadoEn: aprobadoEn,
              aprobadoEn,
              certificadoCodigo: codigo,
            },
          });
          await tx.eventoAprendizaje.create({
            data: {
              empresaId: e.id,
              usuarioId: u.id,
              capacitacionId: cursoId,
              tipo: 'CURSO_CALIFICADO',
              ocurridoEn: aprobadoEn,
              datos: { nota: 17 },
            },
          });
        }
        const sesion: UsuarioSesion = {
          id: u.id,
          empresaId: e.id,
          rol: 'TRABAJADOR',
          email: null,
          usuario: u.usuario,
        };
        return { id: u.id, codigo, sesion };
      }),
    );
  }

  async function enEmpresa(tx: Prisma.TransactionClient, id: string) {
    await tx.$executeRaw`SELECT set_config('app.empresa_id', ${id}, true)`;
  }

  const enCurso = <T>(empresaId: string, accion: () => Promise<T>) =>
    db.withTenantContext(empresaId, false, accion);
  const recerts = (empresaId: string, usuarioId?: string) =>
    enCurso(empresaId, () =>
      db.recertificacion.findMany({ where: { usuarioId }, orderBy: { aprobadoEn: 'asc' } }),
    );
  const avance = (empresaId: string, usuarioId: string) =>
    enCurso(empresaId, () => db.avanceCapacitacion.findFirstOrThrow({ where: { usuarioId } }));
  const lista = (t: Trabajador, dia = ahora) =>
    enCurso(t.sesion.empresaId!, () => new MisCapacitacionesService(db).listar(t.sesion, dia));
  const estado = async (codigo: string) =>
    (await new CierreCursoService(db).verificar(codigo)).estado;

  /** Recorre la pantalla y rinde la evaluación final como lo hace la web. */
  async function rendir(t: Trabajador, c: Awaited<ReturnType<typeof curso>>, opcion: 'a' | 'b') {
    const cierre = new CierreCursoService(db);
    return enCurso(t.sesion.empresaId!, async () => {
      const abierto = await new MisCapacitacionesService(db).capsulas(t.sesion, c.id);
      const version = abierto.versionRecorrido!;
      const { intento } = abierto;
      await new AvanceCursoService(db).guardar(t.sesion, c.id, {
        version,
        intento,
        completadas: [c.capsulaId],
        respuestas: {},
        posiciones: {},
      });
      const examen = await cierre.abrirExamen(t.sesion, c.id);
      expect(examen.preguntas.map(({ id }) => id)).toEqual([c.preguntaId]);
      return cierre.finalizar(t.sesion, c.id, {
        version,
        intento,
        secciones: [c.capsulaId],
        respuestas: { [c.preguntaId]: [opcion] },
      });
    });
  }

  async function verificarIdentidad(t: Trabajador, admin: UsuarioSesion) {
    const envio = await enCurso(admin.empresaId!, () =>
      db.$transaction(async (tx) => {
        const base = {
          empresaId: admin.empresaId!,
          usuarioId: t.id,
          version: versionConsentimiento,
        };
        await tx.consentimientoBiometrico.create({ data: { ...base, texto: 'Prueba' } });
        const { versionDatosIdentidad } = await tx.usuario.findUniqueOrThrow({
          where: { id: t.id },
        });
        return tx.envioIdentidad.create({
          data: {
            ...base,
            versionDatos: versionDatosIdentidad,
            anverso: new Uint8Array([1]),
            reverso: new Uint8Array([2]),
            selfie: new Uint8Array([3]),
            estado: 'PENDIENTE',
          },
          select: { usuarioId: true, version: true, enviadoEn: true },
        });
      }),
    );
    await enCurso(admin.empresaId!, () =>
      new VerificacionIdentidadService(db).registrar(admin, envio, { estado: 'APROBADA' }),
    );
  }

  it('CA-1 y CA-1b: guarda, consulta y exige confirmar a quienes vencen de inmediato', async () => {
    const e = await empresa();
    const c = await curso(e);
    await trabajador(e, c.id);
    await trabajador(e, c.id, { aprobadoEn: hace('2026-12-01T15:00:00Z') });
    await enCurso(e.id, async () => {
      for (const meses of [120, 1, 12]) {
        const { trabajadoresVencidos } = await vigencia.impacto(e.admin, c.id, meses, ahora);
        expect([meses, trabajadoresVencidos]).toEqual([meses, meses === 120 ? 0 : 1]);
        await vigencia.guardar(e.admin, c.id, meses, trabajadoresVencidos, ahora);
        expect(await vigencia.consultar(e.admin, c.id)).toEqual({ vigenciaMeses: meses });
      }
      // Sin confirmar o con un número que ya cambió, no se guarda nada.
      for (const confirmados of [undefined, 0, 2])
        await expect(vigencia.guardar(e.admin, c.id, 6, confirmados, ahora)).rejects.toThrow(
          ConflictException,
        );
      expect(await vigencia.consultar(e.admin, c.id)).toEqual({ vigenciaMeses: 12 });
      await vigencia.guardar(e.admin, c.id, null, undefined, ahora);
      expect(await vigencia.consultar(e.admin, c.id)).toEqual({ vigenciaMeses: null });
    });
  });

  it('CA-2a: genera el día del vencimiento en Perú y no el anterior', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 1 });
    // 31 de enero, 23:30 en Lima (1 de febrero en UTC).
    const t = await trabajador(e, c.id, { aprobadoEn: hace('2027-02-01T04:30:00Z') });
    expect(await worker.procesarEmpresa(e.id, hace('2027-02-28T04:59:00Z'))).toBe(0);
    expect(await recerts(e.id)).toHaveLength(0);
    expect(await worker.procesarEmpresa(e.id, hace('2027-02-28T05:00:00Z'))).toBe(1);
    const [r] = await recerts(e.id);
    expect(r.vencioEn.toISOString().slice(0, 10)).toBe('2027-02-28');
    const { capacitaciones, resumen } = await lista(t, hace('2027-02-28T05:00:00Z'));
    expect(resumen.pendientes).toBe(1);
    expect(capacitaciones[0]).toMatchObject({
      estado: 'PENDIENTE',
      obligatoria: true,
      certificadoCodigo: t.codigo,
      recertificacion: { vencioEn: '2027-02-28' },
      nota: { mejor: null, intentosUsados: 0, intentosRestantes: 2 },
      constancia: { nota: 17 },
    });
  });

  it('CA-2a: recupera los días en que el proceso no corrió', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    await trabajador(e, c.id, { aprobadoEn: hace('2020-01-10T15:00:00Z') });
    expect(await worker.tick(ahora)).toBeGreaterThanOrEqual(1);
    expect(await recerts(e.id)).toHaveLength(1);
  });

  it('CA-2b: no reasigna a quien no corresponde y lo evalúa cuando vuelve a corresponder', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    const sinVigencia = await curso(e);
    const retirado = await curso(e, { vigenciaMeses: 12, estado: 'IN_REVIEW' });
    const inactivo = await trabajador(e, c.id, { activo: false });
    const sinAsignar = await trabajador(e, c.id, { asignado: false });
    await trabajador(e, c.id, { aprobadoEn: null });
    await trabajador(e, sinVigencia.id);
    await trabajador(e, retirado.id);
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(0);

    await enCurso(e.id, async () => {
      await db.usuario.update({ where: { id: inactivo.id }, data: { activo: true } });
      await db.asignacionTrabajador.create({
        data: { empresaId: e.id, capacitacionId: c.id, usuarioId: sinAsignar.id },
      });
      await db.capacitacion.update({ where: { id: retirado.id }, data: { estado: 'PUBLISHED' } });
    });
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(3);
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(0);
  });

  it('CA-2b: por puesto, solo cuenta el puesto actual; al cambiar conserva lo aprobado', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    const t = await trabajador(e, c.id, { asignado: false });
    const [actual, otro] = await plataforma(() =>
      db.$transaction(async (tx) => {
        const area = await tx.area.create({ data: { empresaId: e.id, nombre: 'Mina' } });
        const crear = (nombre: string) =>
          tx.puesto.create({ data: { empresaId: e.id, areaId: area.id, nombre } });
        const puestos = [await crear('Perforista'), await crear('Chofer')];
        await tx.asignacionCapacitacion.create({
          data: { capacitacionId: c.id, puestoId: puestos[0].id, asignadoPorId: e.admin.id },
        });
        await tx.usuario.update({ where: { id: t.id }, data: { puestoId: puestos[1].id } });
        return puestos;
      }),
    );
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(0);
    const mover = (puestoId: string) =>
      enCurso(e.id, () => db.usuario.update({ where: { id: t.id }, data: { puestoId } }));
    await mover(actual.id);
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(1);
    // Cambia de puesto con la recertificación pendiente: ya no debe rendirla.
    await mover(otro.id);
    const { capacitaciones, resumen } = await lista(t);
    expect(resumen).toMatchObject({ pendientes: 0, aprobadas: 1 });
    expect(capacitaciones[0]).toMatchObject({
      estado: 'APROBADA',
      historial: true,
      certificadoCodigo: t.codigo,
      nota: { mejor: 17 },
    });
    expect(capacitaciones[0].recertificacion).toBeUndefined();
  });

  it('CA-2c, CA-4a y CA-4b: desaprueba, aprueba y conserva todo lo anterior', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12, fechaLimite: hace('2026-01-31T00:00:00Z') });
    const t = await trabajador(e, c.id);
    await verificarIdentidad(t, e.admin);
    const foto = () =>
      plataforma(async () => ({
        certificado: await db.certificado.findUnique({ where: { codigo: t.codigo! } }),
        eventos: await db.eventoAprendizaje.findMany({
          where: { usuarioId: t.id, ocurridoEn: VENCIDA },
        }),
      }));
    const antes = await foto();
    const dia = new Date();
    expect(await worker.procesarEmpresa(e.id, dia)).toBe(1);
    const historico = await recerts(e.id, t.id);
    expect(historico[0]).toMatchObject({
      aprobadoEn: VENCIDA,
      nota: 17,
      intentosUsados: 1,
      certificadoCodigo: t.codigo,
      vigenciaMeses: 12,
    });
    // No hereda como «vencido» el plazo que ya había pasado.
    expect((await lista(t, dia)).capacitaciones[0]).toMatchObject({
      fechaLimite: null,
      urgencia: null,
    });

    expect(await rendir(t, c, 'b')).toMatchObject({ aprobada: false, puedeReintentar: true });
    expect(await foto()).toEqual(antes);
    await enCurso(e.id, () => new CierreCursoService(db).reintentar(t.sesion, c.id));
    const final = await rendir(t, c, 'a');
    expect(final).toMatchObject({ aprobada: true, nota: 20 });
    expect(final.codigo).toBeTruthy();
    expect(final.codigo).not.toBe(t.codigo);

    expect(await foto()).toEqual(antes);
    expect(await recerts(e.id, t.id)).toEqual(historico);
    expect(await estado(t.codigo!)).toBe('Vencido');
    expect(await estado(final.codigo!)).toBe('Vigente');
    const historial = await enCurso(e.id, () => historialCapacitaciones(db, e.id, t.id));
    expect(
      historial.capacitaciones[0].certificados.map(({ codigo, vigente, vencido }) => ({
        codigo,
        vigente,
        vencido: !!vencido,
      })),
    ).toEqual([
      { codigo: final.codigo, vigente: true, vencido: false },
      { codigo: t.codigo, vigente: false, vencido: true },
    ]);
    expect(historial.capacitaciones[0].aprobaciones).toHaveLength(2);

    // El siguiente vencimiento parte de la aprobación nueva.
    expect(await worker.procesarEmpresa(e.id, dia)).toBe(0);
    const siguiente = new Date(dia.getTime() + 370 * 86_400_000);
    expect(await worker.procesarEmpresa(e.id, siguiente)).toBe(1);
    expect((await recerts(e.id, t.id)).map((r) => r.certificadoCodigo)).toEqual([
      t.codigo,
      final.codigo,
    ]);
  });

  it('CA-4b: el certificado retenido se emite al verificar la identidad, con la aprobación vencida', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    const t = await trabajador(e, c.id, { certificado: false });
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(1);
    expect((await lista(t)).capacitaciones[0].certificadoRetenido).toBe(true);
    await verificarIdentidad(t, e.admin);
    const [r] = await recerts(e.id, t.id);
    expect(r.certificadoCodigo).toBeTruthy();
    const cert = await plataforma(() =>
      db.certificado.findUniqueOrThrow({ where: { codigo: r.certificadoCodigo! } }),
    );
    expect(cert).toMatchObject({ nota: 17, aprobadoEn: VENCIDA });
    expect(await estado(cert.codigo)).toBe('Vencido');
  });

  it('CA-3a: repetirlo no duplica ni reinicia lo que el trabajador ya empezó', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    const t = await trabajador(e, c.id);
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(1);
    await enCurso(e.id, () =>
      db.avanceCapacitacion.updateMany({
        where: { usuarioId: t.id },
        data: { iniciadoEn: ahora, capsulasCompletadas: 1, intentosUsados: 1, mejorNota: 5 },
      }),
    );
    const antes = await avance(e.id, t.id);
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(0);
    expect(await avance(e.id, t.id)).toEqual(antes);
    expect(await recerts(e.id)).toHaveLength(1);
  });

  it('CA-3b: dos procesos a la vez dejan una sola por trabajador', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    for (let i = 0; i < 4; i += 1) await trabajador(e, c.id);
    const otro = new RecertificacionWorker(db);
    const generadas = await Promise.all([
      worker.procesarEmpresa(e.id, ahora),
      otro.procesarEmpresa(e.id, ahora),
    ]);
    expect(generadas[0] + generadas[1]).toBe(4);
    expect(await recerts(e.id)).toHaveLength(4);
    // La base también lo impide aunque fallara el candado.
    const [{ id, ...copia }] = await recerts(e.id);
    void id;
    await expect(
      enCurso(e.id, () =>
        db.recertificacion.create({ data: { ...copia, certificadoCodigo: null } }),
      ),
    ).rejects.toThrow(/Unique constraint/);
  });

  it('CA-3b: tras un fallo parcial, la siguiente ejecución completa solo lo pendiente', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    for (let i = 0; i < 3; i += 1) await trabajador(e, c.id);
    const interno = worker as unknown as { recertificar: () => Promise<boolean> };
    const fallo = jest.spyOn(interno, 'recertificar').mockRejectedValueOnce(new Error('caída'));
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(2);
    fallo.mockRestore();
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(1);
    expect(await recerts(e.id)).toHaveLength(3);
  });

  it('CA-2d: cambiar la vigencia recalcula lo futuro y conserva lo generado', async () => {
    const e = await empresa();
    const c = await curso(e);
    const vieja = await trabajador(e, c.id);
    const reciente = await trabajador(e, c.id, { aprobadoEn: hace('2026-06-10T15:00:00Z') });
    const guardar = (meses: number | null, confirmados = 0) =>
      enCurso(e.id, () => vigencia.guardar(e.admin, c.id, meses, confirmados, ahora));
    await guardar(12, 1);
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(1);
    expect(await estado(reciente.codigo!)).toBe('Vigente');
    for (const meses of [120, null, 12]) {
      await guardar(meses);
      expect(await worker.procesarEmpresa(e.id, ahora)).toBe(0);
      expect(await recerts(e.id, vieja.id)).toHaveLength(1);
      expect(await estado(vieja.codigo!)).toBe('Vencido');
    }
    await guardar(6, 1);
    expect(await worker.procesarEmpresa(e.id, ahora)).toBe(1);
    expect(await recerts(e.id, reciente.id)).toHaveLength(1);
  });

  it('CA-5a: aísla las empresas y el fallo de una no detiene a la otra', async () => {
    const [a, b] = [await empresa(), await empresa()];
    const [ca, cb] = [await curso(a, { vigenciaMeses: 12 }), await curso(b, { vigenciaMeses: 12 })];
    const [ta, tb] = [await trabajador(a, ca.id), await trabajador(b, cb.id)];
    await enCurso(a.id, async () => {
      for (const intento of [
        () => vigencia.consultar(a.admin, cb.id),
        () => vigencia.impacto(a.admin, cb.id, 12),
        () => vigencia.guardar(a.admin, cb.id, 1, 1),
      ])
        await expect(intento()).rejects.toThrow(NotFoundException);
    });
    const original = worker.procesarEmpresa.bind(worker);
    const espia = jest
      .spyOn(worker, 'procesarEmpresa')
      .mockImplementation((id, dia) =>
        id === a.id ? Promise.reject(new Error('caída')) : original(id, dia),
      );
    await worker.tick(ahora);
    espia.mockRestore();
    expect(await recerts(a.id)).toHaveLength(0);
    expect((await recerts(b.id)).map((r) => [r.empresaId, r.usuarioId])).toEqual([[b.id, tb.id]]);
    await worker.tick(ahora);
    expect((await recerts(a.id)).map((r) => r.usuarioId)).toEqual([ta.id]);
    // RLS: ni leyendo sin filtro ni escribiendo en la empresa ajena.
    const [{ id, ...ajena }] = await recerts(b.id);
    void id;
    await expect(
      enCurso(a.id, () =>
        db.recertificacion.create({
          data: { ...ajena, aprobadoEn: ahora, certificadoCodigo: null },
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('CA-5b: supervisor y trabajador no pueden consultar ni cambiar la vigencia', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    for (const rol of ['SUPERVISOR', 'TRABAJADOR'] as const) {
      const s = { ...e.admin, rol };
      await expect(vigencia.consultar(s, c.id)).rejects.toThrow(ForbiddenException);
      await expect(vigencia.guardar(s, c.id, 1)).rejects.toThrow(ForbiddenException);
    }
    expect(await enCurso(e.id, () => vigencia.consultar(e.admin, c.id))).toEqual({
      vigenciaMeses: 12,
    });
  });

  it('el historial no se edita ni se borra, y el avance no suelta un certificado sin guardarlo', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12 });
    const t = await trabajador(e, c.id);
    const soltar = () =>
      enCurso(e.id, () =>
        db.avanceCapacitacion.updateMany({
          where: { usuarioId: t.id },
          data: { certificadoCodigo: null },
        }),
      );
    await expect(soltar()).rejects.toThrow(/certificado emitido no se puede modificar/);
    await worker.procesarEmpresa(e.id, ahora);
    for (const accion of [
      () => db.recertificacion.updateMany({ data: { nota: 20 } }),
      () => db.recertificacion.updateMany({ data: { certificadoCodigo: null } }),
      () => db.recertificacion.deleteMany({}),
    ])
      await expect(enCurso(e.id, accion)).rejects.toThrow(
        /historial de recertificación no se puede/,
      );
  });

  it('REG-1: el reporte de formación muestra la recertificación una vez, pendiente y sin plazo vencido', async () => {
    const e = await empresa();
    const c = await curso(e, { vigenciaMeses: 12, fechaLimite: hace('2026-01-31T00:00:00Z') });
    await trabajador(e, c.id);
    await worker.procesarEmpresa(e.id, ahora);
    const filas = await enCurso(e.id, () =>
      db.$queryRaw<FilaFormacionBD[]>(
        consultaFormacion({ empresaId: e.id }, '2026-12-29', 1, 20, false),
      ),
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ mejorNota: null, intentosUsados: 0, fechaLimite: null });
  });
});
