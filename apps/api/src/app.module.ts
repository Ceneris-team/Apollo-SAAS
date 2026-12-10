import { CapacitacionesModule } from './capacitaciones/capacitaciones.module';
import { EspaciosModule } from './espacios/espacios.module';
import { MaterialesModule } from './materiales/materiales.module';
import { CapsulasModule } from './capsulas/capsulas.module';
import { PreguntasModule } from './preguntas/preguntas.module';
import { MisCapacitacionesModule } from './mis-capacitaciones/mis-capacitaciones.module';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { EmpresasModule } from './empresas/empresas.module';
import { OrganizacionModule } from './organizacion/organizacion.module';
import { PrismaModule } from './prisma/prisma.module';
import { SedesModule } from './sedes/sedes.module';
import { UploadsModule } from './uploads/uploads.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { JobsModule } from './jobs/jobs.module';
import { JuegosModule } from './juegos/juegos.module';
import { TenantRlsInterceptor } from './prisma/tenant-rls.interceptor';

@Module({
  imports: [
    CapacitacionesModule,
    EspaciosModule,
    MaterialesModule,
    CapsulasModule,
    PreguntasModule,
    MisCapacitacionesModule,
    PrismaModule,
    AuthModule,
    EmpresasModule,
    UsuariosModule,
    SedesModule,
    OrganizacionModule,
    UploadsModule,
    JobsModule,
    JuegosModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_INTERCEPTOR, useClass: TenantRlsInterceptor }],
})
export class AppModule {}
