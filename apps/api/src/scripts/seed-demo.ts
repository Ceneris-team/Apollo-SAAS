import 'dotenv/config';
import { createHash, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { textoConsentimiento, versionConsentimiento } from '../auth/consentimiento-biometrico';
import { hashPassword } from '../auth/password';
import { identidadVerificada } from '../certificados/emision';
import { CertificadosConfiguracionService } from '../capacitaciones/certificados-configuracion.service';
import { RevisionCursoService } from '../capacitaciones/revision-curso.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hoyEnPeru } from '../sedes/sedes.service';
import { cursoDemoBloqueo as demo } from './curso-demo-bloqueo.fixture';
import { crearRecorridoDemo } from './seed-curso-demo';

const subdominio = 'minera-demo';
const idDemo = (numero: number) => `34ad882a-67e1-4e50-9407-${numero.toString().padStart(12, '0')}`;
const empresaId = idDemo(1);
const sedes = [
  { id: idDemo(2), nombre: 'Campamento Cordillera Demo' },
  { id: idDemo(3), nombre: 'Planta Quebrada Demo' },
];
const cursosBase = [
  { id: idDemo(20), ficha: demo.curso, recorrido: demo },
  {
    id: idDemo(21),
    ficha: {
      ...demo.curso,
      titulo: '[Demo] Práctica rápida de bloqueo',
      descripcion: 'Ordena los pasos del bloqueo y verifica tu comprensión.',
      duracionMinutos: 4,
    },
    recorrido: { capsulas: demo.capsulas.slice(0, 2), preguntas: demo.preguntas.slice(-2) },
  },
];
const cuentas = [
  {
    id: idDemo(6),
    usuario: 'admin.demo',
    nombres: 'Administración',
    rol: 'ADMINISTRADOR_EMPRESA',
    sedeId: sedes[0].id,
  },
  {
    id: idDemo(7),
    usuario: 'operario.demo',
    nombres: 'Operario',
    rol: 'TRABAJADOR',
    sedeId: sedes[0].id,
  },
  {
    id: idDemo(8),
    usuario: 'tecnico.demo',
    nombres: 'Técnico',
    rol: 'TRABAJADOR',
    sedeId: sedes[1].id,
  },
] as const;

export function cursosDemo(lote?: string) {
  if (lote === undefined) return cursosBase;
  // UUID v5 determinista: repetir un lote restaura únicamente ese lote.
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(lote))
    throw new Error(
      'El lote debe contener de 1 a 40 caracteres: letras minúsculas, números y guiones.',
    );
  const namespace = Buffer.from(empresaId.replace(/-/g, ''), 'hex');
  return cursosBase.map(({ id, ficha, recorrido }) => {
    const hash = createHash('sha1')
      .update(namespace)
      .update(`${lote}:${id}`)
      .digest()
      .subarray(0, 16);
    hash[6] = (hash[6] & 0x0f) | 0x50;
    hash[8] = (hash[8] & 0x3f) | 0x80;
    const hex = hash.toString('hex');
    return {
      id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
      ficha: { ...ficha, titulo: `${ficha.titulo} [${lote}]` },
      recorrido,
    };
  });
}

/** Solo el usuario fijo de la empresa ficticia recibe la verificación de prueba. */
async function verificarOperarioDemo(
  tx: Prisma.TransactionClient,
  imagen: Uint8Array<ArrayBuffer>,
) {
  const usuarioId = cuentas[1].id;
  const usuario = await tx.usuario.findFirstOrThrow({
    where: { id: usuarioId, empresaId, usuario: 'operario.demo', rol: 'TRABAJADOR' },
    select: {
      nombres: true,
      apellidos: true,
      tipoDocumento: true,
      numeroDocumento: true,
      versionDatosIdentidad: true,
    },
  });
  if (await identidadVerificada(tx, empresaId, usuarioId)) return;
  const clave = { empresaId, usuarioId, version: versionConsentimiento };
  const where = { empresaId_usuarioId_version: clave };
  await tx.consentimientoBiometrico.upsert({
    where,
    create: { ...clave, texto: textoConsentimiento },
    update: {},
  });
  const anterior = await tx.envioIdentidad.findUnique({
    where,
    select: { enviadoEn: true, objetoId: true },
  });
  // No sustituir silenciosamente un envío que referencia archivos externos.
  if (anterior?.objetoId)
    throw new Error(
      'operario.demo tiene un envío de identidad externo. Elimina ese envío desde el flujo autorizado antes de restaurar su identidad ficticia.',
    );
  const enviadoEn = new Date(Math.max(Date.now(), (anterior?.enviadoEn.getTime() ?? 0) + 1));
  const datos = {
    enviadoEn,
    versionDatos: usuario.versionDatosIdentidad,
    estado: 'APROBADA' as const,
    motivoRechazo: null,
    anverso: imagen,
    reverso: imagen,
    selfie: imagen,
    objetoId: null,
  };
  await tx.envioIdentidad.upsert({ where, create: { ...clave, ...datos }, update: datos });
  await tx.verificacionIdentidad.create({
    data: {
      ...clave,
      enviadoEn,
      estado: 'APROBADA',
      verificadoPorId: cuentas[0].id,
      verificadoEn: enviadoEn,
      nombreVerificado: `${usuario.nombres} ${usuario.apellidos}`,
      tipoDocumentoVerificado: usuario.tipoDocumento,
      numeroDocumentoVerificado: usuario.numeroDocumento,
    },
  });
}

export async function limpiarCursoDemo(tx: Prisma.TransactionClient, capacitacionId: string) {
  const scope = { capacitacionId, empresaId };
  // DEF-5019: la revisión no puede borrarse con partidas temporizadas abiertas o respondidas.
  await tx.sesionJuegoTemporizado.deleteMany({
    where: { empresaId, revision: { capsula: scope } },
  });
  await tx.intentoJuego.deleteMany({ where: { empresaId, revision: { capsula: scope } } });
  await tx.avanceCapsula.deleteMany({ where: scope });
  await tx.avanceCapacitacion.deleteMany({
    where: {
      capacitacionId,
      capacitacion: { empresaId },
      certificadoCodigo: null,
      aprobadoEn: null,
      certificadoGanadoEn: null,
      certificadosAnteriores: { none: {} },
    },
  });
  await tx.asignacionTrabajador.deleteMany({ where: scope });
  await tx.asignacionCapacitacion.deleteMany({
    where: { capacitacionId, capacitacion: { empresaId } },
  });
  await tx.pregunta.deleteMany({ where: scope });
  await tx.capsula.deleteMany({ where: scope });
}

export async function sembrarDemo(db: PrismaService, opciones: { lote?: string } = {}) {
  const cursos = cursosDemo(opciones.lote);
  const credenciales = await Promise.all(
    cuentas.map(async (cuenta) => {
      const password = randomBytes(18).toString('base64url');
      return { cuenta, password, passwordHash: await hashPassword(password) };
    }),
  );
  // Sellos sintéticos, distinguibles de una firma de uso real.
  const firmas = await Promise.all(
    ['Supervisión SST', 'Jefatura de capacitación'].map(async (cargo, indice) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="72">
      <rect x="2" y="2" width="236" height="68" rx="8" fill="#edf5ff" stroke="#185288"/>
      <text x="120" y="44" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#185288">FIRMA DEMO ${indice + 1}</text>
    </svg>`;
      return {
        id: idDemo(10 + indice),
        nombre: `Firmante ficticio ${indice + 1}`,
        cargo,
        imagen: Uint8Array.from(await sharp(Buffer.from(svg)).png().toBuffer()),
      };
    }),
  );
  // Imagen sintética: no hay documento, rostro ni datos biométricos reales.
  const imagenDemo = Uint8Array.from(
    await sharp(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#edf5ff"/><text x="160" y="90" text-anchor="middle" fill="#185288" font-size="24">IDENTIDAD FICTICIA DEMO</text><text x="160" y="120" text-anchor="middle" fill="#185288" font-size="16">NO ES DOCUMENTO REAL</text></svg>',
      ),
    )
      .png()
      .toBuffer(),
  );
  const revision = new RevisionCursoService(db);
  const configuracion = new CertificadosConfiguracionService(db);
  const vencimiento = new Date(`${hoyEnPeru()}T00:00:00Z`);
  vencimiento.setUTCDate(vencimiento.getUTCDate() + 14);

  // Modo plataforma (crea la empresa) con la empresa demo activa: `juegos_revisiones` no tiene
  // excepción de plataforma en su política RLS y exige `app.empresa_id`.
  await db.withTenantContext(empresaId, true, () =>
    db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${subdominio}, 0))`;
        const nombreEmpresa = {
          razonSocial: 'Minera Cordillera Ficticia DEMO',
          estado: 'ACTIVA',
        } as const;
        await tx.empresa.upsert({
          where: { id: empresaId, subdominio },
          create: { id: empresaId, subdominio, ruc: '00000000000', ...nombreEmpresa },
          update: nombreEmpresa,
        });
        for (const sede of sedes) {
          await tx.sede.upsert({
            where: { id: sede.id, empresaId },
            create: { ...sede, empresaId },
            update: { nombre: sede.nombre, activa: true, vigenciaDesde: null, vigenciaHasta: null },
          });
        }
        const area = { nombre: 'Operaciones y seguridad DEMO', activa: true };
        const areaId = idDemo(4);
        await tx.area.upsert({
          where: { id: areaId, empresaId },
          create: { id: areaId, empresaId, ...area },
          update: area,
        });
        const puesto = { nombre: 'Personal operativo DEMO', areaId, activo: true };
        const puestoId = idDemo(5);
        await tx.puesto.upsert({
          where: { id: puestoId, empresaId },
          create: { id: puestoId, empresaId, ...puesto },
          update: puesto,
        });
        for (const { cuenta, passwordHash } of credenciales) {
          const datos = {
            ...cuenta,
            passwordHash,
            areaId,
            puestoId,
            apellidos: 'Ficticio DEMO',
            activo: true,
            debeCambiarPassword: false,
            sesionesDesde: new Date(),
            email: null,
            tipoDocumento: cuenta.usuario === 'operario.demo' ? ('DNI' as const) : null,
            numeroDocumento: cuenta.usuario === 'operario.demo' ? '00000000' : null,
            telefono: null,
          };
          await tx.usuario.upsert({
            where: { id: cuenta.id, empresaId },
            create: { ...datos, empresaId },
            update: datos,
          });
        }
        await verificarOperarioDemo(tx, imagenDemo);
        await tx.intentoLogin.deleteMany({
          where: {
            claveEmpresa: subdominio,
            usuario: { in: cuentas.map(({ usuario }) => usuario) },
          },
        });
        for (const { id, ...firma } of firmas) {
          await tx.firmaCertificado.upsert({
            where: { id, empresaId },
            create: { id, empresaId, ...firma },
            update: firma,
          });
        }

        const autor = { ...cuentas[0], email: null, empresaId };
        for (const { id, ficha, recorrido } of cursos) {
          const curso = await tx.capacitacion.upsert({
            where: { id, empresaId },
            create: { ...ficha, id, empresaId, creadoPorId: autor.id },
            update: {
              pesosNota: Prisma.DbNull,
              redondeoNota: 'DOS_DECIMALES',
              esperaIntentosHoras: 0,
              tiempoExamenMinutos: null,
              ...ficha,
              estado: 'DRAFT',
              enviadaRevisionEn: null,
              publicadaEn: null,
              publicadaPorId: null,
              observacionesRevision: null,
              versionCapsulas: 0,
              versionPreguntas: 0,
            },
          });
          await limpiarCursoDemo(tx, id);
          await crearRecorridoDemo(db, autor, curso, recorrido);
          await configuracion.guardarConfiguracion(autor, id, undefined, {
            fechaLimite: vencimiento.toISOString().slice(0, 10),
            firmaIds: firmas.map(({ id }) => id),
          });
          for (const { id: usuarioId } of cuentas.slice(1)) {
            await revision.asignar(autor, id, usuarioId, true);
          }
          await revision.transicion(autor, id, 'enviar');
          await revision.transicion(autor, id, 'publicar');
        }
      },
      { timeout: 60_000 },
    ),
  );

  return {
    subdominio,
    lote: opciones.lote ?? null,
    accesos: credenciales.map(({ cuenta, password }) => ({ usuario: cuenta.usuario, password })),
    cursos: cursos.map(({ id, ficha }) => ({ id, titulo: ficha.titulo })),
  };
}

async function ejecutar() {
  const args = process.argv.slice(2);
  if (args[0] === '--') args.shift();
  const { values } = parseArgs({
    args,
    options: { lote: { type: 'string' }, ayuda: { type: 'boolean' } },
  });
  if (values.ayuda) {
    console.log('pnpm --filter api seed:demo [-- --lote <nombre>]');
    return;
  }
  const db = new PrismaService();
  try {
    const resultado = await sembrarDemo(db, { lote: values.lote });
    console.log(`Empresa: ${resultado.subdominio}`);
    for (const { usuario, password } of resultado.accesos) console.log(`${usuario} · ${password}`);
    for (const { id, titulo } of resultado.cursos)
      console.log(`${titulo} · /admin/capacitaciones/${id}/revision`);
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  void ejecutar().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
