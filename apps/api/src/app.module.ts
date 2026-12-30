import { CapacitacionesModule } from './capacitaciones/capacitaciones.module';
import { EspaciosModule } from './espacios/espacios.module';
import { MaterialesModule } from './materiales/materiales.module';
import { CapsulasModule } from './capsulas/capsulas.module';
import { PreguntasModule } from './preguntas/preguntas.module';
import { MisCapacitacionesModule } from './mis-capacitaciones/mis-capacitaciones.module';
import { CertificadosModule } from './certificados/certificados.module';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { LoggerModule } from 'nestjs-pino';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { EmpresasModule } from './empresas/empresas.module';
import { OrganizacionModule } from './organizacion/organizacion.module';
import { PrismaModule } from './prisma/prisma.module';
import { SedesModule } from './sedes/sedes.module';
import { UploadsModule } from './uploads/uploads.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { VerificacionIdentidadModule } from './verificacion-identidad/verificacion-identidad.module';
import { BitacoraModule } from './bitacora/bitacora.module';
import { ResumenSemanalModule } from './resumen-semanal/resumen-semanal.module';
import { JobsModule } from './jobs/jobs.module';
import { JuegosModule } from './juegos/juegos.module';
import { TenantRlsInterceptor } from './prisma/tenant-rls.interceptor';
import { ContextoObservabilidadInterceptor } from './observabilidad/contexto.interceptor';
import { opcionesLogger } from './observabilidad/logger';

@Module({
  imports: [
    // HT-25: Sentry y los logs estructurados van primero.
    SentryModule.forRoot(),
    LoggerModule.forRoot(opcionesLogger('api')),
    CapacitacionesModule,
    EspaciosModule,
    MaterialesModule,
    CapsulasModule,
    PreguntasModule,
    MisCapacitacionesModule,
    CertificadosModule,
    PrismaModule,
    AuthModule,
    EmpresasModule,
    UsuariosModule,
    VerificacionIdentidadModule,
    BitacoraModule,
    ResumenSemanalModule,
    SedesModule,
    OrganizacionModule,
    UploadsModule,
    JobsModule,
    JuegosModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Antes que cualquier otro filtro: reporta a Sentry los errores no controlados (no los 4xx).
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    { provide: APP_INTERCEPTOR, useClass: ContextoObservabilidadInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TenantRlsInterceptor },
  ],
})
export class AppModule {}
