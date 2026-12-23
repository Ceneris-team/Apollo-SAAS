import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { versionConsentimiento } from '../auth/consentimiento-biometrico';
import { CierreCursoService } from '../mis-capacitaciones/cierre-curso.service';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { VerificacionIdentidadService } from '../verificacion-identidad/verificacion-identidad.service';
import { emitirCertificado, firmasDelCurso, identidadVerificada } from './emision';

const imagenFirma = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAD0lEQVR4nGP4//8/AwMDAA74Av7Ji4P1AAAAAElFTkSuQmCC',
  'base64',
);
const imagenUrl = `data:image/png;base64,${imagenFirma.toString('base64')}`;

/**
 * HU-57 (APO-263): el certificado emitido no se puede modificar ni borrar, y
 * cada empresa solo ve los suyos. Corre con el rol de la API (sin BYPASSRLS).
 *
 * Como los certificados no se pueden borrar, todo ocurre dentro de una
 * transacción que se deshace al final; cada intento prohibido va en su propio
 * SAVEPOINT para que el error no invalide la transacción.
 */
describe('certificados inmutables (PostgreSQL)', () => {
  // Cada prueba crea empresa, usuario, curso y certificado en una transacción.
  jest.setTimeout(60_000);

  let prisma: PrismaService | undefined;
  let databaseUrlAnterior: string | undefined;

  beforeAll(() => {
    const databaseUrl = process.env.RLS_TEST_DATABASE_URL;
    if (!databaseUrl)
      throw new Error('RLS_TEST_DATABASE_URL is required for this integration test.');
    databaseUrlAnterior = process.env.DATABASE_URL;
    process.env.DATABASE_URL = databaseUrl;
    prisma = new PrismaService();
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    if (databaseUrlAnterior === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = databaseUrlAnterior;
  });

  class Deshacer extends Error {}

  /** Corre `prueba` como plataforma y deshace todo lo que haya escrito. */
  async function enTransaccionDeshecha(prueba: (tx: Prisma.TransactionClient) => Promise<void>) {
    try {
      await prisma!.withTenantContext(null, true, () =>
        prisma!.$transaction(
          async (tx) => {
            await prueba(tx);
            throw new Deshacer();
          },
          { timeout: 30_000 },
        ),
      );
    } catch (error) {
      // Deshacer es el final esperado; cualquier otro error es el fallo real.
      if (!(error instanceof Deshacer)) throw error;
      return;
    }
    throw new Error('La transacción de prueba no se deshizo.');
  }

  /** Ejecuta `sql` y devuelve el mensaje de error de PostgreSQL, o null si pasó. */
  async function intentar(tx: Prisma.TransactionClient, sql: string) {
    await tx.$executeRaw`SAVEPOINT intento`;
    try {
      await tx.$executeRawUnsafe(sql);
      await tx.$executeRaw`RELEASE SAVEPOINT intento`;
      return null;
    } catch (error) {
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT intento`;
      return String(error);
    }
  }

  async function sembrar(tx: Prisma.TransactionClient, letra: string) {
    const empresa = await tx.empresa.create({
      data: {
        razonSocial: `Certificados ${letra}`,
        ruc: `2${randomUUID().replace(/\D/g, '').padEnd(10, '0').slice(0, 10)}`,
        subdominio: `cert-${randomUUID().slice(0, 8)}`,
      },
    });
    const usuario = await tx.usuario.create({
      data: {
        empresaId: empresa.id,
        nombres: 'Ana',
        apellidos: `Prueba ${letra}`,
        usuario: `cert-${randomUUID().slice(0, 8)}`,
        tipoDocumento: 'DNI',
        numeroDocumento: '45678912',
        passwordHash: 'no-se-utiliza',
        rol: 'TRABAJADOR',
      },
    });
    const curso = await tx.capacitacion.create({
      data: {
        empresaId: empresa.id,
        creadoPorId: usuario.id,
        titulo: `Bloqueo ${letra}`,
        descripcion: 'Certificado de prueba',
        categoria: 'Integración',
        duracionMinutos: 1,
        intentos: 1,
      },
    });
    const certificado = await tx.certificado.create({
      data: {
        codigo: randomUUID(),
        empresaId: empresa.id,
        usuarioId: usuario.id,
        capacitacionId: curso.id,
        nombreCompleto: `Ana Prueba ${letra}`,
        tipoDocumento: 'DNI',
        numeroDocumento: '45678912',
        capacitacionTitulo: curso.titulo,
        nota: 17,
        aprobadoEn: new Date(),
        empresaRazonSocial: empresa.razonSocial,
      },
    });
    await tx.avanceCapacitacion.create({
      data: {
        usuarioId: usuario.id,
        capacitacionId: curso.id,
        mejorNota: 17,
        aprobadoEn: certificado.aprobadoEn,
        certificadoCodigo: certificado.codigo,
      },
    });
    return { empresa, usuario, curso, certificado };
  }

  it('rechaza cambiar los datos copiados, borrar o vaciar la tabla', async () => {
    await enTransaccionDeshecha(async (tx) => {
      const { certificado, usuario, curso } = await sembrar(tx, 'A');
      const id = certificado.id;
      const intentos = [
        `UPDATE certificados SET nota = 20 WHERE id = '${id}'`,
        `UPDATE certificados SET nombre_completo = 'Otro' WHERE id = '${id}'`,
        `UPDATE certificados SET numero_documento = '00000000' WHERE id = '${id}'`,
        `UPDATE certificados SET aprobado_en = now() - interval '1 year' WHERE id = '${id}'`,
        `UPDATE certificados SET firmas = '[{"nombre":"Falsa"}]' WHERE id = '${id}'`,
        `UPDATE certificados SET codigo = gen_random_uuid() WHERE id = '${id}'`,
        `DELETE FROM certificados WHERE id = '${id}'`,
      ];
      for (const sql of intentos) {
        const error = await intentar(tx, sql);
        expect([sql, error]).toEqual([sql, expect.stringContaining('certificado emitido no se')]);
      }

      // El rol de la API no tiene permiso de TRUNCATE; si lo tuviera (dueño de
      // la tabla), lo frena el trigger certificados_sin_truncar.
      expect(await intentar(tx, 'TRUNCATE certificados')).toMatch(
        /permission denied|certificado emitido no se puede eliminar/,
      );

      // El avance no puede soltar ni cambiar su certificado.
      const soltar = await intentar(
        tx,
        `UPDATE avances_capacitacion SET certificado_codigo = NULL
         WHERE usuario_id = '${usuario.id}' AND capacitacion_id = '${curso.id}'`,
      );
      expect(soltar).toContain('certificado emitido no se puede modificar');

      // Cambiar el origen no altera la copia emitida.
      await tx.usuario.update({
        where: { id: usuario.id },
        data: { nombres: 'Renombrada', numeroDocumento: '11111111' },
      });
      await tx.capacitacion.update({ where: { id: curso.id }, data: { titulo: 'Otro título' } });
      const copia = await tx.certificado.findUniqueOrThrow({ where: { id } });
      expect(copia).toMatchObject({
        nombreCompleto: 'Ana Prueba A',
        numeroDocumento: '45678912',
        capacitacionTitulo: 'Bloqueo A',
        nota: 17,
      });
    });
  });

  it('deja registrar el PDF una sola vez y luego congela el certificado', async () => {
    await enTransaccionDeshecha(async (tx) => {
      const { certificado } = await sembrar(tx, 'B');
      const id = certificado.id;

      // Sin clave ni hash no puede quedar GENERADO.
      const incompleto = await intentar(
        tx,
        `UPDATE certificados SET estado_pdf = 'GENERADO' WHERE id = '${id}'`,
      );
      expect(incompleto).toContain('certificados_pdf_generado_check');

      // Mientras está pendiente puede pasar por ERROR y reintentarse.
      await tx.certificado.update({
        where: { id },
        data: { estadoPdf: 'ERROR', pdfError: 'S3 no respondió' },
      });
      await tx.certificado.update({
        where: { id },
        data: {
          estadoPdf: 'GENERADO',
          pdfClave: `certificados/${certificado.codigo}.pdf`,
          pdfSha256: 'a'.repeat(64),
          pdfGeneradoEn: new Date(),
          pdfError: null,
        },
      });

      const despues = await intentar(
        tx,
        `UPDATE certificados SET pdf_sha256 = '${'b'.repeat(64)}' WHERE id = '${id}'`,
      );
      expect(despues).toContain('certificado emitido no se puede modificar');
    });
  });

  it('cada empresa solo ve sus certificados', async () => {
    await enTransaccionDeshecha(async (tx) => {
      const a = await sembrar(tx, 'C');
      const b = await sembrar(tx, 'D');
      await tx.$executeRaw`SELECT set_config('app.is_platform', 'false', true)`;
      await tx.$executeRaw`SELECT set_config('app.empresa_id', ${a.empresa.id}, true)`;
      const visibles = await tx.$queryRaw<{ codigo: string }[]>`
        SELECT codigo::text FROM certificados
        WHERE codigo IN (${a.certificado.codigo}::uuid, ${b.certificado.codigo}::uuid)
      `;
      expect(visibles).toEqual([{ codigo: a.certificado.codigo }]);
    });
  });

  it('las imágenes de firma no cambian ni se borran, y los firmantes sí se editan', async () => {
    await enTransaccionDeshecha(async (tx) => {
      const { empresa, usuario } = await sembrar(tx, 'E');
      const sha = 'c'.repeat(64);
      await tx.imagenFirma.create({
        data: {
          empresaId: empresa.id,
          sha256: sha,
          png: new Uint8Array([1, 2, 3]),
          ancho: 1,
          alto: 1,
        },
      });
      const firma = await tx.firmaCertificado.create({
        data: {
          empresaId: empresa.id,
          nombre: 'Firmante',
          cargo: 'Dirección',
          imagen: new Uint8Array([1, 2, 3]),
        },
      });
      await tx.firmanteCertificado.create({
        data: { empresaId: empresa.id, firmaId: firma.id, orden: 1, actualizadoPorId: usuario.id },
      });
      expect(
        await intentar(tx, `UPDATE imagenes_firma SET ancho = 2 WHERE sha256 = '${sha}'`),
      ).toContain('imagen de firma no se puede modificar');
      expect(await intentar(tx, `DELETE FROM imagenes_firma WHERE sha256 = '${sha}'`)).toContain(
        'imagen de firma no se puede modificar',
      );
      expect(
        await intentar(
          tx,
          `UPDATE firmas_certificado SET nombre = 'Otro' WHERE id = '${firma.id}'`,
        ),
      ).toBeNull();
      expect(
        await intentar(
          tx,
          `INSERT INTO firmantes_certificado (id, empresa_id, orden, firma_id, actualizado_por_id)
           VALUES (gen_random_uuid(), '${empresa.id}', 3, '${firma.id}', '${usuario.id}')`,
        ),
      ).toContain('firmantes_certificado_orden_check');
    });
  });

  it('HU-62 CA1: exige la aprobación vigente aunque exista una aprobación anterior', async () => {
    await enTransaccionDeshecha(async (tx) => {
      const a = await sembrar(tx, 'F');
      const b = await sembrar(tx, 'G');
      await tx.$executeRaw`SELECT set_config('app.is_platform', 'false', true)`;
      await tx.$executeRaw`SELECT set_config('app.empresa_id', ${a.empresa.id}, true)`;

      expect(await identidadVerificada(tx, a.empresa.id, a.usuario.id)).toBeNull();

      const anterior = { empresaId: a.empresa.id, usuarioId: a.usuario.id, version: 'anterior' };
      await tx.consentimientoBiometrico.create({
        data: { ...anterior, texto: 'Versión anterior' },
      });
      await tx.envioIdentidad.create({
        data: {
          ...anterior,
          estado: 'APROBADA',
          anverso: new Uint8Array([1]),
          reverso: new Uint8Array([2]),
          selfie: new Uint8Array([3]),
        },
      });
      expect(await identidadVerificada(tx, a.empresa.id, a.usuario.id)).toBeNull();

      await tx.consentimientoBiometrico.create({
        data: {
          empresaId: a.empresa.id,
          usuarioId: a.usuario.id,
          version: versionConsentimiento,
          texto: 'Consentimiento de prueba',
        },
      });
      await tx.envioIdentidad.create({
        data: {
          empresaId: a.empresa.id,
          usuarioId: a.usuario.id,
          version: versionConsentimiento,
          anverso: new Uint8Array([1]),
          reverso: new Uint8Array([2]),
          selfie: new Uint8Array([3]),
          estado: 'PENDIENTE',
        },
      });
      expect(await identidadVerificada(tx, a.empresa.id, a.usuario.id)).toBeNull();

      await tx.envioIdentidad.updateMany({
        where: { empresaId: a.empresa.id, usuarioId: a.usuario.id, version: versionConsentimiento },
        data: { estado: 'RECHAZADA', motivoRechazo: 'Borrosa' },
      });
      expect(await identidadVerificada(tx, a.empresa.id, a.usuario.id)).toBeNull();

      // Un envío aprobado en otra empresa no habilita la emisión en la empresa A.
      await tx.$executeRaw`SELECT set_config('app.empresa_id', ${b.empresa.id}, true)`;
      await tx.consentimientoBiometrico.create({
        data: {
          empresaId: b.empresa.id,
          usuarioId: b.usuario.id,
          version: versionConsentimiento,
          texto: 'Consentimiento de prueba',
        },
      });
      await tx.envioIdentidad.create({
        data: {
          empresaId: b.empresa.id,
          usuarioId: b.usuario.id,
          version: versionConsentimiento,
          anverso: new Uint8Array([1]),
          reverso: new Uint8Array([2]),
          selfie: new Uint8Array([3]),
          estado: 'APROBADA',
        },
      });
      await tx.$executeRaw`SELECT set_config('app.empresa_id', ${a.empresa.id}, true)`;
      expect(await identidadVerificada(tx, a.empresa.id, a.usuario.id)).toBeNull();

      await tx.envioIdentidad.updateMany({
        where: { empresaId: a.empresa.id, usuarioId: a.usuario.id, version: versionConsentimiento },
        data: { estado: 'APROBADA', motivoRechazo: null },
      });
      // Un aprobado anterior a DEF-133, sin copia de la identidad, tampoco habilita la emisión.
      expect(await identidadVerificada(tx, a.empresa.id, a.usuario.id)).toBeNull();
    });
  });

  it('HU-62 CA2: al aprobar emite una sola vez todos los retenidos con su nota y fecha originales', async () => {
    await enTransaccionDeshecha(async (tx) => {
      const { empresa, usuario, certificado } = await sembrar(tx, 'H');
      const empresaId = empresa.id;
      const usuarioId = usuario.id;
      await tx.$executeRaw`SELECT set_config('app.is_platform', 'false', true)`;
      await tx.$executeRaw`SELECT set_config('app.empresa_id', ${empresaId}, true)`;
      const admin = await tx.usuario.create({
        data: {
          empresaId,
          usuario: randomUUID(),
          nombres: 'Revisor',
          apellidos: 'Prueba',
          passwordHash: 'no-se-utiliza',
          rol: 'ADMINISTRADOR_EMPRESA',
        },
      });
      const clave = { empresaId, usuarioId, version: versionConsentimiento };
      await tx.consentimientoBiometrico.create({ data: { ...clave, texto: 'Prueba' } });
      const { enviadoEn } = await tx.envioIdentidad.create({
        data: {
          ...clave,
          estado: 'PENDIENTE',
          versionDatos: usuario.versionDatosIdentidad,
          anverso: new Uint8Array([1]),
          reverso: new Uint8Array([2]),
          selfie: new Uint8Array([3]),
        },
      });
      const aprobadoEn = new Date('2026-01-01T12:00:00Z');
      for (const nota of [15, 19, 5]) {
        const curso = await tx.capacitacion.create({
          data: {
            empresaId,
            creadoPorId: admin.id,
            titulo: 'Curso ' + nota,
            descripcion: 'Prueba',
            categoria: 'Integración',
            duracionMinutos: 1,
            intentos: 1,
            estado: nota === 19 ? 'PUBLISHED' : 'DRAFT',
          },
        });
        if (nota === 19) {
          const firma = await tx.firmaCertificado.create({
            data: {
              empresaId,
              nombre: 'Firmante',
              cargo: 'Instructor',
              imagen: Uint8Array.from(imagenFirma),
            },
          });
          await tx.firmaCapacitacion.create({
            data: { empresaId, capacitacionId: curso.id, firmaId: firma.id, orden: 1 },
          });
        }
        await tx.avanceCapacitacion.create({
          data: {
            usuarioId,
            capacitacionId: curso.id,
            mejorNota: nota,
            aprobadoEn: nota === 5 ? null : aprobadoEn,
          },
        });
        if (nota === 19) {
          await tx.asignacionTrabajador.create({
            data: { empresaId, capacitacionId: curso.id, usuarioId },
          });
          const cierre = new CierreCursoService(prisma!);
          const resultados = await cierre.resultados(admin, curso.id, 1);
          expect(resultados.trabajadores).toMatchObject([
            { id: usuarioId, aprobado: true, certificadoRetenido: true, certificadoCodigo: null },
          ]);
          for (let i = 0; i < 2; i++) {
            await cierre.reactivar(admin, curso.id, usuarioId);
          }
          expect(
            await tx.avanceCapacitacion.findUnique({
              where: { usuarioId_capacitacionId: { usuarioId, capacitacionId: curso.id } },
            }),
          ).toMatchObject({
            mejorNota: null,
            aprobadoEn: null,
            certificadoCodigo: null,
            certificadoGanadoEn: aprobadoEn,
            certificadoGanadoNota: 19,
          });
        }
      }
      const servicio = new VerificacionIdentidadService(prisma!);
      const aprobar = () =>
        servicio.registrar(
          admin,
          { usuarioId, version: clave.version, enviadoEn },
          { estado: 'APROBADA' },
        );
      await aprobar();
      await expect(aprobar()).rejects.toMatchObject({ status: 409 });
      const nombreOriginal = `${usuario.nombres} ${usuario.apellidos}`;
      expect(await identidadVerificada(tx, empresaId, usuarioId)).toEqual({
        nombreCompleto: nombreOriginal,
        tipoDocumento: 'DNI',
        numeroDocumento: '45678912',
      });
      const avances = await tx.avanceCapacitacion.findMany({
        where: { usuarioId },
        select: {
          mejorNota: true,
          certificadoGanadoNota: true,
          certificado: {
            select: {
              codigo: true,
              nota: true,
              aprobadoEn: true,
              capacitacionTitulo: true,
              firmas: true,
            },
          },
        },
      });
      expect(avances.find((a) => a.mejorNota === 5)?.certificado).toBeNull();
      expect(avances.find((a) => a.mejorNota === 17)?.certificado?.codigo).toBe(certificado.codigo);
      for (const nota of [15, 19]) {
        expect(
          avances.find((a) => (a.certificadoGanadoNota ?? a.mejorNota) === nota)?.certificado,
        ).toMatchObject({
          nota,
          aprobadoEn,
          capacitacionTitulo: 'Curso ' + nota,
          firmas:
            nota === 19
              ? [
                  {
                    nombre: 'Firmante',
                    cargo: 'Instructor',
                    imagenUrl,
                  },
                ]
              : [],
        });
      }
      expect(await tx.certificado.count({ where: { usuarioId } })).toBe(3);
      const avisos = await tx.notificacion.findMany({
        where: { empresaId, usuarioId, tipo: 'CERTIFICADO_LIBERADO' },
        select: { capacitacionId: true, titulo: true, leidaEn: true },
      });
      expect(avisos).toHaveLength(2);
      expect(new Set(avisos.map((n) => n.capacitacionId)).size).toBe(2);
      for (const aviso of avisos) {
        expect(aviso).toMatchObject({ titulo: 'Tu certificado está disponible', leidaEn: null });
      }

      await tx.usuario.update({ where: { id: usuarioId }, data: { nombres: 'Otra persona' } });
      expect(await identidadVerificada(tx, empresaId, usuarioId)).toBeNull();
      await tx.usuario.update({
        where: { id: usuarioId },
        data: { nombres: usuario.nombres, numeroDocumento: '87654321' },
      });
      expect(await identidadVerificada(tx, empresaId, usuarioId)).toBeNull();
      await tx.usuario.update({ where: { id: usuarioId }, data: { numeroDocumento: '45678912' } });
      expect(await identidadVerificada(tx, empresaId, usuarioId)).toBeNull();
      expect(
        await tx.verificacionIdentidad.findFirst({ where: { ...clave, enviadoEn } }),
      ).toMatchObject({
        nombreVerificado: nombreOriginal,
        tipoDocumentoVerificado: 'DNI',
        numeroDocumentoVerificado: '45678912',
      });
      expect(
        await tx.certificado.count({ where: { usuarioId, nombreCompleto: nombreOriginal } }),
      ).toBe(3);
    });
  });

  it('HU-56: copia dos firmas reutilizables de un catálogo de tres y conserva la copia emitida', async () => {
    await enTransaccionDeshecha(async (tx) => {
      const { empresa, usuario } = await sembrar(tx, 'MaxFirmas');
      const curso = await tx.capacitacion.create({
        data: {
          empresaId: empresa.id,
          creadoPorId: usuario.id,
          titulo: 'Curso con firmas de empresa',
          descripcion: 'Prueba de firmas',
          categoria: 'Pruebas',
          duracionMinutos: 1,
          intentos: 1,
        },
      });
      const catalogo = await tx.firmaCertificado.createManyAndReturn({
        data: [1, 2, 3].map((orden) => ({
          empresaId: empresa.id,
          nombre: 'Firmante ' + orden,
          cargo: 'Cargo ' + orden,
          imagen: Uint8Array.from(imagenFirma),
        })),
      });
      catalogo.sort((a, b) => a.nombre.localeCompare(b.nombre));
      await tx.firmanteCertificado.createMany({
        data: catalogo.slice(0, 2).map((firma, indice) => ({
          empresaId: empresa.id,
          actualizadoPorId: usuario.id,
          orden: indice + 1,
          firmaId: firma.id,
        })),
      });
      const codigo = await emitirCertificado(tx, {
        usuarioId: usuario.id,
        capacitacionId: curso.id,
        capacitacionTitulo: curso.titulo,
        aprobadoEn: new Date(),
        identidad: {
          nombreCompleto: `${usuario.nombres} ${usuario.apellidos}`,
          tipoDocumento: usuario.tipoDocumento,
          numeroDocumento: usuario.numeroDocumento,
        },
        nota: 18,
      });
      await tx.firmaCertificado.update({
        where: { id: catalogo[0].id },
        data: { nombre: 'Nombre actualizado' },
      });
      const { firmas } = await tx.certificado.findUniqueOrThrow({
        where: { codigo },
        select: { firmas: true },
      });
      expect(firmas).toEqual([
        { nombre: 'Firmante 1', cargo: 'Cargo 1', imagenUrl },
        { nombre: 'Firmante 2', cargo: 'Cargo 2', imagenUrl },
      ]);
      expect(await tx.firmaCertificado.count({ where: { empresaId: empresa.id } })).toBe(3);

      const blanca = await sharp({
        create: { width: 40, height: 20, channels: 3, background: 'white' },
      })
        .png()
        .toBuffer();
      const invalidas = await tx.firmaCertificado.createManyAndReturn({
        data: [
          {
            empresaId: empresa.id,
            nombre: 'Firma en blanco',
            cargo: 'Dirección',
            imagen: Uint8Array.from(blanca),
          },
          {
            empresaId: empresa.id,
            nombre: '\u200b',
            cargo: 'Dirección',
            imagen: Uint8Array.from(imagenFirma),
          },
        ],
      });
      await tx.firmaCapacitacion.createMany({
        data: invalidas.map(({ id }, indice) => ({
          capacitacionId: curso.id,
          empresaId: empresa.id,
          orden: indice + 1,
          firmaId: id,
        })),
      });
      const firmasCurso = await firmasDelCurso(tx, empresa.id, curso.id);
      expect(firmasCurso).toEqual([]);
      await tx.firmanteCertificado.updateMany({
        where: { empresaId: empresa.id, orden: 1 },
        data: { firmaId: invalidas[0].id },
      });
      const otroCurso = await tx.capacitacion.create({
        data: {
          empresaId: empresa.id,
          creadoPorId: usuario.id,
          titulo: 'Curso con asignaciones históricas',
          descripcion: 'Prueba de firmas inválidas antes de emitir',
          categoria: 'Pruebas',
          duracionMinutos: 1,
          intentos: 1,
        },
      });
      const nuevo = await emitirCertificado(tx, {
        usuarioId: usuario.id,
        capacitacionId: otroCurso.id,
        capacitacionTitulo: otroCurso.titulo,
        aprobadoEn: new Date(),
        identidad: {
          nombreCompleto: `${usuario.nombres} ${usuario.apellidos}`,
          tipoDocumento: usuario.tipoDocumento,
          numeroDocumento: usuario.numeroDocumento,
        },
        nota: 18,
        firmasCurso,
      });
      expect(
        await tx.certificado.findUniqueOrThrow({
          where: { codigo: nuevo },
          select: { firmas: true },
        }),
      ).toEqual({ firmas: [{ nombre: 'Firmante 2', cargo: 'Cargo 2', imagenUrl }] });
    });
  });

  it('corre con un rol sin BYPASSRLS y la tabla con RLS forzado', async () => {
    const controles = await prisma!.$queryRaw<
      { rolbypassrls: boolean; relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      SELECT r.rolbypassrls, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_roles AS r
      JOIN pg_class AS c ON c.oid = 'certificados'::regclass
      WHERE r.rolname = current_user
    `;
    expect(controles).toEqual([
      { rolbypassrls: false, relrowsecurity: true, relforcerowsecurity: true },
    ]);
  });
});
