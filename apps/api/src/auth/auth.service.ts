import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './login.dto';
import {
  MSJ_CREDENCIALES,
  MSJ_ELEGIR_EMPRESA,
  MSJ_EMPRESA_SUSPENDIDA,
  MSJ_USUARIO_INACTIVO,
} from './mensajes';

// Hash de relleno: si el correo no existe igual se ejecuta bcrypt y el tiempo
// de respuesta no revela qué correos están registrados.
const HASH_RELLENO = bcrypt.hashSync('apollo-relleno', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login({ email, password, subdominio }: LoginDto) {
    let candidatos = await this.prisma.usuario.findMany({
      where: { email },
      include: { empresa: { select: { estado: true, subdominio: true } } },
    });
    if (subdominio) {
      candidatos = candidatos.filter((u) => u.empresa?.subdominio === subdominio);
    }
    if (candidatos.length > 1) {
      throw new BadRequestException(MSJ_ELEGIR_EMPRESA);
    }

    const usuario = candidatos[0];
    const valida = await bcrypt.compare(password, usuario?.passwordHash ?? HASH_RELLENO);
    if (!usuario || !valida) throw new UnauthorizedException(MSJ_CREDENCIALES);

    // Solo después de validar la contraseña se informa el motivo del bloqueo.
    if (!usuario.activo) throw new ForbiddenException(MSJ_USUARIO_INACTIVO);
    if (usuario.empresa?.estado === 'SUSPENDIDA') {
      throw new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA);
    }

    const accessToken = await this.jwt.signAsync({
      sub: usuario.id,
      email: usuario.email,
      role: usuario.rol,
      tenantId: usuario.empresaId,
    });
    return {
      accessToken,
      user: {
        id: usuario.id,
        email: usuario.email,
        role: usuario.rol,
        tenantId: usuario.empresaId,
        companySubdomain: usuario.empresa?.subdominio ?? null,
        debeCambiarPassword: usuario.debeCambiarPassword,
      },
    };
  }
}
