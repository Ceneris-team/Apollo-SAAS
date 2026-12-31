import {
  generarValidado,
  iconosJuego,
  PreguntaSchema,
  escenarioIaSchema,
  fichaCapacitacionIaSchema,
  PaqueteCapacitacionIaSchema,
  type PaqueteCapacitacionIa,
  CapsulaTeoriaSchema,
  z,
} from '@apollo/schemas';
import type { AiGatewayRequest, AiMessage } from './ai-gateway.types';
import { INSTRUCCION_ESPACIOS_IMAGEN } from './espacios-imagen';
import { ejemploPaqueteIa, REGLAS_FORMATO_PAQUETE_IA } from './paquete-ia.formato';
import { salidaEjemplo } from '../capacitaciones/propuesta-ia.ejemplos';
import { duracionCapsulaIaValida } from '../capsulas/capsulas-ia.politica';
import type { ModoPaqueteIa } from '../capacitaciones/paquete-ia.service';
export const instruccionIconos = [
  'En los pasos, elementos y opciones de los juegos, usa el campo opcional icono solo cuando aclare el concepto sin revelar la clave.',
  'Si no existe un símbolo adecuado, omite el campo. No inventes nombres.',
  'Valores permitidos para icono: ' + iconosJuego.join(', ') + '.',
].join(' ');

type Completar = (solicitud: Omit<AiGatewayRequest, 'empresaId'>) => Promise<string>;
export function jsonObjeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;
}
export function generarPaquete(
  completar: Completar,
  fuentes: { materialId: string; extension: string; texto: string; metadatos: unknown }[],
  modo: ModoPaqueteIa = 'COMPLETO',
  existentes?: { capsulas: string[]; preguntas: string[] },
  observarFallo?: (intento: number, errores: { ruta: string; mensaje: string }[]) => void,
): Promise<PaqueteCapacitacionIa> {
  const esquema = PaqueteCapacitacionIaSchema.superRefine((paquete, contexto) =>
    validarReferencias(paquete, fuentes, contexto),
  );
  let anterior = '';
  const generar = async (correcciones?: string) => {
    const messages: AiMessage[] = [
      {
        role: 'system',
        content: [
          'Eres un diseñador pedagógico de capacitaciones laborales en español.',
          'Usa exclusivamente el texto incluido en los materiales fuente; no uses conocimiento externo ni inventes datos.',
          `Devuelve un único objeto JSON con exactamente las mismas claves y tipos de este ejemplo, sin agregar otras. Reemplaza todos sus valores por contenido de los materiales: ${JSON.stringify(ejemploPaqueteIa(fuentes))}`,
          REGLAS_FORMATO_PAQUETE_IA,
          'En videos conserva las marcas de tiempo de las frases fuente. Incluye video.inicioSeg y video.finSeg dentro de la duración indicada y apóyate en esos timecodes; cada pregunta debe quedar dentro de su fragmento.',
          'Para PDF/PPT/PPTX incluye diapositivas.desde y diapositivas.hasta dentro del total de páginas.',
          'Cada pregunta debe incluir sourceReference: si la cápsula es de video, { videoTimestampStart, videoTimestampEnd } dentro del fragmento de la cápsula; si la cápsula es de diapositivas, { slideNumber } dentro de [desde, hasta].',
          'Los escenarios contienen una situación y opciones con consecuencias, sin afirmar una opción correcta si el material no lo indica.',
          'Los juegos sugeridos deben ser actividades de ordenar de 3 a 10 pasos, y solo pueden ordenar acciones que el material describa explícitamente.',
          `Agrega espaciosImagen dentro de cada objeto de juegos. ${INSTRUCCION_ESPACIOS_IMAGEN} ${instruccionIconos}`,
          'No agregues texto fuera del JSON.',
        ].join(' '),
      },
      {
        role: 'user',
        content: JSON.stringify(
          fuentes.map((fuente) => ({
            materialId: fuente.materialId,
            formato: fuente.extension,
            duracionSegundos: Number(jsonObjeto(fuente.metadatos)?.duracionSegundos) || undefined,
            totalDiapositivas:
              Number(
                jsonObjeto(fuente.metadatos)?.paginas ?? jsonObjeto(fuente.metadatos)?.diapositivas,
              ) || undefined,
            texto: fuente.texto,
          })),
        ),
      },
      ...(existentes
        ? [
            {
              role: 'user' as const,
              content: `Amplía el contenido existente sin repetirlo. Modo: ${modo}. Propón preguntas nuevas basadas en las fuentes y, si se solicitan cápsulas, temas o enfoques nuevos. Conserva el contrato JSON completo. Contenido que no debes repetir: ${JSON.stringify(existentes)}`,
            },
          ]
        : []),
      ...(correcciones
        ? [
            ...(anterior.trim() ? [{ role: 'assistant' as const, content: anterior }] : []),
            {
              role: 'user' as const,
              content: `La salida anterior no cumplió estos requisitos:\n${correcciones}\nCorrige esos errores y devuelve el JSON completo, sin texto adicional.`,
            },
          ]
        : []),
    ];
    anterior = await completar({
      operacion: 'GENERAR_PAQUETE_CAPACITACION',
      messages,
      maxTokens: 24_000,
      timeoutMs: 90_000,
      cacheAfterMessageIndex: 0,
    });
    return anterior;
  };
  return generarValidado(esquema, generar, observarFallo);
}

function validarReferencias(
  paquete: PaqueteCapacitacionIa,
  fuentes: { materialId: string; extension: string; metadatos: unknown }[],
  contexto: z.RefinementCtx,
) {
  const porMaterial = new Map(fuentes.map((fuente) => [fuente.materialId, fuente]));
  for (const [indiceCapsula, capsula] of paquete.capsulas.entries()) {
    const fuente = porMaterial.get(capsula.materialId);
    if (!fuente) {
      contexto.addIssue({
        code: 'custom',
        path: ['capsulas', indiceCapsula, 'materialId'],
        message: 'La cápsula citó un material que no fue enviado.',
      });
      continue;
    }
    if (capsula.video) {
      const duracion = Number(jsonObjeto(fuente.metadatos)?.duracionSegundos);
      if (
        !['mp4', 'mov'].includes(fuente.extension) ||
        !Number.isFinite(duracion) ||
        capsula.video.finSeg > duracion
      ) {
        contexto.addIssue({
          code: 'custom',
          path: ['capsulas', indiceCapsula, 'video'],
          message: 'El fragmento propuesto no corresponde a la duración del video fuente.',
        });
      }
      if (
        Number.isFinite(duracion) &&
        !duracionCapsulaIaValida(capsula.video.inicioSeg, capsula.video.finSeg)
      ) {
        contexto.addIssue({
          code: 'custom',
          path: ['capsulas', indiceCapsula, 'video'],
          message: 'Una cápsula generada debe durar entre 3 y 5 minutos.',
        });
      }
    }
    if (capsula.diapositivas) {
      const total = Number(
        jsonObjeto(fuente.metadatos)?.paginas ?? jsonObjeto(fuente.metadatos)?.diapositivas,
      );
      if (
        !['pdf', 'ppt', 'pptx'].includes(fuente.extension) ||
        !Number.isInteger(total) ||
        capsula.diapositivas.hasta > total
      ) {
        contexto.addIssue({
          code: 'custom',
          path: ['capsulas', indiceCapsula, 'diapositivas'],
          message: 'Las diapositivas propuestas no existen en el material fuente.',
        });
      }
    }
    for (const [indicePregunta, pregunta] of capsula.preguntas.entries()) {
      if (
        capsula.video &&
        pregunta.videoSecond !== undefined &&
        (pregunta.videoSecond < capsula.video.inicioSeg ||
          pregunta.videoSecond >= capsula.video.finSeg)
      ) {
        contexto.addIssue({
          code: 'custom',
          path: ['capsulas', indiceCapsula, 'preguntas', indicePregunta, 'videoSecond'],
          message: 'La pregunta quedó fuera de su fragmento de video.',
        });
      }
      const sr = pregunta.sourceReference;
      if (capsula.video) {
        if (
          sr?.videoTimestampStart === undefined ||
          sr?.videoTimestampEnd === undefined ||
          sr.videoTimestampStart < capsula.video.inicioSeg ||
          sr.videoTimestampEnd > capsula.video.finSeg ||
          sr.videoTimestampEnd <= sr.videoTimestampStart
        ) {
          contexto.addIssue({
            code: 'custom',
            path: ['capsulas', indiceCapsula, 'preguntas', indicePregunta, 'sourceReference'],
            message:
              'Cada pregunta de video requiere sourceReference con videoTimestampStart y videoTimestampEnd dentro del fragmento.',
          });
        }
      } else if (capsula.diapositivas) {
        if (
          sr?.slideNumber === undefined ||
          sr.slideNumber < capsula.diapositivas.desde ||
          sr.slideNumber > capsula.diapositivas.hasta
        ) {
          contexto.addIssue({
            code: 'custom',
            path: ['capsulas', indiceCapsula, 'preguntas', indicePregunta, 'sourceReference'],
            message:
              'Cada pregunta de diapositivas requiere sourceReference.slideNumber dentro del rango de la cápsula.',
          });
        }
      }
    }
  }
}

const TOLERANCIA_CORTE_SEG = 0.001;
const LONGITUD_MAX_TITULO = 120;
const LONGITUD_MAX_RESUMEN = 1000;

export function corteTranscripcionValido(
  corte: number,
  segmentos: Array<{ inicioSeg: number; finSeg: number }>,
  duracionVideo?: number,
) {
  const coincidente = segmentos.some(
    (segmento) =>
      Math.abs(corte - segmento.inicioSeg) <= TOLERANCIA_CORTE_SEG ||
      Math.abs(corte - segmento.finSeg) <= TOLERANCIA_CORTE_SEG,
  );
  return (
    coincidente ||
    Math.abs(corte) <= TOLERANCIA_CORTE_SEG ||
    (duracionVideo !== undefined && Math.abs(corte - duracionVideo) <= TOLERANCIA_CORTE_SEG)
  );
}

function salidaCapsulasSchema(
  duracionVideo: number,
  minimo: number,
  maximo: number,
  segmentos: Array<{ inicioSeg: number; finSeg: number }>,
) {
  return z
    .object({ capsulas: z.array(CapsulaTeoriaSchema).min(minimo).max(maximo) })
    .strict()
    .superRefine(({ capsulas }, ctx) => {
      let anterior = 0;
      for (const [indice, capsula] of capsulas.entries()) {
        const inicio = capsula.sourceReference.videoTimestampStart;
        const fin = capsula.sourceReference.videoTimestampEnd;
        if (inicio === undefined || fin === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference'],
            message: 'Cada cápsula requiere inicio y fin del video.',
          });
          continue;
        }
        if (capsula.title.length > LONGITUD_MAX_TITULO)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'title'],
            message: `El título admite hasta ${LONGITUD_MAX_TITULO} caracteres.`,
          });
        if (capsula.summaryText.length > LONGITUD_MAX_RESUMEN)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'summaryText'],
            message: `El resumen admite hasta ${LONGITUD_MAX_RESUMEN} caracteres.`,
          });
        if (capsula.questions.length !== 1)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions'],
            message: 'Cada cápsula requiere exactamente una pregunta de control.',
          });
        if (capsula.questions[0]?.type !== 'OPCION_UNICA')
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions', 0, 'type'],
            message: 'La pregunta de control debe ser de opción única.',
          });
        if (capsula.scenarios.length)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'scenarios'],
            message: 'La propuesta de HU-24 no genera escenarios.',
          });
        if (!duracionCapsulaIaValida(inicio, fin))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference'],
            message: 'Cada cápsula debe durar entre 180 y 300 segundos.',
          });
        if (fin > duracionVideo)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampEnd'],
            message: 'El corte no puede superar la duración del video.',
          });
        if (Math.abs(inicio - anterior) > TOLERANCIA_CORTE_SEG)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampStart'],
            message: 'Las cápsulas deben cubrir el video en orden y sin huecos.',
          });
        if (!corteTranscripcionValido(inicio, segmentos, duracionVideo))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampStart'],
            message:
              'El inicio de la cápsula debe coincidir con el inicio o fin de una frase de la transcripción.',
          });
        if (!corteTranscripcionValido(fin, segmentos, duracionVideo))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampEnd'],
            message:
              'El fin de la cápsula debe coincidir con el inicio o fin de una frase de la transcripción.',
          });
        const pregunta = capsula.questions[0];
        if (
          pregunta?.videoSecond !== undefined &&
          (pregunta.videoSecond < inicio || pregunta.videoSecond > fin - 1)
        )
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions', 0, 'videoSecond'],
            message: 'La pregunta debe aparecer dentro de su fragmento.',
          });
        const sr = pregunta?.sourceReference;
        if (
          sr?.videoTimestampStart === undefined ||
          sr?.videoTimestampEnd === undefined ||
          sr.videoTimestampStart < inicio ||
          sr.videoTimestampEnd > fin ||
          sr.videoTimestampEnd <= sr.videoTimestampStart
        )
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions', 0, 'sourceReference'],
            message:
              'Cada pregunta requiere sourceReference con videoTimestampStart y videoTimestampEnd dentro de su fragmento.',
          });
        anterior = fin;
      }
      if (
        capsulas.length &&
        Math.abs(capsulas[capsulas.length - 1].sourceReference.videoTimestampEnd! - duracionVideo) >
          TOLERANCIA_CORTE_SEG
      )
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['capsulas'],
          message: 'Las cápsulas deben cubrir hasta el final del video.',
        });
    });
}

export function generarCapsulas(
  completar: Completar,
  duracionVideo: number,
  minimo: number,
  maximo: number,
  segmentos: { inicioSeg: number; finSeg: number; texto: string }[],
) {
  return generarValidado(
    salidaCapsulasSchema(duracionVideo, minimo, maximo, segmentos),
    async (correcciones) => {
      const messages: AiMessage[] = [
        {
          role: 'system',
          content: [
            'Eres un editor pedagógico de videos de capacitación laboral en español.',
            'Divide el video completo en cápsulas consecutivas de 3 a 5 minutos, sin solapamientos ni huecos.',
            'Coloca los cortes en pausas o cambios de tema observables en los segmentos temporizados.',
            'Devuelve JSON con { "capsulas": [...] }. Cada cápsula debe incluir title, sourceReference.videoTimestampStart, sourceReference.videoTimestampEnd, summaryText, exactamente una pregunta en questions y scenarios: [].',
            'La pregunta debe ser OPCION_UNICA, con una respuesta correcta, distractores plausibles y explicación basada solo en la transcripción. Incluye videoSecond dentro del fragmento.',
            'En cada pregunta incluye sourceReference con videoTimestampStart y videoTimestampEnd indicando el tramo exacto de la transcripción dentro del fragmento que la origina.',
            'No inventes información que no aparezca en la transcripción. No agregues texto fuera del JSON.',
          ].join(' '),
        },
        {
          role: 'user',
          content: JSON.stringify({
            duracionVideoSeg: duracionVideo,
            cantidadMinima: minimo,
            cantidadMaxima: maximo,
            segmentos: segmentos,
          }),
        },
        ...(correcciones
          ? [
              {
                role: 'user' as const,
                content: `La propuesta anterior no cumplió estos requisitos:\n${correcciones}\nCorrige la respuesta y devuelve únicamente el JSON requerido.`,
              },
            ]
          : []),
      ];

      return completar({
        operacion: 'GENERAR_CAPSULAS',
        messages,
        maxTokens: 24_000,
        timeoutMs: 90_000,
        cacheAfterMessageIndex: 0,
      });
    },
  );
}
export function regenerarPregunta(
  completar: Completar,
  tipoObjetivo: string,
  textoFuente: string,
  anterior: string,
  hermanas: { enunciado: string }[],
  instruccion?: string,
) {
  const esquema = PreguntaSchema.refine((preg) => preg.type === tipoObjetivo, {
    path: ['type'],
    message: `La pregunta regenerada debe ser de tipo ${tipoObjetivo}.`,
  });
  const formatoTipo =
    tipoObjetivo === 'VERDADERO_FALSO'
      ? 'Devuelve únicamente un objeto JSON válido con: id, type ("VERDADERO_FALSO"), questionText, options (exactamente 2 objetos: {id: "v", text: "Verdadero"} y {id: "f", text: "Falso"}), correctOptionIds (exactamente 1 id: ["v"] o ["f"]) y explanation.'
      : tipoObjetivo === 'OPCION_MULTIPLE'
        ? 'Devuelve únicamente un objeto JSON válido con: id, type ("OPCION_MULTIPLE"), questionText, options (3 a 6 objetos {id, text}, preferentemente 4), correctOptionIds (al menos 2 ids, dejando al menos 1 opción incorrecta) y explanation.'
        : 'Devuelve únicamente un objeto JSON válido con: id, type ("OPCION_UNICA"), questionText, options (2 a 6 objetos {id, text}, preferentemente 4), correctOptionIds (exactamente 1 id) y explanation.';

  return generarValidado(esquema, async (correcciones) => {
    const messages: AiMessage[] = [
      {
        role: 'system',
        content: [
          `Eres un evaluador pedagógico en español. Regenera una única pregunta de evaluación de tipo ${tipoObjetivo} basada exclusivamente en el fragmento fuente.`,
          'No repitas la pregunta anterior ni los enunciados de las preguntas hermanas.',
          formatoTipo,
          'No agregues texto fuera del JSON.',
        ].join(' '),
      },
      {
        role: 'user',
        content: JSON.stringify({
          fuente: textoFuente,
          preguntaAnterior: anterior,
          preguntasHermanas: hermanas.map((h) => h.enunciado),
          ...(instruccion ? { instruccionUsuario: instruccion } : {}),
        }),
      },
      ...(correcciones
        ? [
            {
              role: 'user' as const,
              content: `La respuesta anterior no cumplió el formato:\n${correcciones}\nCorrige y devuelve únicamente el JSON requerido.`,
            },
          ]
        : []),
    ];
    return completar({
      operacion: 'REGENERAR_PREGUNTA',
      messages,
      maxTokens: 2000,
      timeoutMs: 45_000,
    });
  });
}
export function generarEscenario(
  completar: Completar,
  tema: string,
  curso: { titulo: string; descripcion: string | null; categoria: string | null },
) {
  return generarValidado(escenarioIaSchema, async (correcciones) => {
    const messages = [
      {
        role: 'system' as const,
        content: [
          'Eres un diseñador de capacitaciones laborales en español. Crea un juego de decisión para un trabajador. Devuelve únicamente JSON válido con templateId decision_scenario, version 1.1, config y data. data.opciones debe tener entre 2 y 4 opciones globales, cada opción con id, texto y consecuencia. data.items debe tener situaciones con id, texto, opcionesIds y correctaId, y cada situación puede usar entre 2 y 4 opciones; cada item debe incluir explanation. Toda consecuencia debe explicar qué ocurre al elegir esa opción. No inventes datos fuera del tema ni declares una única opción correcta si el material no la determina.',
          'En config incluye pointsPerHit (puntos por acierto), passingScore (puntaje mínimo) y requireCompletion (booleano). Usa 1 punto por acierto y un mínimo entre 1 y el número de situaciones. Para una situación usa {"pointsPerHit":1,"passingScore":1,"requireCompletion":true}.',
          `Agrega espaciosImagen al mismo nivel que data. ${INSTRUCCION_ESPACIOS_IMAGEN} ${instruccionIconos}`,
        ].join(' '),
      },
      {
        role: 'user' as const,
        content: JSON.stringify({
          tema,
          curso: {
            titulo: curso.titulo,
            descripcion: curso.descripcion,
            categoria: curso.categoria,
          },
          formato: 'decision_scenario con 2-4 opciones globales y al menos una situación editable.',
        }),
      },
      ...(correcciones
        ? [
            {
              role: 'user' as const,
              content: `Corrige la salida anterior:\n${correcciones}\nDevuelve únicamente el JSON válido de decision_scenario.`,
            },
          ]
        : []),
    ];
    return completar({
      operacion: 'GENERAR_ESCENARIO',
      messages,
      maxTokens: 6000,
      timeoutMs: 60000,
      cacheAfterMessageIndex: 0,
    });
  });
}
export function generarPropuesta(
  completar: Completar,
  tema: string,
  anterior?: string,
  correcciones?: string,
) {
  const messages = mensajesPropuesta(tema);
  if (anterior !== undefined && correcciones !== undefined)
    messages.push(
      { role: 'assistant', content: anterior },
      {
        role: 'user',
        content: `Corrige estos errores de validación y devuelve el JSON completo:\n${correcciones}`,
      },
    );
  return completar({
    operacion: 'GENERAR_CAPACITACION',
    messages,
    maxTokens: 3500,
    timeoutMs: 25_000,
  });
}

export function plantillaPropuesta(tema: string) {
  const solicitud = tema
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/juego de clasificacion/.test(solicitud)) return 'classify_blocks';
  if (/juego de emparejamiento/.test(solicitud)) return 'match_pairs';
  if (/juego de verdadero (o|y) falso/.test(solicitud)) return 'true_false';
  if (/juego de decision/.test(solicitud)) return 'decision_scenario';
  return 'drag_drop_blocks';
}
function mensajesPropuesta(tema: string): AiMessage[] {
  const plantilla = plantillaPropuesta(tema);
  const base = salidaEjemplo(
    {
      titulo: 'Inducción en seguridad',
      descripcion: 'Identificación de peligros',
      categoria: 'SST',
      duracionMinutos: 15,
      notaMinima: 11,
      intentos: 1,
    },
    'valido',
    false,
    { todosLosMinijuegos: true },
  );
  const curso = JSON.parse(base) as { juegos: { contenido: { templateId: string } }[] };
  curso.juegos = curso.juegos.filter((j) => j.contenido.templateId === plantilla);
  const ejemplo = JSON.stringify(curso);
  return [
    {
      role: 'system',
      content: `Genera en español una capacitación laboral sobre el tema solicitado. Devuelve solo JSON sin Markdown. Respeta esta estructura y adapta todo el contenido al tema: ${ejemplo}. Usa 1 a 3 cápsulas de texto con preguntas de opción única (cuatro alternativas plausibles cuando el material lo permita) y exactamente un juego de plantilla ${plantilla}. Conserva la estructura del juego mostrado, con claves y explicaciones sustentadas en el tema. No incluyas referencias a videos ni inventes URLs. Agrega espaciosImagen dentro de juegos[].contenido. ${INSTRUCCION_ESPACIOS_IMAGEN} ${instruccionIconos}`,
    },
    { role: 'user', content: tema },
  ];
}

export function generarFicha(completar: Completar, tema: string) {
  return generarValidado(fichaCapacitacionIaSchema, async (correcciones) => {
    const messages: AiMessage[] = [
      {
        role: 'system',
        content:
          'Redacta en español una ficha editable para capacitación laboral. Devuelve solo un objeto JSON con titulo, descripcion, categoria y duracionMinutos (entero positivo). Usa el mensaje del usuario como tema y contexto.',
      },
      { role: 'user', content: tema },
      ...(correcciones
        ? [
            {
              role: 'user' as const,
              content: `La respuesta anterior no cumplió el esquema JSON requerido:\n${correcciones}\nCorrige esos errores y devuelve únicamente el objeto JSON válido.`,
            },
          ]
        : []),
    ];

    return completar({
      operacion: 'GENERAR_CAPACITACION',
      messages,
      maxTokens: 800,
      timeoutMs: 20_000,
    });
  });
}
