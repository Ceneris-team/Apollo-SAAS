import { generarFicha, generarPropuesta } from '../ai-gateway/generacion';
import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';

import { AiGatewayService } from '../ai-gateway/ai-gateway.service';

import { CreditosIaService } from '../limites/creditos-ia.service';
import { randomUUID } from 'node:crypto';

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
      const json = await generarPropuesta(
        (req) => this.ai.completar({ ...req, empresaId, usuarioId, propuestaId }),
        tema,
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

  corregirPropuesta(
    empresaId: string,
    usuarioId: string,
    tema: string,
    anterior: string,
    correcciones: string,
    propuestaId?: string,
  ) {
    return generarPropuesta(
      (req) => this.ai.completar({ ...req, empresaId, usuarioId, propuestaId }),
      tema,
      anterior,
      correcciones,
    );
  }
  async sugerir(empresaId: string, usuarioId: string, tema: string) {
    const propuestaId = randomUUID();
    const consumo = await this.creditos.consumir(empresaId, 'GENERAR_CAPACITACION', { usuarioId });
    try {
      const ficha = await generarFicha(
        (req) => this.ai!.completar({ ...req, empresaId, usuarioId, propuestaId }),
        tema,
      );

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
