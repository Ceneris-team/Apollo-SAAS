import { BadRequestException, ValidationPipe, type ValidationError } from '@nestjs/common';
import { ValidateIf } from 'class-validator';

/**
 * DEF-98 (HU-19): campo que puede omitirse, pero que no admite `null`.
 * `@IsOptional()` salta la validación tanto con `undefined` como con `null`, de
 * modo que un `null` explícito llegaba al servicio y Prisma lo rechazaba con un
 * 500. Con esta condición el campo solo se salta si viene ausente; un `null`
 * se valida y responde 400 con el mensaje del criterio de DEF-66.
 * Para los pocos campos donde `null` significa algo (p. ej. «hasta el final»)
 * se sigue usando `@IsOptional()`.
 */
export const Opcional = () => ValidateIf((_objeto, valor) => valor !== undefined);

/**
 * OBS-24 / OBS-26: los DTO que no traen mensaje propio responden con el texto
 * por defecto de class-validator, en inglés («titulo should not be empty»).
 * Aquí se traducen al español; los mensajes propios (ya en español) se dejan
 * tal cual. Se reconoce el texto por defecto por su forma, así que una nueva
 * regla sin traducción solo conserva el mensaje original.
 */
type Traduccion = [RegExp, (campo: string, valor: string) => string];

const TRADUCCIONES: Traduccion[] = [
  [/^property (\S+) should not exist$/, (c) => `El campo «${c}» no está permitido.`],
  [/^All (\S+)'s elements must be unique$/, (c) => `«${c}» no puede tener elementos repetidos.`],
  [
    /^nested property (\S+) must be either object or array$/,
    (c) => `«${c}» debe ser un objeto o una lista.`,
  ],
  [/^(\S+) should not be empty$/, (c) => `«${c}» es obligatorio.`],
  [/^(\S+) should not be null or undefined$/, (c) => `«${c}» es obligatorio.`],
  [
    /^(\S+) must be shorter than or equal to (\d+) characters$/,
    (c, v) => `«${c}» admite hasta ${v} caracteres.`,
  ],
  [
    /^(\S+) must be longer than or equal to (\d+) characters$/,
    (c, v) => `«${c}» debe tener al menos ${v} caracteres.`,
  ],
  [/^(\S+) must be an integer number$/, (c) => `«${c}» debe ser un número entero.`],
  [
    /^(\S+) must be a number conforming to the specified constraints$/,
    (c) => `«${c}» debe ser un número.`,
  ],
  [/^(\S+) must be a number string$/, (c) => `«${c}» debe ser un número.`],
  [/^(\S+) must be a positive number$/, (c) => `«${c}» debe ser un número positivo.`],
  [/^(\S+) must not be less than (\S+)$/, (c, v) => `«${c}» no puede ser menor que ${v}.`],
  [/^(\S+) must not be greater than (\S+)$/, (c, v) => `«${c}» no puede ser mayor que ${v}.`],
  [/^(\S+) must be a string$/, (c) => `«${c}» debe ser un texto.`],
  [/^(\S+) must be a boolean value$/, (c) => `«${c}» debe ser verdadero o falso.`],
  [/^(\S+) must be a UUID$/, (c) => `«${c}» no es un identificador válido.`],
  [/^(\S+) must be an array$/, (c) => `«${c}» debe ser una lista.`],
  [/^(\S+) must be an object$/, (c) => `«${c}» debe ser un objeto.`],
  [
    /^(\S+) must be one of the following values: (.*)$/,
    (c, v) => `«${c}» debe ser uno de estos valores: ${v}.`,
  ],
  [/^(\S+) must be a valid enum value$/, (c) => `«${c}» no tiene un valor permitido.`],
  [
    /^(\S+) must contain at least (\d+) elements?$/,
    (c, v) => `«${c}» debe tener al menos ${v} elementos.`,
  ],
  [
    /^(\S+) must contain no more than (\d+) elements?$/,
    (c, v) => `«${c}» admite hasta ${v} elementos.`,
  ],
  [/^(\S+) must match .* regular expression$/, (c) => `«${c}» no tiene el formato esperado.`],
  [/^(\S+) must be a Date instance$/, (c) => `«${c}» debe ser una fecha.`],
  [/^(\S+) must be a valid ISO 8601 date string$/, (c) => `«${c}» debe ser una fecha válida.`],
  [/^(\S+) must be an email$/, (c) => `«${c}» debe ser un correo electrónico válido.`],
  [/^(\S+) must be a URL address$/, (c) => `«${c}» debe ser una URL válida.`],
  [/^(\S+) must be a hexadecimal color$/, (c) => `«${c}» debe ser un color hexadecimal.`],
];

/** Traduce un mensaje por defecto; `ruta` reemplaza al nombre del campo (p. ej. «partes.0.numero»). */
export function traducirMensaje(mensaje: string, ruta?: string): string {
  const cadaUno = /^each value in (.+)$/.exec(mensaje);
  const texto = cadaUno ? cadaUno[1] : mensaje;
  for (const [patron, traducir] of TRADUCCIONES) {
    const m = patron.exec(texto);
    if (!m) continue;
    const campo = ruta ?? m[1];
    const traducido = traducir(campo, m[2] ?? '');
    return cadaUno
      ? `Cada elemento de ${traducido.charAt(0).toLowerCase()}${traducido.slice(1)}`
      : traducido;
  }
  return mensaje;
}

/** Reglas que dicen que el campo falta: su mensaje es el que se muestra si viene vacío. */
const REGLAS_OBLIGATORIO = ['isDefined', 'isNotEmpty'];
/**
 * Orden en que se informa la primera regla que falla de un campo con valor: primero
 * lo que no está permitido, después el tipo y al final los rangos y formatos.
 */
const PRIORIDAD = [
  'whitelistValidation',
  ...REGLAS_OBLIGATORIO,
  'isString',
  'isInt',
  'isNumber',
  'isNumberString',
  'isBoolean',
  'isUuid',
  'isArray',
  'isObject',
  'isEnum',
  'isIn',
  'isDate',
  'isDateString',
  'isIso8601',
];
const prioridad = (regla: string) => {
  const i = PRIORIDAD.indexOf(regla);
  return i === -1 ? PRIORIDAD.length : i;
};

const vacio = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());

/**
 * DEF-66 (HU-19): un solo mensaje claro por campo. Si el campo falta o viene
 * vacío, «… es obligatorio» (o el mensaje propio de esa regla), no todas sus
 * reglas («no puede ser menor que 0», «debe ser un número entero»…). Si trae un
 * valor, la regla más básica que incumple (primero el tipo, luego el rango).
 * DEF-99: un texto vacío en un campo que el DTO no marcó como obligatorio
 * responde la regla que incumple, para no contradecir que es opcional.
 */
function mensajeDelCampo(e: ValidationError, ruta: string, anidado: boolean): string | null {
  const reglas = Object.entries(e.constraints ?? {});
  if (!reglas.length) return null;
  const campo = anidado ? ruta : undefined;
  if (vacio(e.value) && !e.constraints?.whitelistValidation) {
    const obligatorio = reglas.find(([regla]) => REGLAS_OBLIGATORIO.includes(regla));
    if (obligatorio) return traducirMensaje(obligatorio[1], campo);
    // Un mensaje propio del DTO (ya en español) se respeta: el DTO lo eligió a propósito.
    const propio = reglas.find(([, m]) => traducirMensaje(m) === m);
    if (propio) return propio[1];
    // DEF-99 (HU-19): el DTO no declaró el campo como obligatorio (no hay
    // @IsNotEmpty ni mensaje propio). Si lo que llegó es un texto vacío puede
    // tratarse de un campo opcional, y «… es obligatorio» lo contradiría: se
    // informa la regla que incumple («… no es un identificador válido»). Un
    // campo ausente o nulo sí se informa como obligatorio.
    if (typeof e.value !== 'string') return `«${ruta}» es obligatorio.`;
  }
  const [, mensaje] = [...reglas].sort(([a], [b]) => prioridad(a) - prioridad(b))[0];
  return traducirMensaje(mensaje, campo);
}

/** Aplana los errores (incluidos los anidados) en mensajes en español, uno por campo. */
export function mensajesValidacion(errores: ValidationError[], padre?: string): string[] {
  return errores.flatMap((e) => {
    const ruta = padre ? `${padre}.${e.property}` : e.property;
    const propio = mensajeDelCampo(e, ruta, !!padre);
    return [...(propio ? [propio] : []), ...mensajesValidacion(e.children ?? [], ruta)];
  });
}

/** El mismo pipe para la aplicación y las pruebas e2e. */
export function crearValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    // Sin repetir: un campo ausente puede fallar varias reglas con el mismo mensaje.
    exceptionFactory: (errores) =>
      new BadRequestException([...new Set(mensajesValidacion(errores))]),
  });
}
