import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CambiarPasswordDto } from './cambiar-password.dto';
import { PermiteClaveTemporal, Publico, UsuarioActual, type UsuarioSesion } from './decoradores';
import { LoginDto } from './login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.login(dto);
    response.setHeader('Set-Cookie', this.sessionCookie(result.token));
    return { user: result.usuario, expiresAt: result.expiraEn };
  }

  /** Permite al cliente validar la sesión (y detectar una suspensión) al cargar. */
  @PermiteClaveTemporal()
  @Get('me')
  yo(@UsuarioActual() usuario: UsuarioSesion) {
    return usuario;
  }

  /** HU-07: cambio de la contraseña temporal (también sirve para un cambio voluntario). */
  @PermiteClaveTemporal()
  @Post('cambiar-password')
  @HttpCode(200)
  async cambiarPassword(@UsuarioActual() usuario: UsuarioSesion, @Body() dto: CambiarPasswordDto, @Req() request: Request) {
    return { user: await this.auth.cambiarPassword(usuario.id, this.readSessionCookie(request), dto) };
  }

  @Publico()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = this.readSessionCookie(request);
    await this.auth.cerrarSesion(token);
    response.setHeader('Set-Cookie', 'apollo_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    return { success: true };
  }

  private readSessionCookie(request: Request) {
    return request.headers.cookie?.split(';').map((value) => value.trim())
      .find((value) => value.startsWith('apollo_session='))?.slice('apollo_session='.length);
  }

  private sessionCookie(token: string) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return `apollo_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=1800${secure}`;
  }
}
