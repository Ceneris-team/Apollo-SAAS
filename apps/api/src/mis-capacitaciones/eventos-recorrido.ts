import { BadRequestException } from '@nestjs/common';
import { z } from '@apollo/schemas';
import { esPantalla } from '../capsulas/politica';
import type { Prisma } from '../generated/prisma/client';
import { eleccionValida, esCorrecta, filtroIntento } from './preguntas-video';

const base = z.object({ clave: z.string().uuid(), ocurridoEn: z.string().datetime() });
const capsula = base.extend({ capsulaId: z.string().uuid() });
export const eventosRecorridoSchema = z
  .array(
    z.discriminatedUnion('tipo', [
      capsula.extend({ tipo: z.literal('PANTALLA_VISTA') }).strict(),
      capsula
        .extend({
          tipo: z.literal('DIAPOSITIVA_VISTA'),
          diapositiva: z.number().int().min(1).max(10_000),
        })
        .strict(),
      base
        .extend({
          tipo: z.literal('RESPUESTA_PREGUNTA'),
          preguntaId: z.string().uuid(),
          ids: z.array(z.string().min(1).max(80)).min(1).max(24),
        })
        .strict(),
    ]),
  )
  .max(200);

type Eventos = z.infer<typeof eventosRecorridoSchema>;
const rangoDiapositivas = z.object({ desde: z.number(), hasta: z.number().nullable() });
export const opcionesPregunta = z.array(
  z.object({ id: z.string(), texto: z.string().optional(), correcta: z.boolean() }),
);
type Pregunta = { id: string; tipo: string; opciones: unknown; enunciado: string };
type Contexto = {
  empresaId: string;
  usuarioId: string;
  capacitacionId: string;
  version: string;
  versionPreguntas: number;
  intentoDesde: Date | null | undefined;
  ahora: Date;
  capsulas: { id: string; tipo: string; contenido: unknown }[];
  preguntasExamen: Pregunta[];
};

export async function registrarEventosRecorrido(
  tx: Prisma.TransactionClient,
  eventos: Eventos,
  c: Contexto,
) {
  if (!eventos.length) return;
  const { empresaId, usuarioId, capacitacionId, version, versionPreguntas, intentoDesde, ahora } =
    c;
  const identidad = { empresaId, usuarioId, capacitacionId, versionPreguntas };
  const capsulas = new Map(c.capsulas.map((item) => [item.id, item]));
  const preguntas = new Map(c.preguntasExamen.map((item) => [item.id, item]));
  const ids = new Set(
    eventos.flatMap((e) => (e.tipo === 'RESPUESTA_PREGUNTA' ? [e.preguntaId] : [])),
  );
  const consecutivos = new Map<string, number>();
  const claves = new Set<string>();
  if (ids.size) {
    const anteriores = await tx.eventoAprendizaje.findMany({
      where: {
        ...identidad,
        tipo: 'RESPUESTA_PREGUNTA',
        preguntaId: { in: [...ids] },
        ...filtroIntento(intentoDesde),
      },
      select: { clave: true, preguntaId: true, numeroIntento: true },
    });
    for (const previo of anteriores) {
      claves.add(previo.clave);
      if (previo.preguntaId)
        consecutivos.set(
          previo.preguntaId,
          Math.max(consecutivos.get(previo.preguntaId) ?? 0, previo.numeroIntento),
        );
    }
  }
  const filas: Prisma.EventoAprendizajeCreateManyInput[] = [];
  for (const e of eventos) {
    if (claves.has(e.clave)) continue;
    claves.add(e.clave);
    const ocurridoEn = new Date(
      Math.min(ahora.getTime(), Math.max(intentoDesde?.getTime() ?? 0, Date.parse(e.ocurridoEn))),
    );
    const fila = { ...identidad, clave: e.clave, tipo: e.tipo, ocurridoEn };
    const datos = { intento: intentoDesde?.toISOString() ?? null, version };
    if (e.tipo === 'RESPUESTA_PREGUNTA') {
      const pregunta = preguntas.get(e.preguntaId);
      if (!pregunta) throw new BadRequestException('La pregunta no pertenece a esta evaluación.');
      const opciones = opcionesPregunta.parse(pregunta.opciones);
      if (!eleccionValida(pregunta.tipo, opciones, e.ids))
        throw new BadRequestException('Selecciona opciones válidas para esta pregunta.');
      const numeroIntento = (consecutivos.get(pregunta.id) ?? 0) + 1;
      consecutivos.set(pregunta.id, numeroIntento);
      filas.push({
        ...fila,
        preguntaId: pregunta.id,
        enunciado: pregunta.enunciado,
        opcionesElegidas: [...e.ids].sort(),
        correcta: esCorrecta(opciones, e.ids),
        numeroIntento,
        datos: { ...datos, tipoPregunta: pregunta.tipo },
      });
      continue;
    }
    const capsula = capsulas.get(e.capsulaId);
    if (capsula?.tipo !== 'DIAPOSITIVAS') continue;
    if (e.tipo === 'PANTALLA_VISTA') {
      if (esPantalla(capsula.contenido)) filas.push({ ...fila, capsulaId: capsula.id, datos });
      continue;
    }
    const rango = rangoDiapositivas.safeParse(capsula.contenido);
    if (
      rango.success &&
      (rango.data.hasta === null || e.diapositiva <= rango.data.hasta - rango.data.desde + 1)
    )
      filas.push({
        ...fila,
        capsulaId: capsula.id,
        datos: { ...datos, diapositiva: e.diapositiva },
      });
  }
  if (filas.length) await tx.eventoAprendizaje.createMany({ data: filas, skipDuplicates: true });
}
