import { CapacitacionesModule } from './capacitaciones/capacitaciones.module';
import { MaterialesModule } from './materiales/materiales.module';
import { CapsulasModule } from './capsulas/capsulas.module';
import { PreguntasModule } from './preguntas/preguntas.module';
import { MisCapacitacionesModule } from './mis-capacitaciones/mis-capacitaciones.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { EmpresasModule } from './empresas/empresas.module';
import { OrganizacionModule } from './organizacion/organizacion.module';
import { PrismaModule } from './prisma/prisma.module';
import { SedesModule } from './sedes/sedes.module';
import { UsuariosModule } from './usuarios/usuarios.module';

@Module({
  imports: [MaterialesModule, CapsulasModule, PreguntasModule, MisCapacitacionesModule, CapacitacionesModule, PrismaModule, AuthModule, EmpresasModule, UsuariosModule, SedesModule, OrganizacionModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
