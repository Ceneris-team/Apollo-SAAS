import type { CrearCapacitacion, EjemploPropuestaIa, seleccionSchema } from '@apollo/schemas';

type Seleccion = ReturnType<typeof seleccionSchema.parse>;
type DatosSeleccion = Seleccion['data'];

function juegoSeleccion(
  titulo: string,
  templateId: Seleccion['templateId'],
  opciones: DatosSeleccion['opciones'],
  preguntas: Omit<DatosSeleccion['items'][number], 'opcionesIds'>[],
  passingScore: number,
) {
  const opcionesIds = opciones.map(({ id }) => id);
  return {
    titulo,
    contenido: {
      templateId,
      version: templateId === 'decision_scenario' ? '1.1' : '1.0',
      config: { pointsPerHit: 1, passingScore, requireCompletion: true },
      data: {
        opciones,
        items: preguntas.map((pregunta) => ({ ...pregunta, opcionesIds })),
        ...(templateId === 'true_false' ? { segundos: 20 } : {}),
      },
    },
  };
}

const minijuegosComplementarios = [
  juegoSeleccion(
    'Clasifica las condiciones de trabajo',
    'classify_blocks',
    [
      { id: 'segura', texto: 'Condición segura', icono: 'shield-check' },
      { id: 'riesgo', texto: 'Condición de riesgo', icono: 'triangle-alert' },
    ],
    [
      {
        id: 'salida',
        texto: 'Salida de emergencia despejada',
        correctaId: 'segura',
        explanation: 'Una salida despejada permite evacuar sin obstáculos.',
      },
      {
        id: 'cable',
        texto: 'Cable con aislamiento deteriorado',
        correctaId: 'riesgo',
        explanation: 'El aislamiento deteriorado puede dejar conductores expuestos.',
      },
      {
        id: 'equipo',
        texto: 'Herramienta inspeccionada y en buen estado',
        correctaId: 'segura',
        explanation: 'La inspección previa ayuda a detectar defectos antes de usar la herramienta.',
      },
      {
        id: 'derrame',
        texto: 'Derrame en una zona de paso',
        correctaId: 'riesgo',
        explanation: 'Un derrame en el paso puede causar un resbalón.',
      },
    ],
    3,
  ),
  juegoSeleccion(
    'Empareja cada zona del cuerpo con su protección',
    'match_pairs',
    [
      { id: 'casco', texto: 'Casco de seguridad', icono: 'hard-hat' },
      { id: 'lentes', texto: 'Lentes de seguridad', icono: 'glasses' },
      { id: 'guantes', texto: 'Guantes de protección', icono: 'hand' },
      { id: 'orejeras', texto: 'Protectores auditivos', icono: 'headphones' },
    ],
    [
      {
        id: 'cabeza',
        texto: 'Cabeza',
        correctaId: 'casco',
        explanation: 'El casco protege la cabeza de impactos según el riesgo y el tipo de casco.',
      },
      {
        id: 'ojos',
        texto: 'Ojos',
        icono: 'eye',
        correctaId: 'lentes',
        explanation:
          'Los lentes de seguridad ayudan a proteger los ojos de partículas proyectadas.',
      },
      {
        id: 'manos',
        texto: 'Manos',
        correctaId: 'guantes',
        explanation: 'Elige guantes adecuados al riesgo de la tarea.',
      },
      {
        id: 'oidos',
        texto: 'Oídos',
        icono: 'ear',
        correctaId: 'orejeras',
        explanation: 'La protección auditiva reduce la exposición al ruido.',
      },
    ],
    3,
  ),
  juegoSeleccion(
    'Verdadero o falso sobre los controles de seguridad',
    'true_false',
    [
      { id: 'verdadero', texto: 'Verdadero', icono: 'circle-check' },
      { id: 'falso', texto: 'Falso', icono: 'circle-x' },
    ],
    [
      {
        id: 'revisar',
        texto: 'Debes verificar los controles de seguridad antes de iniciar la tarea.',
        correctaId: 'verdadero',
        explanation: 'Verifica los controles antes de exponerte al peligro.',
      },
      {
        id: 'obstruir',
        texto:
          'Puedes almacenar materiales frente a una salida de emergencia si es por poco tiempo.',
        correctaId: 'falso',
        explanation: 'Las salidas de emergencia deben permanecer despejadas.',
      },
      {
        id: 'reportar',
        texto: 'Si detectas un equipo dañado, debes reportarlo antes de utilizarlo.',
        correctaId: 'verdadero',
        explanation: 'Reporta el daño y evita usar el equipo hasta que se revise.',
      },
      {
        id: 'omitir',
        texto: 'Con experiencia puedes omitir la inspección previa de tus herramientas.',
        correctaId: 'falso',
        explanation: 'La inspección previa aplica independientemente de la experiencia.',
      },
      {
        id: 'delimitar',
        texto:
          'Una zona de trabajo debe delimitarse antes de iniciar cuando existe riesgo para peatones.',
        correctaId: 'verdadero',
        explanation:
          'La delimitación reduce la exposición de otras personas a los riesgos de la tarea.',
      },
    ],
    3,
  ),
  juegoSeleccion(
    'Decide qué hacer antes de continuar',
    'decision_scenario',
    [
      {
        id: 'detener',
        texto: 'Detener el inicio y reportar la condición',
        consecuencia: 'El equipo revisa el daño antes de que alguien use la herramienta.',
        icono: 'triangle-alert',
      },
      {
        id: 'iniciar',
        texto: 'Iniciar con los controles establecidos',
        consecuencia: 'La tarea comienza con los riesgos y controles ya verificados.',
        icono: 'shield-check',
      },
      {
        id: 'posponer',
        texto: 'Continuar y dejar la revisión para el final',
        consecuencia: 'La condición peligrosa permanece sin revisar durante la tarea.',
      },
    ],
    [
      {
        id: 'enchufe',
        texto:
          'Antes de conectar una herramienta, encuentras que su enchufe está dañado. ¿Qué haces?',
        correctaId: 'detener',
        explanation: 'El daño debe reportarse antes de que la herramienta se conecte o utilice.',
      },
      {
        id: 'listo',
        texto:
          'La herramienta está operativa, el área está delimitada y tu equipo verificó los controles. ¿Qué haces?',
        correctaId: 'iniciar',
        explanation:
          'Puedes empezar aplicando los controles verificados y siguiendo el procedimiento de trabajo.',
      },
      {
        id: 'barrera',
        texto: 'Falta la barrera prevista para separar la tarea de una zona peatonal. ¿Qué haces?',
        correctaId: 'detener',
        explanation: 'El control debe estar implementado antes del inicio de la tarea.',
      },
    ],
    2,
  ),
];

export function salidaEjemplo(
  ficha: CrearCapacitacion,
  ejemplo: EjemploPropuestaIa,
  reintento: boolean,
  { todosLosMinijuegos = false } = {},
) {
  const invalida = ejemplo === 'invalido' || (ejemplo === 'recuperable' && !reintento);
  return JSON.stringify({
    ficha,
    capsulas: [
      {
        title: 'Identificar riesgos antes de trabajar',
        sourceReference: {},
        summaryText:
          'Revisa el área, identifica los peligros de la tarea y confirma los controles con tu equipo antes de empezar.',
        scenarios: [],
        questions: [
          {
            id: 'control-previo',
            type: 'OPCION_UNICA',
            questionText: '¿Qué debes hacer antes de empezar la tarea?',
            options: [
              { id: 'evaluar', text: 'Revisar los riesgos y confirmar los controles.' },
              { id: 'empezar', text: 'Empezar y revisar los riesgos al terminar.' },
            ],
            correctOptionIds: [invalida ? 'opcion-inexistente' : 'evaluar'],
            explanation: 'Los controles se verifican antes de iniciar la tarea.',
          },
        ],
      },
    ],
    juegos: [
      {
        titulo: 'Ordena la preparación de la tarea',
        contenido: {
          templateId: 'drag_drop_blocks',
          espaciosImagen: [
            {
              id: 'foto-1',
              descripcion:
                'Foto de un área de trabajo despejada para el paso de inspección inicial.',
            },
          ],
          version: '1.0',
          config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
          data: {
            steps: [
              {
                id: 'riesgos',
                texto: 'Identifica los riesgos',
                explanation: 'Empieza con la evaluación de la tarea.',
              },
              {
                id: 'controles',
                texto: 'Confirma los controles',
                explanation: 'Verifica que puedan aplicarse.',
              },
              {
                id: 'inicia',
                texto: 'Inicia el trabajo',
                explanation: 'Empieza con los controles verificados.',
              },
            ],
          },
        },
      },
      ...(todosLosMinijuegos ? minijuegosComplementarios : []),
    ],
  });
}
