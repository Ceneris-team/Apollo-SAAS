import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { ErrorGeneracionInvalida, generarValidado, type z } from '@apollo/schemas';

/** Sonnet por defecto: la HU-27 pide un modelo de mayor capacidad para los escenarios. */
export const MODELO_POR_DEFECTO = 'claude-sonnet-5-5';

export interface PedidoJson<T> {
  /** Nombre corto para los logs (p. ej. "escenario"). */
  tarea: string;
  modelo: string;
  sistema: string;
  usuario: string;
  /** JSON Schema para la salida estructurada (sin límites de longitud ni de cantidad). */
  esquemaJson: Record<string, unknown>;
  /** Reglas completas: lo que el JSON Schema no expresa se revisa aquí y se pide corregir. */
  esquema: z.ZodType<T>;
  esfuerzo?: 'low' | 'medium' | 'high';
  maxTokens?: number;
}

/** La IA no devolvió algo utilizable; el mensaje es apto para el creador. */
export class ErrorIa extends BadGatewayException {}

const MSJ_SIN_CONFIGURAR =
  'La generación con IA no está configurada en este entorno. Puedes armar el contenido manualmente.';
const MSJ_OCUPADA = 'El servicio de IA está ocupado. Vuelve a intentarlo en unos minutos.';
const MSJ_FALLO = 'La IA no devolvió una propuesta utilizable. Vuelve a intentarlo.';
const MSJ_RECHAZO =
  'La IA no pudo generar este contenido. Reformula el tema con otras palabras y vuelve a intentarlo.';
const MSJ_LARGO =
  'La propuesta salió demasiado larga y quedó incompleta. Pide menos pasos u opciones.';

/**
 * Cliente de Claude (API de Anthropic) para las generaciones con salida JSON.
 * La clave vive solo en el servidor (`ANTHROPIC_API_KEY`); el SDK reintenta por
 * su cuenta los fallos pasajeros (429, 5xx, conexión).
 */
@Injectable()
export class ClaudeService {
  private readonly logger = new Logger(ClaudeService.name);
  private cliente?: Anthropic;

  configurado() {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  }

  exigirConfiguracion() {
    if (!this.configurado()) throw new ServiceUnavailableException(MSJ_SIN_CONFIGURAR);
  }

  private obtenerCliente() {
    this.exigirConfiguracion();
    this.cliente ??= new Anthropic({ timeout: 90_000, maxRetries: 2 });
    return this.cliente;
  }

  /** Separado para poder simularlo en las pruebas. */
  crearMensaje(params: Anthropic.Beta.MessageCreateParamsNonStreaming) {
    return this.obtenerCliente().beta.messages.create(params);
  }

  /** Genera, valida con el esquema y, si falla, reintenta una vez indicando los errores. */
  async generarJson<T>(pedido: PedidoJson<T>): Promise<T> {
    this.exigirConfiguracion();
    try {
      return await generarValidado(pedido.esquema, (correcciones) =>
        this.intento(pedido, correcciones),
      );
    } catch (error) {
      throw this.traducir(pedido.tarea, error);
    }
  }

  private async intento<T>(pedido: PedidoJson<T>, correcciones?: string) {
    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: pedido.usuario }];
    if (correcciones) {
      messages.push({
        role: 'user',
        content:
          `La propuesta anterior no cumplió estas reglas:\n${correcciones}\n` +
          'Genera de nuevo la propuesta completa corrigiendo esos puntos.',
      });
    }
    const inicio = Date.now();
    const respuesta = await this.crearMensaje({
      model: pedido.modelo,
      max_tokens: pedido.maxTokens ?? 16_000,
      system: pedido.sistema,
      messages,
      output_config: {
        effort: pedido.esfuerzo ?? 'medium',
        format: { type: 'json_schema', schema: pedido.esquemaJson },
      },
      // Si un filtro de seguridad rechaza el pedido, la API lo reintenta con el modelo que recomiende.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });

    this.logger.log({
      msg: 'Generación con Claude',
      tarea: pedido.tarea,
      modelo: respuesta.model,
      stopReason: respuesta.stop_reason,
      tokensEntrada: respuesta.usage.input_tokens,
      tokensSalida: respuesta.usage.output_tokens,
      reintento: Boolean(correcciones),
      ms: Date.now() - inicio,
    });

    if (respuesta.stop_reason === 'refusal') throw new ErrorIa(MSJ_RECHAZO);
    if (respuesta.stop_reason === 'max_tokens') throw new ErrorIa(MSJ_LARGO);
    return respuesta.content
      .flatMap((bloque) => (bloque.type === 'text' ? [bloque.text] : []))
      .join('');
  }

  private traducir(tarea: string, error: unknown) {
    if (error instanceof ErrorIa || error instanceof ServiceUnavailableException) return error;
    if (error instanceof ErrorGeneracionInvalida) {
      this.logger.warn({
        msg: 'Salida de Claude inválida tras reintentar',
        tarea,
        detalle: error.detalle,
      });
      return new ErrorIa(MSJ_FALLO);
    }
    if (
      error instanceof Anthropic.RateLimitError ||
      error instanceof Anthropic.InternalServerError
    ) {
      this.logger.warn({ msg: 'Claude no disponible', tarea, status: error.status });
      return new ServiceUnavailableException(MSJ_OCUPADA);
    }
    if (
      error instanceof Anthropic.AuthenticationError ||
      error instanceof Anthropic.PermissionDeniedError
    ) {
      this.logger.error({ msg: 'Credenciales de Claude rechazadas', tarea, status: error.status });
      return new ServiceUnavailableException(MSJ_SIN_CONFIGURAR);
    }
    if (error instanceof Anthropic.APIError) {
      this.logger.error({
        msg: 'Error de la API de Claude',
        tarea,
        status: error.status,
        err: error,
      });
      return new ErrorIa(MSJ_FALLO);
    }
    if (error instanceof Anthropic.APIConnectionError) {
      this.logger.warn({ msg: 'Sin conexión con Claude', tarea });
      return new ServiceUnavailableException(MSJ_OCUPADA);
    }
    return error;
  }
}
