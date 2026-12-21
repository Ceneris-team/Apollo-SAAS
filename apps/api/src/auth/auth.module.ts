import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import {
  JWT_ACCESS_AUDIENCE,
  JWT_ACCESS_ISSUER,
  JWT_ACCESS_TTL_SECONDS,
  JWT_TEST_SECRET,
} from './jwt.constants';
import { SesionGuard } from './sesion.guard';
import { PerfilController } from './perfil.controller';
import { PerfilService } from './perfil.service';
import { AlmacenFotosIdentidad } from './almacen-fotos-identidad';
import { CicloFotosIdentidad } from './ciclo-fotos-identidad';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret =
          process.env.JWT_ACCESS_SECRET ||
          (process.env.NODE_ENV === 'test' ? JWT_TEST_SECRET : undefined);
        if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
          throw new Error('JWT_ACCESS_SECRET must be configured with at least 32 bytes.');
        }
        return {
          secret,
          signOptions: {
            algorithm: 'HS256' as const,
            audience: JWT_ACCESS_AUDIENCE,
            expiresIn: JWT_ACCESS_TTL_SECONDS,
            issuer: JWT_ACCESS_ISSUER,
          },
          verifyOptions: {
            algorithms: ['HS256'] as const,
            audience: JWT_ACCESS_AUDIENCE,
            issuer: JWT_ACCESS_ISSUER,
          },
        };
      },
    }),
  ],
  controllers: [AuthController, PerfilController],
  providers: [
    AuthService,
    PerfilService,
    AlmacenFotosIdentidad,
    CicloFotosIdentidad,
    { provide: APP_GUARD, useClass: SesionGuard },
  ],
})
export class AuthModule {}
