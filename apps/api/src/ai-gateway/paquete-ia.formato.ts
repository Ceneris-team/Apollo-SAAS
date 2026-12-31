import type { PaqueteCapacitacionIa } from '@apollo/schemas';
import {
  DURACION_MAX_CAPSULA_IA_SEG,
  DURACION_MIN_CAPSULA_IA_SEG,
} from '../capsulas/capsulas-ia.politica';

type CapsulaPaquete = PaqueteCapacitacionIa['capsulas'][number];

const pregunta = {
  id: 'pregunta-1',
  type: 'OPCION_UNICA',
  questionText: 'Texto de la pregunta',
  options: [
    { id: 'a', text: 'Primera opción' },
    { id: 'b', text: 'Segunda opción' },
    { id: 'c', text: 'Tercera opción' },
    { id: 'd', text: 'Cuarta opción' },
  ],
  correctOptionIds: ['c'],
  explanation: 'Por qué esa opción es correcta según el material',
} satisfies CapsulaPaquete['preguntas'][number];

const capsulaDocumento: CapsulaPaquete = {
  materialId: '00000000-0000-4000-8000-000000000001',
  titulo: 'Título de la cápsula',
  resumen: 'Resumen de la cápsula',
  diapositivas: { desde: 1, hasta: 2 },
  preguntas: [{ ...pregunta, sourceReference: { slideNumber: 1 } }],
};

const capsulaVideo: CapsulaPaquete = {
  materialId: '00000000-0000-4000-8000-000000000002',
  titulo: 'Título de la cápsula',
  resumen: 'Resumen de la cápsula',
  video: { inicioSeg: 0, finSeg: 240 },
  preguntas: [
    {
      ...pregunta,
      videoSecond: 60,
      sourceReference: { videoTimestampStart: 30, videoTimestampEnd: 60 },
    },
  ],
};

/** Ejemplo con las claves exactas de PaqueteCapacitacionIaSchema, según los formatos del curso. */
export function ejemploPaqueteIa(fuentes: { extension: string }[]): PaqueteCapacitacionIa {
  const esVideo = ({ extension }: { extension: string }) => ['mp4', 'mov'].includes(extension);
  const hayVideo = fuentes.some(esVideo);
  const hayDocumento = !hayVideo || fuentes.some((fuente) => !esVideo(fuente));
  return {
    resumen: 'Resumen general de la capacitación',
    capsulas: [...(hayDocumento ? [capsulaDocumento] : []), ...(hayVideo ? [capsulaVideo] : [])],
    escenarios: [
      {
        situacion: 'Situación que describe el material',
        opciones: [
          { eleccion: 'Primera decisión posible', consecuencia: 'Qué ocurre con esa decisión' },
          { eleccion: 'Segunda decisión posible', consecuencia: 'Qué ocurre con esa decisión' },
        ],
      },
    ],
    juegos: [
      {
        titulo: 'Título del juego',
        descripcion: 'Qué debe ordenar el trabajador',
        espaciosImagen: [{ id: 'foto-1', descripcion: 'Qué debe verse en la foto y en qué paso' }],
        pasos: [
          { texto: 'Primer paso', explicacion: 'Por qué va primero' },
          { texto: 'Segundo paso', explicacion: 'Por qué va segundo' },
          { texto: 'Tercer paso', explicacion: 'Por qué va tercero' },
        ],
      },
    ],
  };
}

/** Reglas que la validación exige y que el ejemplo no puede mostrar por sí solo. */
export const REGLAS_FORMATO_PAQUETE_IA = [
  'Cada cápsula usa el materialId de un material de entrada y lleva solo video o solo diapositivas, según el formato de ese material.',
  `Cada cápsula de video debe durar entre ${DURACION_MIN_CAPSULA_IA_SEG} y ${DURACION_MAX_CAPSULA_IA_SEG} segundos; videoSecond debe ser mayor o igual a inicioSeg y menor que finSeg.`,
  'En cada pregunta, type siempre es "OPCION_UNICA", los id de options no se repiten, sus textos son distintos y correctOptionIds contiene exactamente un id de options. Varía la posición de la opción correcta.',
  'Cantidades: 1 a 10 preguntas por cápsula, 2 a 6 options por pregunta, 2 a 5 opciones por escenario, hasta 20 escenarios y hasta 10 juegos. En total, hasta 50 elementos entre cápsulas, escenarios y juegos, y hasta 100 preguntas.',
  'Máximo de caracteres: resumen general 5000; titulo 120; resumen de cápsula 1000; questionText 500; text 200; explanation 1000; situacion 2000; eleccion 500; consecuencia 1000; descripcion del juego 1000; texto de cada paso 200; explicacion 1000.',
  'Si el material no permite escenarios o juegos, devuelve esa lista vacía. Escribe pasos en el orden correcto. El campo icono solo puede ir dentro de los objetos de pasos.',
].join(' ');
