/**
 * HU-44: datos de prueba para «Mis capacitaciones», mientras no exista la HU de asignación.
 *   pnpm --filter api seed:hu44 -- --empresa andina [--puesto "Operario"] [--usuario trabajador.demo]
 *
 * - Publica 7 capacitaciones «[Demo HU-44] …» (con cápsulas de juego) y una en borrador,
 *   y las asigna al puesto con fechas límite variadas (vencida, hoy, en 3 días, en 30 días, sin fecha).
 * - Crea (o reutiliza) un trabajador de prueba en ese puesto y le carga avances en todos los
 *   estados: pendiente, en curso, desaprobada con intentos, sin intentos y aprobada.
 * - Reutiliza las capacitaciones de demo y conserva el progreso y los eventos existentes.
 * La contraseña del trabajador nuevo se toma de SEED_TRABAJADOR_PASSWORD o se genera y se imprime una vez.
 */
import 'dotenv/config';
import { generarPasswordTemporal } from '../empresas/empresas.service';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword } from '../auth/password';
import { hoyEnPeru } from '../sedes/sedes.service';

const PREFIJO = '[Demo HU-44]';

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

/** Fecha (solo día) a `dias` de hoy en Perú, lista para una columna DATE. */
function dia(dias: number) {
  const base = new Date(`${hoyEnPeru()}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + dias);
  return base;
}
const haceHoras = (h: number) => new Date(Date.now() - h * 3_600_000);

interface Demo {
  titulo: string;
  categoria: string;
  minutos: number;
  intentos: number;
  limite: number | null;
  estado?: 'DRAFT';
  avance?: {
    capsulas: number;
    nota?: number;
    intentosUsados?: number;
    aprobada?: boolean;
    horas: number;
  };
}

const DEMOS: Demo[] = [
  {
    titulo: 'Uso correcto de EPP',
    categoria: 'Seguridad',
    minutos: 15,
    intentos: 3,
    limite: 3,
  },
  {
    titulo: 'Uso de extintores',
    categoria: 'Emergencias',
    minutos: 20,
    intentos: 3,
    limite: -1,
  },
  {
    titulo: 'Orden y limpieza (5S)',
    categoria: 'Calidad',
    minutos: 10,
    intentos: 3,
    limite: 30,
  },
  {
    titulo: 'Trabajo en altura',
    categoria: 'Seguridad',
    minutos: 35,
    intentos: 3,
    limite: 0,
    avance: { capsulas: 3, horas: 2 },
  },
  {
    titulo: 'Primeros auxilios',
    categoria: 'Salud',
    minutos: 25,
    intentos: 3,
    limite: null,
    avance: { capsulas: 4, nota: 9, intentosUsados: 1, horas: 48 },
  },
  {
    titulo: 'Manejo manual de cargas',
    categoria: 'Ergonomía',
    minutos: 15,
    intentos: 2,
    limite: 10,
    avance: { capsulas: 4, nota: 8, intentosUsados: 2, horas: 72 },
  },
  {
    titulo: 'Riesgos eléctricos',
    categoria: 'Seguridad',
    minutos: 30,
    intentos: 3,
    limite: 5,
    avance: {
      capsulas: 4,
      nota: 16,
      intentosUsados: 1,
      aprobada: true,
      horas: 120,
    },
  },
  {
    titulo: 'Borrador no publicado',
    categoria: 'Interno',
    minutos: 5,
    intentos: 1,
    limite: 2,
    estado: 'DRAFT',
  },
];

async function main() {
  const subdominio = argumento('empresa');
  if (!subdominio) throw new Error('Falta --empresa <subdominio>');
  const nombreUsuario = argumento('usuario') ?? 'trabajador.demo';
  const prisma = new PrismaService();
  try {
    const empresa = await prisma.empresa.findFirst({ where: { subdominio } });
    if (!empresa) throw new Error(`No existe la empresa «${subdominio}».`);
    const admin = await prisma.usuario.findFirst({
      where: {
        empresaId: empresa.id,
        rol: 'ADMINISTRADOR_EMPRESA',
        activo: true,
      },
      orderBy: { creadoEn: 'asc' },
    });
    if (!admin) throw new Error('La empresa no tiene un administrador activo.');
    const nombrePuesto = argumento('puesto');
    const puesto = await prisma.puesto.findFirst({
      where: {
        empresaId: empresa.id,
        activo: true,
        areaId: { not: null },
        ...(nombrePuesto ? { nombre: nombrePuesto } : {}),
      },
      orderBy: { creadoEn: 'asc' },
    });
    if (!puesto)
      throw new Error(
        nombrePuesto
          ? `No existe el puesto activo «${nombrePuesto}».`
          : 'La empresa no tiene puestos activos con área.',
      );

    let trabajador = await prisma.usuario.findFirst({
      where: { empresaId: empresa.id, usuario: nombreUsuario },
    });
    let password: string | null = null;
    if (trabajador && trabajador.rol !== 'TRABAJADOR')
      throw new Error(`«${nombreUsuario}» existe y no es trabajador.`);
    if (trabajador) {
      trabajador = await prisma.usuario.update({
        where: { id: trabajador.id },
        data: { puestoId: puesto.id, areaId: puesto.areaId },
      });
    } else {
      password = process.env.SEED_TRABAJADOR_PASSWORD || generarPasswordTemporal(14);
      trabajador = await prisma.usuario.create({
        data: {
          empresaId: empresa.id,
          usuario: nombreUsuario,
          nombres: 'Juan',
          apellidos: 'Demo HU-44',
          rol: 'TRABAJADOR',
          areaId: puesto.areaId,
          puestoId: puesto.id,
          passwordHash: await hashPassword(password),
          debeCambiarPassword: !process.env.SEED_TRABAJADOR_PASSWORD,
        },
      });
    }

    for (const d of DEMOS) {
      await prisma.$transaction(async (tx) => {
        const titulo = `${PREFIJO} ${d.titulo}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`seed-hu44:${empresa.id}:${titulo}`}, 0))`;
        const existente = await tx.capacitacion.findFirst({
          where: { empresaId: empresa.id, titulo },
          orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
          select: { id: true },
        });
        const capacitacion =
          existente ??
          (await tx.capacitacion.create({
            data: {
              empresaId: empresa.id,
              creadoPorId: admin.id,
              titulo,
              descripcion: `Capacitación de prueba para «Mis capacitaciones» (${d.categoria}).`,
              categoria: d.categoria,
              duracionMinutos: d.minutos,
              intentos: d.intentos,
              estado: d.estado ?? 'PUBLISHED',
            },
          }));
        if (!existente)
          await tx.capsula.createMany({
            data: [1, 2, 3, 4].map((orden) => ({
              empresaId: empresa.id,
              capacitacionId: capacitacion.id,
              creadoPorId: admin.id,
              tipo: 'JUEGO' as const,
              titulo: `Paso ${orden}`,
              orden,
              contenido: {},
            })),
          });
        const asignacion = { capacitacionId: capacitacion.id, puestoId: puesto.id };
        const fechaLimite = d.limite === null ? null : dia(d.limite);
        await tx.asignacionCapacitacion.upsert({
          where: { capacitacionId_puestoId: asignacion },
          update: { fechaLimite },
          create: { ...asignacion, asignadoPorId: admin.id, fechaLimite },
        });
        if (d.avance) {
          const identidad = {
            usuarioId: trabajador.id,
            capacitacionId: capacitacion.id,
          };
          await tx.avanceCapacitacion.upsert({
            where: { usuarioId_capacitacionId: identidad },
            update: {},
            create: {
              ...identidad,
              capsulasCompletadas: d.avance.capsulas,
              mejorNota: d.avance.nota ?? null,
              intentosUsados: d.avance.intentosUsados ?? 0,
              iniciadoEn: haceHoras(d.avance.horas + 1),
              aprobadoEn: d.avance.aprobada ? haceHoras(d.avance.horas) : null,
              // Fecha de la última actividad: decide qué se propone en «Continúa donde lo dejaste».
              actualizadoEn: haceHoras(d.avance.horas),
            },
          });
        }
      });
    }

    console.log(
      `Listo: ${DEMOS.length} capacitaciones «${PREFIJO}» asignadas al puesto «${puesto.nombre}» de ${empresa.razonSocial}.`,
    );
    console.log(`Trabajador de prueba: ${nombreUsuario}`);
    if (password && !process.env.SEED_TRABAJADOR_PASSWORD)
      console.log(`Contraseña temporal (se pedirá cambiarla al ingresar): ${password}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
