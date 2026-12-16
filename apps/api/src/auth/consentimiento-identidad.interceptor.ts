import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { UsuarioSesion } from './decoradores';
import { PerfilService } from './perfil.service';

/** Se ejecuta dentro del contexto de empresa y antes de que Multer lea las imágenes. */
@Injectable()
export class ConsentimientoIdentidadInterceptor implements NestInterceptor {
  constructor(private readonly perfil: PerfilService) {}

  async intercept(contexto: ExecutionContext, siguiente: CallHandler) {
    const { usuario } = contexto.switchToHttp().getRequest<{ usuario: UsuarioSesion }>();
    const aviso = await this.perfil.consentimiento(usuario);
    if (!aviso.aceptadoEn) {
      throw new ForbiddenException('Acepta el consentimiento vigente antes de enviar tus fotos.');
    }
    if (aviso.envio && aviso.envio.estado !== 'RECHAZADA' && !aviso.envio.requiereNuevoEnvio) {
      throw new ConflictException('Ya recibimos tus fotos. Actualiza la página para ver el envío.');
    }
    return siguiente.handle();
  }
}
