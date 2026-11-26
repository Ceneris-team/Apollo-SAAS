import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Publico, UsuarioActual, type UsuarioSesion } from './decoradores';
import { LoginDto } from './login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  /** Permite al cliente validar la sesión (y detectar una suspensión) al cargar. */
  @Get('me')
  yo(@UsuarioActual() usuario: UsuarioSesion) {
    return usuario;
  }
}
