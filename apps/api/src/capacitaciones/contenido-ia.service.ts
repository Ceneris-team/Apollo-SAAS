import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { crearCapacitacionSchema } from '@apollo/schemas';
import { CreditosIaService } from '../limites/creditos-ia.service';

@Injectable()
export class ContenidoIaService {
  constructor(private readonly creditos: CreditosIaService) {}

  async sugerir(empresaId: string, usuarioId: string, tema: string) {
    const url = process.env.CAPACITACION_IA_URL;
    const model = process.env.CAPACITACION_IA_MODELO;
    const apiKey = process.env.CAPACITACION_IA_API_KEY;
    if (!url || !model)
      throw new ServiceUnavailableException(
        'La generación con IA no está configurada. Puedes crear el borrador manualmente.',
      );

    const consumo = await this.creditos.consumir(empresaId, 'GENERAR_CAPACITACION', { usuarioId });
    try {
      const respuesta = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey && { Authorization: `Bearer ${apiKey}` }),
        },
        body: JSON.stringify({
          model,
          max_completion_tokens: 800,
          messages: [
            {
              role: 'system',
              content:
                'Redacta en español una ficha editable para capacitación laboral. Devuelve solo un objeto JSON con titulo, descripcion, categoria y duracionMinutos (entero positivo). Usa el mensaje del usuario como tema y contexto.',
            },
            { role: 'user', content: tema },
          ],
        }),
      });
      if (!respuesta.ok) throw new Error('Error del proveedor');
      const cuerpo = (await respuesta.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const contenido = cuerpo?.choices?.[0]?.message?.content;
      if (typeof contenido !== 'string') throw new Error('Propuesta vacía');
      const datos: unknown = JSON.parse(contenido);
      if (!datos || typeof datos !== 'object' || Array.isArray(datos))
        throw new Error('Formato inválido');
      return crearCapacitacionSchema.parse({ ...datos, notaMinima: 11, intentos: 1 });
    } catch {
      if (consumo) await this.creditos.devolver(consumo.id);
      throw new BadGatewayException(
        'La IA no devolvió una propuesta utilizable. Vuelve a intentarlo.',
      );
    }
  }
}
