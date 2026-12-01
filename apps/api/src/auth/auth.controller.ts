import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CambiarPasswordDto } from './cambiar-password.dto';
import {
  PermiteClaveTemporal,
  Publico,
  UsuarioActual,
  type UsuarioSesion,
} from './decoradores';
import { JWT_ACCESS_TTL_SECONDS } from './jwt.constants';
import { LoginDto } from './login.dto';

const ACCESS_COOKIE = 'apollo_access';
const REFRESH_COOKIE = 'apollo_refresh';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
    @Headers('user-agent') agente?: string,
  ) {
    const result = await this.auth.login(dto, agente);
    response.setHeader('Set-Cookie', [
      ...this.tokenCookies(result.accessToken, result.refreshToken),
      this.clearCookie('apollo_session', '/'),
    ]);
    return { user: result.usuario, expiresAt: result.expiraEn };
  }

  @Publico()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    let result: Awaited<ReturnType<AuthService['refrescar']>>;
    try {
      result = await this.auth.refrescar(
        this.readCookie(request, REFRESH_COOKIE),
      );
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        response.setHeader('Set-Cookie', this.cookiesToClear());
      }
      throw error;
    }

    response.setHeader(
      'Set-Cookie',
      this.tokenCookies(result.accessToken, result.refreshToken),
    );
    return { user: result.usuario, expiresAt: result.expiraEn };
  }

  /** Permite al cliente validar la sesión (y detectar una suspensión) al cargar. */
  @PermiteClaveTemporal()
  @Get('me')
  yo(@UsuarioActual() usuario: UsuarioSesion) {
    return usuario;
  }

  @PermiteClaveTemporal()
  @Post('cambiar-password')
  @HttpCode(200)
  async cambiarPassword(
    @UsuarioActual() usuario: UsuarioSesion,
    @Body() dto: CambiarPasswordDto,
    @Req() request: Request,
  ) {
    return {
      user: await this.auth.cambiarPassword(
        usuario.id,
        this.readCookie(request, ACCESS_COOKIE),
        dto,
      ),
    };
  }

  @Publico()
  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.cerrarSesion(
      this.readCookie(request, REFRESH_COOKIE),
      this.readCookie(request, ACCESS_COOKIE),
    );
    response.setHeader('Set-Cookie', this.cookiesToClear());
    return { success: true };
  }

  private readCookie(request: Request, name: string) {
    return request.headers.cookie
      ?.split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith(`${name}=`))
      ?.slice(name.length + 1);
  }

  private tokenCookies(accessToken: string, refreshToken: string) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return [
      `${ACCESS_COOKIE}=${accessToken}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${JWT_ACCESS_TTL_SECONDS}${secure}`,
      `${REFRESH_COOKIE}=${refreshToken}; HttpOnly; Path=/api/auth; SameSite=Lax; Max-Age=1800${secure}`,
    ];
  }

  private clearCookie(name: string, path: string) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return `${name}=; HttpOnly; Path=${path}; SameSite=Lax; Max-Age=0${secure}`;
  }

  private cookiesToClear() {
    return [
      this.clearCookie(ACCESS_COOKIE, '/'),
      this.clearCookie(REFRESH_COOKIE, '/api/auth'),
      this.clearCookie('apollo_session', '/'),
    ];
  }
}
