import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { hashPassword } from '../auth/password';
import { CertificadosConfiguracionService } from '../capacitaciones/certificados-configuracion.service';
import { RevisionCursoService } from '../capacitaciones/revision-curso.service';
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
const cursos = [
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

export async function sembrarDemo(db: PrismaService) {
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
  const revision = new RevisionCursoService(db);
  const configuracion = new CertificadosConfiguracionService(db);
  const vencimiento = new Date(`${hoyEnPeru()}T00:00:00Z`);
  vencimiento.setUTCDate(vencimiento.getUTCDate() + 14);

  // Modo plataforma (crea la empresa) con la empresa demo activa: `juegos_revisiones` no tiene
  // excepción de plataforma en su política RLS y exige `app.empresa_id`.
  await db.withTenantContext(empresaId, true, () =>
    db.$transaction(async (tx) => {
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
          tipoDocumento: null,
          numeroDocumento: null,
          telefono: null,
        };
        await tx.usuario.upsert({
          where: { id: cuenta.id, empresaId },
          create: { ...datos, empresaId },
          update: datos,
        });
      }
      await tx.intentoLogin.deleteMany({
        where: { claveEmpresa: subdominio, usuario: { in: cuentas.map(({ usuario }) => usuario) } },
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
            ...ficha,
            estado: 'DRAFT',
            publicadaEn: null,
            publicadaPorId: null,
            observacionesRevision: null,
            versionCapsulas: 0,
            versionPreguntas: 0,
          },
        });
        const scope = { capacitacionId: id, empresaId };
        await tx.intentoJuego.deleteMany({ where: { empresaId, revision: { capsula: scope } } });
        await tx.avanceCapacitacion.deleteMany({
          where: { capacitacionId: id, certificadoCodigo: null },
        });
        await tx.asignacionTrabajador.deleteMany({ where: scope });
        await tx.asignacionCapacitacion.deleteMany({ where: { capacitacionId: id } });
        await tx.pregunta.deleteMany({ where: scope });
        await tx.capsula.deleteMany({ where: scope });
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
    }),
  );

  return {
    subdominio,
    accesos: credenciales.map(({ cuenta, password }) => ({ usuario: cuenta.usuario, password })),
    cursos: cursos.map(({ id, ficha }) => ({ id, titulo: ficha.titulo })),
  };
}

async function ejecutar() {
  const db = new PrismaService();
  try {
    const resultado = await sembrarDemo(db);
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
