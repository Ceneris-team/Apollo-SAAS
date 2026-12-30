import { ExecutionContext, type Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { AppController } from '../app.controller';
import { CapacitacionesController } from '../capacitaciones/capacitaciones.module';
import { PropuestaIaController } from '../capacitaciones/propuesta-ia.module';
import { CertificadosConfiguracionController } from '../capacitaciones/certificados-configuracion.controller';
import { EspaciosController } from '../espacios/espacios.module';
import { EmpresasController } from '../empresas/empresas.controller';
import { LogosController } from '../empresas/logos.controller';
import { AreasController, PuestosController } from '../organizacion/organizacion.controller';
import { SedesController } from '../sedes/sedes.controller';
import { CargaUsuariosController } from '../usuarios/carga/carga-usuarios.controller';
import { CatalogosController } from '../usuarios/catalogos';
import { UsuariosController } from '../usuarios/usuarios.controller';
import { PanelEmpresaController } from '../usuarios/panel-empresa.controller';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import {
  ALCANCES,
  ES_PUBLICO,
  ROLES as ROLES_METADATA,
  type PoliticaAlcance,
  type UsuarioSesion,
} from './decoradores';
import { SesionGuard } from './sesion.guard';
import { PerfilController } from './perfil.controller';
import { VerificacionIdentidadController } from '../verificacion-identidad/verificacion-identidad.controller';
import { Rol } from '../generated/prisma/enums';
import {
  MaterialesController,
  LimiteMaterialController,
} from '../materiales/materiales.controller';
import { CapsulasController } from '../capsulas/capsulas.controller';
import { PreguntasController } from '../preguntas/preguntas.controller';
import { LimitesController, NotificacionesController } from '../limites/limites.controller';
import {
  AsignacionesController,
  MatrizPuestosController,
} from '../capacitaciones/asignaciones/asignaciones.controller';
import { MisCapacitacionesController } from '../mis-capacitaciones/mis-capacitaciones.controller';
import { IntentosCursoController } from '../mis-capacitaciones/intentos-curso.controller';
import { CertificadosController } from '../mis-capacitaciones/cierre-curso.service';
import { ConfiguracionCertificadoController } from '../certificados/configuracion.controller';
import { PdfCertificadoController } from '../certificados/pdf.controller';
import { ImagenesBancoController, ImagenesJuegosController } from '../juegos/juegos.module';
import { BitacoraController } from '../bitacora/bitacora.controller';
import { VigenciaController } from '../capacitaciones/vigencia.controller';
import { ResumenSemanalController } from '../resumen-semanal/resumen-semanal.controller';

type EntradaMatriz = {
  publico?: true;
  roles?: Rol[];
  alcances?: PoliticaAlcance;
};

const publico: EntradaMatriz = { publico: true };
const autenticado: EntradaMatriz = {};
const superadmin: EntradaMatriz = {
  roles: ['SUPERADMIN'],
  alcances: { SUPERADMIN: 'PLATAFORMA' },
};
const administrador: EntradaMatriz = {
  roles: ['ADMINISTRADOR_EMPRESA'],
  alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA' },
};
const gestoresFirmas: EntradaMatriz = {
  roles: ['SUPERADMIN', 'ADMINISTRADOR_EMPRESA'],
  alcances: { SUPERADMIN: 'PLATAFORMA', ADMINISTRADOR_EMPRESA: 'EMPRESA' },
};
const administradorOSupervisorEmpresa: EntradaMatriz = {
  roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  alcances: {
    ADMINISTRADOR_EMPRESA: 'EMPRESA',
    SUPERVISOR: 'EMPRESA',
  },
};
const administradorOSupervisor: EntradaMatriz = {
  roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  alcances: {
    ADMINISTRADOR_EMPRESA: 'EMPRESA',
    SUPERVISOR: 'SEDE_AREA',
  },
};

/** HU-03/HU-16: las notificaciones son por usuario; basta con pertenecer a la empresa. */
const usuarioDeEmpresa: EntradaMatriz = {
  roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'],
  alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA', TRABAJADOR: 'EMPRESA' },
};

const verificador: EntradaMatriz = {
  roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'SEDE' },
};

const matriz: Record<string, EntradaMatriz> = {
  'BitacoraController.consultar': gestoresFirmas,
  'ResumenSemanalController.historial': administradorOSupervisorEmpresa,
  'ResumenSemanalController.miVistaPrevia': {
    roles: ['SUPERVISOR'],
    alcances: { SUPERVISOR: 'EMPRESA' },
  },
  'CertificadosConfiguracionController.listar': gestoresFirmas,
  'CertificadosConfiguracionController.crear': gestoresFirmas,
  'CertificadosConfiguracionController.editar': gestoresFirmas,
  'CertificadosConfiguracionController.imagen': gestoresFirmas,
  'CertificadosConfiguracionController.eliminar': gestoresFirmas,
  'CertificadosConfiguracionController.configuracion': gestoresFirmas,
  'CertificadosConfiguracionController.guardarConfiguracion': gestoresFirmas,
  'VerificacionIdentidadController.listar': verificador,
  'VerificacionIdentidadController.detalle': verificador,
  'VerificacionIdentidadController.foto': verificador,
  'VerificacionIdentidadController.enlaceFoto': verificador,
  'VerificacionIdentidadController.decidir': verificador,
  'MaterialesController.listar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.iniciar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.estado': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.guardarTranscripcion': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.firmar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.completar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.cancelar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.reintentar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.reintentarRender': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.reintentarVideo': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MaterialesController.reintentarTranscripcion': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapsulasController.diapositivas': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'],
  },
  'CapsulasController.listar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapsulasController.crear': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapsulasController.generarDesdeTranscripcion': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapsulasController.reordenar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapsulasController.actualizar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapsulasController.eliminar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapsulasController.video': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'],
  },
  'CapsulasController.videoPorMaterial': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'],
  },
  'CapsulasController.videoPorMaterial': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'],
  },
  'CapsulasController.recorrido': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.listar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.crear': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.ordenar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.actualizar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.eliminar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.duplicar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.fuente': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.regenerar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'PreguntasController.revisar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'MisCapacitacionesController.listar': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.capsulas': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.resultado': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.guardarAvance': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.abrirExamen': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.finalizar': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.reintentar': { roles: ['TRABAJADOR'] },
  'IntentosCursoController.listar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERADMIN: 'PLATAFORMA' },
  },
  'IntentosCursoController.reactivar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERADMIN: 'PLATAFORMA' },
  },
  'IntentosCursoController.habilitarIntento': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERADMIN: 'PLATAFORMA' },
  },
  'IntentosCursoController.reemitir': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERADMIN: 'PLATAFORMA' },
  },
  'IntentosCursoController.recalcularNota': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERADMIN: 'PLATAFORMA' },
  },
  'IntentosCursoController.resultados': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERADMIN: 'PLATAFORMA' },
  },
  'LogosController.obtener': publico,
  'CertificadosController.verificar': publico,
  'CertificadosController.documento': {
    roles: ['TRABAJADOR', 'ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
  },
  'PdfCertificadoController.descargar': {
    roles: ['TRABAJADOR', 'ADMINISTRADOR_EMPRESA', 'SUPERADMIN'],
  },
  'ConfiguracionCertificadoController.firmantes': administrador,
  'ConfiguracionCertificadoController.guardarFirmantes': administrador,
  'ConfiguracionCertificadoController.subirFirma': administrador,
  'ConfiguracionCertificadoController.firma': administrador,
  'ConfiguracionCertificadoController.vistaPrevia': administrador,
  'VigenciaController.consultar': administrador,
  'VigenciaController.impacto': administrador,
  'VigenciaController.guardar': administrador,
  'MisCapacitacionesController.avanceVideoActual': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.registrarAvanceVideo': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.preguntasDelVideo': { roles: ['TRABAJADOR'] },
  'MisCapacitacionesController.responderPreguntaDelVideo': { roles: ['TRABAJADOR'] },
  'LimiteMaterialController.leer': superadmin,
  'LimiteMaterialController.guardar': superadmin,
  'AppController.getHello': publico,
  'AuthController.login': publico,
  'AuthController.refresh': publico,
  'AuthController.yo': autenticado,
  'AuthController.cambiarPassword': autenticado,
  'AuthController.logout': publico,
  'PerfilController.obtener': autenticado,
  'PerfilController.consentimiento': { roles: ['TRABAJADOR'] },
  'PerfilController.aceptarConsentimiento': { roles: ['TRABAJADOR'] },
  'PerfilController.enviarIdentidad': { roles: ['TRABAJADOR'] },
  'PerfilController.actualizar': autenticado,
  'PerfilController.foto': autenticado,
  'PerfilController.guardarFoto': autenticado,
  'PerfilController.quitarFoto': autenticado,
  'PerfilController.preferencias': autenticado,
  'PerfilController.guardarPreferencias': autenticado,
  'PerfilController.cambiarPassword': autenticado,
  'PerfilController.sesiones': autenticado,
  'PerfilController.revocarOtras': autenticado,
  'PerfilController.revocar': autenticado,
  'LimitesController.planes': superadmin,
  'LimitesController.uso': superadmin,
  'LimitesController.detalle': superadmin,
  'LimitesController.actualizar': superadmin,
  'NotificacionesController.listar': usuarioDeEmpresa,
  'NotificacionesController.marcarTodas': usuarioDeEmpresa,
  'NotificacionesController.marcarLeida': usuarioDeEmpresa,
  'EmpresasController.listar': superadmin,
  'EmpresasController.crear': superadmin,
  'EmpresasController.crearAdministrador': superadmin,
  'EmpresasController.restablecerPasswordAdministrador': superadmin,
  'EmpresasController.suspender': superadmin,
  'EmpresasController.reactivar': superadmin,
  'EmpresasController.auditoria': superadmin,
  'EmpresasController.actualizarTema': superadmin,
  'CapacitacionesController.listar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'],
  },
  'CapacitacionesController.crear': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapacitacionesController.editar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'CapacitacionesController.evaluar': administrador,
  'CapacitacionesController.sugerir': administrador,
  'PropuestaIaController.iniciar': administrador,
  'PropuestaIaController.vistaPrevia': administrador,
  'PropuestaIaController.estado': administrador,
  'PropuestaIaController.corregir': administrador,
  'CapacitacionesController.generarPaquete': administradorOSupervisorEmpresa,
  'CapacitacionesController.ampliarPaquete': administradorOSupervisorEmpresa,
  'CapacitacionesController.estadoPaquete': administradorOSupervisorEmpresa,
  'CapacitacionesController.consumoIa': administradorOSupervisorEmpresa,
  'CapacitacionesController.consultarPesosNota': administradorOSupervisorEmpresa,
  'CapacitacionesController.guardarPesosNota': administradorOSupervisorEmpresa,
  // HU-12: el servicio limita al supervisor a su sede y/o área (alcance()).
  'EspaciosController.equipo': { roles: ['SUPERVISOR'], alcances: { SUPERVISOR: 'EMPRESA' } },
  'EspaciosController.capacitaciones': {
    roles: ['SUPERVISOR'],
    alcances: { SUPERVISOR: 'EMPRESA' },
  },
  'EspaciosController.archivos': { roles: ['SUPERVISOR'], alcances: { SUPERVISOR: 'EMPRESA' } },
  'EspaciosController.abrirArchivo': {
    roles: ['SUPERVISOR'],
    alcances: { SUPERVISOR: 'EMPRESA' },
  },
  // HU-12: el servicio limita al supervisor a su sede y/o área (alcance()).
  'EspaciosController.reportes': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' },
  },
  'EspaciosController.reportePdf': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
    alcances: { ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERVISOR: 'EMPRESA' },
  },
  'EspaciosController.historial': administrador,
  'EspaciosController.historialPdf': administrador,
  'AreasController.listar': administrador,
  'AreasController.crear': administrador,
  'AreasController.renombrar': administrador,
  'AreasController.desactivar': administrador,
  'AreasController.reactivar': administrador,
  'AreasController.eliminar': administrador,
  'PuestosController.listar': administrador,
  'PuestosController.crear': administrador,
  'PuestosController.actualizar': administrador,
  'PuestosController.desactivar': administrador,
  'PuestosController.reactivar': administrador,
  'PuestosController.eliminar': administrador,
  'SedesController.listar': administrador,
  'SedesController.crear': administrador,
  'SedesController.actualizar': administrador,
  'SedesController.desactivar': administrador,
  'SedesController.reactivar': administrador,
  'UsuariosController.buscar': administradorOSupervisor,
  'UsuariosController.sugerir': administrador,
  'UsuariosController.disponible': administrador,
  'UsuariosController.homonimos': administrador,
  'UsuariosController.crear': administrador,
  'UsuariosController.editar': administrador,
  'UsuariosController.desactivar': administrador,
  'UsuariosController.reactivar': administrador,
  'UsuariosController.restablecerPassword': administrador,
  'UsuariosController.impactoPuesto': administrador,
  'UsuariosController.cambiarPuestoVarios': administrador,
  'UsuariosController.cambiarPuesto': administrador,
  'UsuariosController.historialPuesto': administrador,
  'PanelEmpresaController.listarUsuarios': superadmin,
  'PanelEmpresaController.listarCapacitaciones': superadmin,
  'PanelEmpresaController.editarUsuario': superadmin,
  'PanelEmpresaController.desactivarUsuario': superadmin,
  'PanelEmpresaController.reactivarUsuario': superadmin,
  'CargaUsuariosController.plantilla': administrador,
  'CargaUsuariosController.procesar': administrador,
  'CatalogosController.listar': administrador,
  'CatalogosController.crear': administrador,
  'AsignacionesController.listar': administrador,
  'AsignacionesController.guardar': administrador,
  'MatrizPuestosController.listar': administrador,
  'MatrizPuestosController.guardar': administrador,
  'ImagenesJuegosController.listar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'ImagenesJuegosController.subir': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'ImagenesJuegosController.marcarSoloTexto': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'ImagenesJuegosController.asignarDelBanco': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'ImagenesBancoController.listar': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'],
  },
  'ImagenesBancoController.obtener': {
    roles: ['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'],
  },
};

const roles: Rol[] = ['SUPERADMIN', 'ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'];

const controladores = [
  MaterialesController,
  LimiteMaterialController,
  LimitesController,
  NotificacionesController,
  CapsulasController,
  PreguntasController,
  MisCapacitacionesController,
  IntentosCursoController,
  CertificadosController,
  ConfiguracionCertificadoController,
  PdfCertificadoController,
  CapacitacionesController,
  PropuestaIaController,
  CertificadosConfiguracionController,
  ResumenSemanalController,
  EspaciosController,
  AppController,
  AuthController,
  PerfilController,
  VerificacionIdentidadController,
  EmpresasController,
  LogosController,
  AreasController,
  PuestosController,
  SedesController,
  UsuariosController,
  PanelEmpresaController,
  CargaUsuariosController,
  CatalogosController,
  AsignacionesController,
  MatrizPuestosController,
  ImagenesJuegosController,
  ImagenesBancoController,
  BitacoraController,
  VigenciaController,
] satisfies Type<unknown>[];

const rutas = controladores.flatMap((controlador) =>
  Object.getOwnPropertyNames(controlador.prototype)
    .filter((nombre) => nombre !== 'constructor')
    .flatMap((nombre) => {
      const descriptor = Object.getOwnPropertyDescriptor(controlador.prototype, nombre);
      if (!descriptor || typeof descriptor.value !== 'function') return [];
      const handler = descriptor.value as (...args: never[]) => unknown;
      if (
        Reflect.getMetadata(PATH_METADATA, handler) === undefined ||
        Reflect.getMetadata(METHOD_METADATA, handler) === undefined
      ) {
        return [];
      }
      return [{ clave: `${controlador.name}.${nombre}`, controlador, handler }];
    }),
);

function contexto(handler: (...args: never[]) => unknown, controlador: Type<unknown>) {
  const request: { headers: { cookie: string }; usuario?: UsuarioSesion } = {
    headers: { cookie: 'apollo_access=matrix-test' },
  };
  const response = { setHeader: jest.fn() };
  const executionContext = {
    getHandler: () => handler,
    getClass: () => controlador,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
  return { executionContext, request };
}

function usuarioParaRol(rol: Rol) {
  return {
    id: 'user-id',
    email: null,
    username: 'usuario.prueba',
    role: rol,
    tenantId: rol === 'SUPERADMIN' ? null : 'empresa-id',
    sedeId: 'sede-id',
    areaId: 'area-id',
    companySubdomain: rol === 'SUPERADMIN' ? null : 'empresa',
    debeCambiarPassword: false,
  };
}

describe('Matriz automática de autorización por rol y alcance', () => {
  it('incluye todos los endpoints declarados en la matriz', () => {
    expect(rutas.map((ruta) => ruta.clave).sort()).toEqual(Object.keys(matriz).sort());

    const reflector = new Reflector();
    for (const ruta of rutas) {
      const objetivos = [ruta.handler, ruta.controlador];
      const esperado = matriz[ruta.clave];
      expect(reflector.getAllAndOverride<boolean>(ES_PUBLICO, objetivos)).toBe(
        esperado.publico === true ? true : undefined,
      );
      expect(reflector.getAllAndOverride<Rol[]>(ROLES_METADATA, objetivos)).toEqual(esperado.roles);
      expect(reflector.getAllAndOverride<PoliticaAlcance>(ALCANCES, objetivos)).toEqual(
        esperado.alcances,
      );
    }
  });

  for (const ruta of rutas) {
    for (const rol of roles) {
      const esperado = matriz[ruta.clave];
      const autorizado =
        esperado.publico === true || !esperado.roles || esperado.roles.includes(rol);

      it(`${ruta.clave} ${autorizado ? 'permite' : 'deniega'} ${rol}`, async () => {
        const { executionContext } = contexto(ruta.handler, ruta.controlador);
        const resolverSesion = jest.fn().mockResolvedValue({ usuario: usuarioParaRol(rol) });
        const auth = { resolverSesion } as unknown as AuthService;
        const guard = new SesionGuard(new Reflector(), auth);

        if (autorizado) {
          await expect(guard.canActivate(executionContext)).resolves.toBe(true);
          if (esperado.publico) {
            expect(resolverSesion).not.toHaveBeenCalled();
          }
        } else {
          await expect(guard.canActivate(executionContext)).rejects.toMatchObject({
            status: 403,
          });
        }
      });
    }
  }

  it('en la bandeja de identidad el supervisor necesita sede, pero no área', async () => {
    const ruta = rutas.find(({ clave }) => clave === 'VerificacionIdentidadController.listar')!;
    for (const sedeId of [null, 'sede-id']) {
      const { executionContext } = contexto(ruta.handler, ruta.controlador);
      const auth = {
        resolverSesion: jest.fn().mockResolvedValue({
          usuario: { ...usuarioParaRol('SUPERVISOR'), sedeId, areaId: null },
        }),
      } as unknown as AuthService;
      const acceso = new SesionGuard(new Reflector(), auth).canActivate(executionContext);
      if (sedeId) await expect(acceso).resolves.toBe(true);
      else await expect(acceso).rejects.toMatchObject({ status: 403 });
    }
  });

  it('deniega el alcance de supervisor si falta su sede o área asignada', async () => {
    const ruta = rutas.find(({ clave }) => clave === 'UsuariosController.buscar')!;
    const reflector = new Reflector();

    for (const asignacion of [
      { sedeId: null, areaId: 'area-id' },
      { sedeId: 'sede-id', areaId: null },
    ]) {
      const { executionContext } = contexto(ruta.handler, ruta.controlador);
      const auth = {
        resolverSesion: jest.fn().mockResolvedValue({
          usuario: {
            ...usuarioParaRol('SUPERVISOR'),
            ...asignacion,
          },
        }),
      } as unknown as AuthService;
      const guard = new SesionGuard(reflector, auth);

      await expect(guard.canActivate(executionContext)).rejects.toMatchObject({
        status: 403,
      });
    }
  });
});
