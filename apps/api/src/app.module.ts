import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { EmpresasModule } from './empresas/empresas.module';
import { PrismaModule } from './prisma/prisma.module';
import { SedesModule } from './sedes/sedes.module';
import { UsuariosModule } from './usuarios/usuarios.module';

@Module({
  imports: [PrismaModule, AuthModule, EmpresasModule, UsuariosModule, SedesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
