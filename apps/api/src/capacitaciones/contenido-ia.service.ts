import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { fichaCapacitacionIaSchema, generarValidado } from '@apollo/schemas';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import type { AiMessage } from '../ai-gateway/ai-gateway.types';
import { CreditosIaService } from '../limites/creditos-ia.service';

@Injectable()
export class ContenidoIaService {
  constructor(
    private readonly creditos: CreditosIaService,
    private readonly ai: AiGatewayService,
  ) {}

  async sugerir(empresaId: string, usuarioId: string, tema: string) {
    const consumo = await this.creditos.consumir(empresaId, 'GENERAR_CAPACITACION', { usuarioId });
    try {
      const ficha = await generarValidado(fichaCapacitacionIaSchema, async (correcciones) => {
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

        return this.ai.completar({
          empresaId,
          usuarioId,
          operacion: 'GENERAR_CAPACITACION',
          messages,
          maxTokens: 800,
          timeoutMs: 20_000,
        });
      });

      return { ...ficha, notaMinima: 11, intentos: 1 };
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      if (error instanceof ServiceUnavailableException) throw error;
      throw new BadGatewayException(
        'La IA no devolvió una propuesta utilizable. Vuelve a intentarlo.',
      );
    }
  }
}
