import 'dotenv/config';
import { parseArgs } from 'node:util';
import type { UsuarioSesion } from '../auth/decoradores';
import { RevisionCursoService } from '../capacitaciones/revision-curso.service';
import { CapsulasService } from '../capsulas/capsulas.service';
import { JuegosService } from '../juegos/juegos.service';
import { PreguntasService } from '../preguntas/preguntas.service';
import { PrismaService } from '../prisma/prisma.service';
import { cursoDemoBloqueo as demo } from './curso-demo-bloqueo.fixture';

interface OpcionesSeed {
  empresa: string;
  usuario?: string;
  publicar?: boolean;
}

export async function sembrarCursoDemo(db: PrismaService, opciones: OpcionesSeed) {
  const revision = new RevisionCursoService(db);

  return db.withTenantContext(null, true, () =>
    db.$transaction(async (tx) => {
      const empresa = await tx.empresa.findUnique({
        where: { subdominio: opciones.empresa },
        select: { id: true },
      });
      if (!empresa) throw new Error(`No existe la empresa «${opciones.empresa}».`);

      const autor: UsuarioSesion | null = await tx.usuario.findFirst({
        where: { empresaId: empresa.id, rol: 'ADMINISTRADOR_EMPRESA', activo: true },
        orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
        select: { id: true, email: true, usuario: true, rol: true, empresaId: true },
      });
      if (!autor) throw new Error('La empresa necesita un administrador activo.');

      const trabajador = opciones.usuario
        ? await tx.usuario.findFirst({
            where: {
              empresaId: empresa.id,
              usuario: opciones.usuario,
              rol: 'TRABAJADOR',
              activo: true,
            },
            select: { id: true, usuario: true },
          })
        : null;
      if (opciones.usuario && !trabajador)
        throw new Error(`No existe un trabajador activo «${opciones.usuario}» en esta empresa.`);

      const clave = `seed-curso-demo:${empresa.id}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${clave}, 0))`;
      const coincidencias = await tx.capacitacion.findMany({
        where: { empresaId: empresa.id, titulo: demo.curso.titulo },
        select: { id: true, estado: true, versionCapsulas: true, versionPreguntas: true },
        take: 2,
      });
      if (coincidencias.length > 1)
        throw new Error('Hay varios cursos demo con el mismo título en esta empresa.');

      const existente = coincidencias[0];
      const curso =
        existente ??
        (await tx.capacitacion.create({
          data: { ...demo.curso, empresaId: empresa.id, creadoPorId: autor.id },
        }));

      if (!existente) await crearRecorridoDemo(db, autor, curso);

      if (trabajador) await revision.asignar(autor, curso.id, trabajador.id, true);

      let estado = curso.estado;
      if (opciones.publicar && estado !== 'PUBLISHED') {
        if (estado === 'DRAFT' || estado === 'OBSERVED')
          await revision.transicion(autor, curso.id, 'enviar');
        estado = (await revision.transicion(autor, curso.id, 'publicar')).curso.estado;
      }

      return { id: curso.id, estado, creado: !existente, trabajador: trabajador?.usuario };
    }),
  );
}

export async function crearRecorridoDemo(
  db: PrismaService,
  autor: UsuarioSesion,
  curso: { id: string; versionCapsulas: number; versionPreguntas: number },
  plantillaCurso: {
    capsulas: readonly (typeof demo.capsulas)[number][];
    preguntas: readonly (typeof demo.preguntas)[number][];
  } = demo,
) {
  const capsulas = new CapsulasService(db);
  const juegos = new JuegosService(db);
  const preguntas = new PreguntasService(db);
  let versionCapsulas = curso.versionCapsulas;
  const capsulasCreadas = new Map<number, string>();
  for (const [indice, plantilla] of plantillaCurso.capsulas.entries()) {
    const recorrido = await capsulas.crear(autor, curso.id, {
      titulo: plantilla.titulo,
      tipo: plantilla.tipo,
      version: versionCapsulas,
      ...(plantilla.descripcion ? { descripcion: plantilla.descripcion } : {}),
      ...(plantilla.tipo === 'DIAPOSITIVAS' ? { pantalla: plantilla.contenido } : {}),
    });
    versionCapsulas = recorrido.version;
    const capsula = recorrido.capsulas.at(-1)!;
    capsulasCreadas.set(indice + 1, capsula.id);
    if ('juego' in plantilla) await juegos.guardar(autor, curso.id, capsula.id, plantilla.juego);
  }

  let versionPreguntas = curso.versionPreguntas;
  for (const plantilla of plantillaCurso.preguntas) {
    const capsulaId = plantilla.capsula === null ? null : capsulasCreadas.get(plantilla.capsula);
    if (capsulaId === undefined) throw new Error('La pregunta apunta a una cápsula inexistente.');
    const banco = await preguntas.crear(autor, curso.id, {
      tipo: plantilla.tipo,
      enunciado: plantilla.enunciado,
      explicacion: plantilla.explicacion,
      capsulaId,
      segundo: plantilla.segundo,
      version: versionPreguntas,
      ...(plantilla.tipo === 'VERDADERO_FALSO'
        ? {
            esVerdadera: plantilla.opciones.some((opcion) => opcion.id === 'v' && opcion.correcta),
          }
        : {
            opciones: plantilla.opciones.map(({ texto, correcta }) => ({ texto, correcta })),
          }),
    });
    versionPreguntas = banco.version;
  }
}

async function ejecutar() {
  const args = process.argv.slice(2);
  if (args[0] === '--') args.shift();
  const { values } = parseArgs({
    args,
    options: {
      empresa: { type: 'string' },
      usuario: { type: 'string' },
      publicar: { type: 'boolean' },
      ayuda: { type: 'boolean' },
    },
  });
  if (values.ayuda) {
    console.log(
      'pnpm --filter api seed:curso-demo -- --empresa <subdominio> [--usuario <trabajador>] [--publicar]',
    );
    return;
  }
  const empresa = values.empresa?.trim().toLowerCase();
  if (!empresa)
    throw new Error('Indica --empresa <subdominio>. Usa --ayuda para ver las opciones.');
  const db = new PrismaService();
  try {
    const curso = await sembrarCursoDemo(db, {
      empresa,
      usuario: values.usuario?.trim(),
      publicar: values.publicar,
    });
    console.log(`${curso.creado ? 'Curso creado' : 'Curso existente'} · ${curso.estado}`);
    console.log(`Administración /admin/capacitaciones/${curso.id}/revision`);
    if (curso.trabajador) console.log(`Asignado a @${curso.trabajador}`);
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
