import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { fichaCapacitacionIaSchema, generarValidado } from '@apollo/schemas';
import { CreditosIaService } from '../limites/creditos-ia.service';
import { salidaEjemplo } from './propuesta-ia.ejemplos';

type MensajeIa = { role: 'system' | 'user' | 'assistant'; content: string };

@Injectable()
export class ContenidoIaService {
  constructor(private readonly creditos: CreditosIaService) {}

  private configuracion() {
    const url = process.env.CAPACITACION_IA_URL;
    const model = process.env.CAPACITACION_IA_MODELO;
    const apiKey = process.env.CAPACITACION_IA_API_KEY;
    if (!url || !model)
      throw new ServiceUnavailableException(
        'La generación con IA no está configurada. Puedes crear el borrador manualmente.',
      );

    return { url, model, apiKey };
  }

  private async solicitar(
    { url, model, apiKey }: ReturnType<ContenidoIaService['configuracion']>,
    messages: MensajeIa[],
    maxTokens: number,
  ) {
    const respuesta = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(25_000),
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey && { Authorization: `Bearer ${apiKey}` }),
      },
      body: JSON.stringify({
        model,
        max_completion_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages,
      }),
    });
    if (!respuesta.ok) throw new Error(`El proveedor respondió HTTP ${respuesta.status}`);
    const cuerpo = (await respuesta.json()) as { choices?: { message?: { content?: unknown } }[] };
    const json = cuerpo?.choices?.[0]?.message?.content;
    return typeof json === 'string' ? json : '';
  }

  async previsualizarPropuesta<T>(
    empresaId: string,
    usuarioId: string,
    tema: string,
    guardar: (json: string) => Promise<T>,
  ) {
    const config = this.configuracion();
    const consumo = await this.creditos.consumir(empresaId, 'GENERAR_CAPACITACION', { usuarioId });
    try {
      const json = await this.solicitar(config, this.mensajesPropuesta(tema), 3500);
      if (!json.trim() || json.length > 100_000)
        throw new Error('El proveedor no devolvió contenido utilizable');
      return await guardar(json);
    } catch {
      if (consumo) await this.creditos.devolver(consumo.id);
      throw new BadGatewayException(
        'No se pudo generar o guardar la vista previa. Inténtalo de nuevo.',
      );
    }
  }

  corregirPropuesta(tema: string, anterior: string, correcciones: string) {
    return this.solicitar(
      this.configuracion(),
      [
        ...this.mensajesPropuesta(tema),
        { role: 'assistant', content: anterior },
        {
          role: 'user',
          content: `Corrige estos errores de validación y devuelve el JSON completo:\n${correcciones}`,
        },
      ],
      3500,
    );
  }

  private mensajesPropuesta(tema: string): MensajeIa[] {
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
        content: `Genera en español una capacitación laboral sobre el tema solicitado. Devuelve solo JSON sin Markdown. Respeta esta estructura y adapta todo el contenido al tema: ${ejemplo}. Usa 1 a 3 cápsulas de texto con preguntas y un juego de orden. No incluyas referencias a videos ni inventes URLs.`,
      },
      { role: 'user', content: tema },
    ];
  }

  async sugerir(empresaId: string, usuarioId: string, tema: string) {
    const config = this.configuracion();
    const consumo = await this.creditos.consumir(empresaId, 'GENERAR_CAPACITACION', { usuarioId });
    try {
      const ficha = await generarValidado(fichaCapacitacionIaSchema, (correcciones) =>
        this.solicitar(
          config,
          [
            {
              role: 'system',
              content:
                'Redacta en español una ficha editable para capacitación laboral. Devuelve solo JSON con titulo, descripcion, categoria y duracionMinutos (entero positivo).',
            },
            { role: 'user', content: tema },
            ...(correcciones
              ? [
                  {
                    role: 'user' as const,
                    content: `Corrige estos errores y devuelve el JSON completo:\n${correcciones}`,
                  },
                ]
              : []),
          ],
          800,
        ),
      );
      return { ...ficha, notaMinima: 11, intentos: 1 };
    } catch {
      if (consumo) await this.creditos.devolver(consumo.id);
      throw new BadGatewayException(
        'La IA no devolvió una propuesta utilizable. Vuelve a intentarlo.',
      );
    }
  }
}
