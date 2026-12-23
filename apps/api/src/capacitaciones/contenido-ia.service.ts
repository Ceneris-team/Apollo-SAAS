import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { fichaCapacitacionIaSchema, generarValidado } from '@apollo/schemas';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import type { AiMessage } from '../ai-gateway/ai-gateway.types';
import { INSTRUCCION_ESPACIOS_IMAGEN } from '../ai-gateway/espacios-imagen';
import { CreditosIaService } from '../limites/creditos-ia.service';
import { randomUUID } from 'node:crypto';

import { salidaEjemplo } from './propuesta-ia.ejemplos';

@Injectable()
export class ContenidoIaService {
  constructor(
    private readonly creditos: CreditosIaService,
    private readonly ai: AiGatewayService,
  ) {}

  async previsualizarPropuesta<T>(
    empresaId: string,
    usuarioId: string,
    tema: string,
    guardar: (json: string) => Promise<T>,
    propuestaId?: string,
  ) {
    const consumo = await this.creditos.consumir(empresaId, 'GENERAR_CAPACITACION', { usuarioId });
    try {
      const json = await this.solicitarPropuesta(
        empresaId,
        usuarioId,
        this.mensajesPropuesta(tema),
        propuestaId,
      );
      if (!json.trim() || json.length > 100_000)
        throw new Error('El proveedor no devolvió contenido utilizable');
      return await guardar(json);
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      if (error instanceof ServiceUnavailableException) throw error;
      throw new BadGatewayException(
        'No se pudo generar o guardar la vista previa. Inténtalo de nuevo.',
      );
    }
  }

  private solicitarPropuesta(
    empresaId: string,
    usuarioId: string,
    messages: AiMessage[],
    propuestaId?: string,
  ) {
    return this.ai.completar({
      empresaId,
      usuarioId,
      propuestaId,
      operacion: 'GENERAR_CAPACITACION',
      messages,
      maxTokens: 3500,
      timeoutMs: 25_000,
    });
  }

  corregirPropuesta(
    empresaId: string,
    usuarioId: string,
    tema: string,
    anterior: string,
    correcciones: string,
    propuestaId?: string,
  ) {
    return this.solicitarPropuesta(
      empresaId,
      usuarioId,
      [
        ...this.mensajesPropuesta(tema),
        { role: 'assistant', content: anterior },
        {
          role: 'user',
          content: `Corrige estos errores de validación y devuelve el JSON completo:\n${correcciones}`,
        },
      ],
      propuestaId,
    );
  }

  private mensajesPropuesta(tema: string): AiMessage[] {
    const ejemplo = salidaEjemplo(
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
    );
    return [
      {
        role: 'system',
        content: `Genera en español una capacitación laboral sobre el tema solicitado. Devuelve solo JSON sin Markdown. Respeta esta estructura y adapta todo el contenido al tema: ${ejemplo}. Usa 1 a 3 cápsulas de texto con preguntas y un juego de orden. No incluyas referencias a videos ni inventes URLs. Agrega espaciosImagen dentro de juegos[].contenido. ${INSTRUCCION_ESPACIOS_IMAGEN}`,
      },
      { role: 'user', content: tema },
    ];
  }

  async sugerir(empresaId: string, usuarioId: string, tema: string) {
    const propuestaId = randomUUID();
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
          propuestaId,
          operacion: 'GENERAR_CAPACITACION',
          messages,
          maxTokens: 800,
          timeoutMs: 20_000,
        });
      });

      return { ...ficha, propuestaId, notaMinima: 11, intentos: 1 };
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      if (error instanceof ServiceUnavailableException) throw error;
      throw new BadGatewayException(
        'La IA no devolvió una propuesta utilizable. Vuelve a intentarlo.',
      );
    }
  }
}
