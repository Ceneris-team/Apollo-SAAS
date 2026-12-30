import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  EnvioResumenSemanalItemDto,
  PendienteResumenSemanalDto,
  RespuestaHistorialResumenSemanalDto,
  VistaPreviaResumenSemanalDto,
} from '@apollo/shared/src/dtos/resumen-semanal.dto';

const ETIQUETA_ESTADO_ENVIO: Record<EstadoEnvioResumenSemanal, string> = {
  ACEPTADO_PROVEEDOR: 'Aceptado por el proveedor',
  SIN_CORREO_VALIDO: 'Sin correo válido',
  SIN_ALCANCE: 'Sin sede ni área',
  FALLIDO: 'Fallo al enviar',
};
import type { UsuarioSesion } from '../auth/decoradores';
import { CorreoService, ErrorEnvioCorreo } from '../correo/correo.service';
import type { EstadoEnvioResumenSemanal } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import {
  consultaPendientesEquipo,
  mapearPendienteResumen,
  type FilaPendienteResumenBD,
} from './resumen-semanal.consulta';
import {
  correspondeEnviarEnVentana,
  dtoProgramacionResumen,
  esCorreoValido,
  etiquetaPeriodoDesdeFechas,
  MAX_INTENTOS_RESUMEN_SEMANAL,
  NOTA_ACEPTACION_PROVEEDOR,
  periodoSemanalPeru,
  type PeriodoSemanalPeru,
} from './resumen-semanal.periodo';
import { construirCorreoResumenSemanal } from './resumen-semanal.plantilla';

export interface ResultadoCicloResumenSemanal {
  periodo: string;
  fueraDeVentana: boolean;
  aceptados: number;
  sinCorreoValido: number;
  sinAlcance: number;
  fallidos: number;
  omitidos: number;
}

interface EmpresaActivaResumen {
  id: string;
  razonSocial: string;
}

interface SupervisorDestino {
  id: string;
  nombres: string;
  apellidos: string;
  usuario: string;
  email: string | null;
  sedeId: string | null;
  areaId: string | null;
  sede: { nombre: string } | null;
  area: { nombre: string } | null;
}

/**
 * HU-74: orquesta el envío semanal de capacitaciones pendientes a cada supervisor
 * utilizando el servicio de correo de HT-30 (`CorreoService`) y registra el
 * resultado por periodo para prevenir duplicados, acotar reintentos y auditar fallos.
 */
@Injectable()
export class ResumenSemanalService {
  private readonly logger = new Logger(ResumenSemanalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly correo: CorreoService,
  ) {}

  async procesarCicloSemanal(
    ahora = new Date(),
    opciones: { forzarVentana?: boolean } = {},
  ): Promise<ResultadoCicloResumenSemanal> {
    const periodo = periodoSemanalPeru(ahora);
    const resultado: ResultadoCicloResumenSemanal = {
      periodo: periodo.periodo,
      fueraDeVentana: false,
      aceptados: 0,
      sinCorreoValido: 0,
      sinAlcance: 0,
      fallidos: 0,
      omitidos: 0,
    };

    if (!opciones.forzarVentana && !correspondeEnviarEnVentana(ahora)) {
      resultado.fueraDeVentana = true;
      return resultado;
    }

    const empresas = await this.prisma.withTenantContext(null, true, () =>
      this.prisma.empresa.findMany({
        where: {
          estado: 'ACTIVA',
          usuarios: { some: { rol: 'SUPERVISOR', activo: true } },
        },
        orderBy: { id: 'asc' },
        select: { id: true, razonSocial: true },
      }),
    );

    for (const empresa of empresas) {
      try {
        const parcial = await this.procesarEmpresa(empresa, periodo);
        resultado.aceptados += parcial.aceptados;
        resultado.sinCorreoValido += parcial.sinCorreoValido;
        resultado.sinAlcance += parcial.sinAlcance;
        resultado.fallidos += parcial.fallidos;
        resultado.omitidos += parcial.omitidos;
      } catch {
        // CA-4: el fallo de una empresa no impide procesar las demás.
        this.logger.error({
          evento: 'resumen_semanal.empresa_fallo',
          empresaId: empresa.id,
          periodo: periodo.periodo,
        });
      }
    }

    return resultado;
  }

  async procesarEmpresa(
    empresa: EmpresaActivaResumen,
    periodo: PeriodoSemanalPeru,
  ): Promise<Omit<ResultadoCicloResumenSemanal, 'periodo' | 'fueraDeVentana'>> {
    return this.prisma.withTenantContext(empresa.id, false, async () => {
      const supervisores = await this.prisma.usuario.findMany({
        where: { empresaId: empresa.id, rol: 'SUPERVISOR', activo: true },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          nombres: true,
          apellidos: true,
          usuario: true,
          email: true,
          sedeId: true,
          areaId: true,
          sede: { select: { nombre: true } },
          area: { select: { nombre: true } },
        },
      });

      const conteo = {
        aceptados: 0,
        sinCorreoValido: 0,
        sinAlcance: 0,
        fallidos: 0,
        omitidos: 0,
      };

      for (const supervisor of supervisores) {
        try {
          const estado = await this.procesarSupervisor(empresa, supervisor, periodo);
          if (estado === 'OMITIDO') conteo.omitidos += 1;
          else if (estado === 'ACEPTADO_PROVEEDOR') conteo.aceptados += 1;
          else if (estado === 'SIN_CORREO_VALIDO') conteo.sinCorreoValido += 1;
          else if (estado === 'SIN_ALCANCE') conteo.sinAlcance += 1;
          else conteo.fallidos += 1;
        } catch {
          // CA-4: un error inesperado en un supervisor no detiene a los demás.
          conteo.fallidos += 1;
          this.logger.warn({
            evento: 'resumen_semanal.supervisor_error_inesperado',
            empresaId: empresa.id,
            supervisorId: supervisor.id,
            periodo: periodo.periodo,
          });
        }
      }

      return conteo;
    });
  }

  private async procesarSupervisor(
    empresa: EmpresaActivaResumen,
    supervisor: SupervisorDestino,
    periodo: PeriodoSemanalPeru,
  ): Promise<EstadoEnvioResumenSemanal | 'OMITIDO'> {
    const existente = await this.prisma.envioResumenSemanal.findUnique({
      where: {
        empresaId_supervisorId_periodo: {
          empresaId: empresa.id,
          supervisorId: supervisor.id,
          periodo: periodo.periodo,
        },
      },
      select: {
        id: true,
        estado: true,
        intentos: true,
        correoDestino: true,
      },
    });

    const tieneAlcance = Boolean(supervisor.sedeId || supervisor.areaId);
    const correoLimpio = supervisor.email?.trim() || null;
    const correoOk = esCorreoValido(correoLimpio);

    // Prevención de duplicados y límite de reintentos.
    if (existente) {
      if (existente.estado === 'ACEPTADO_PROVEEDOR') return 'OMITIDO';
      if (existente.estado === 'FALLIDO' && existente.intentos >= MAX_INTENTOS_RESUMEN_SEMANAL) {
        return 'OMITIDO';
      }
      if (
        existente.estado === 'SIN_CORREO_VALIDO' &&
        !correoOk &&
        (existente.correoDestino ?? null) === correoLimpio
      ) {
        return 'OMITIDO';
      }
      if (existente.estado === 'SIN_ALCANCE' && !tieneAlcance) {
        return 'OMITIDO';
      }
    }

    const fechaInicio = new Date(`${periodo.inicio}T00:00:00.000Z`);
    const fechaFin = new Date(`${periodo.fin}T00:00:00.000Z`);
    const sedeNombre = supervisor.sede?.nombre ?? null;
    const areaNombre = supervisor.area?.nombre ?? null;
    const siguienteIntento = (existente?.intentos ?? 0) + 1;

    if (!tieneAlcance) {
      await this.guardarResultadoEnvio({
        empresaId: empresa.id,
        supervisorId: supervisor.id,
        periodo: periodo.periodo,
        periodoInicio: fechaInicio,
        periodoFin: fechaFin,
        correoDestino: correoLimpio,
        sedeNombre: null,
        areaNombre: null,
        estado: 'SIN_ALCANCE',
        totalPendientes: 0,
        totalVencidas: 0,
        intentos: siguienteIntento,
        codigoError: 'SIN_ALCANCE',
        motivoError: 'El supervisor no tiene una sede ni un área asignadas.',
      });
      this.logger.warn({
        evento: 'resumen_semanal.sin_alcance',
        empresaId: empresa.id,
        supervisorId: supervisor.id,
        periodo: periodo.periodo,
      });
      return 'SIN_ALCANCE';
    }

    if (!correoOk) {
      await this.guardarResultadoEnvio({
        empresaId: empresa.id,
        supervisorId: supervisor.id,
        periodo: periodo.periodo,
        periodoInicio: fechaInicio,
        periodoFin: fechaFin,
        correoDestino: correoLimpio,
        sedeNombre,
        areaNombre,
        estado: 'SIN_CORREO_VALIDO',
        totalPendientes: 0,
        totalVencidas: 0,
        intentos: siguienteIntento,
        codigoError: 'CORREO_INVALIDO',
        motivoError: 'El supervisor no tiene un correo electrónico válido registrado.',
      });
      this.logger.warn({
        evento: 'resumen_semanal.sin_correo_valido',
        empresaId: empresa.id,
        supervisorId: supervisor.id,
        periodo: periodo.periodo,
      });
      return 'SIN_CORREO_VALIDO';
    }

    const pendientes = await this.obtenerPendientesEquipo(
      { empresaId: empresa.id, sedeId: supervisor.sedeId, areaId: supervisor.areaId },
      periodo.hoy,
    );
    const totalPendientes = pendientes.length;
    const totalVencidas = pendientes.filter((p) => p.vencida).length;
    const supervisorNombre = `${supervisor.nombres} ${supervisor.apellidos}`.trim();

    const correo = construirCorreoResumenSemanal({
      empresaNombre: empresa.razonSocial,
      supervisorNombre,
      sedeNombre,
      areaNombre,
      periodo,
      pendientes,
    });

    try {
      const aceptado = await this.correo.enviar({
        destinatario: correoLimpio,
        asunto: correo.asunto,
        texto: correo.texto,
        html: correo.html,
      });
      await this.guardarResultadoEnvio({
        empresaId: empresa.id,
        supervisorId: supervisor.id,
        periodo: periodo.periodo,
        periodoInicio: fechaInicio,
        periodoFin: fechaFin,
        correoDestino: correoLimpio,
        sedeNombre,
        areaNombre,
        estado: 'ACEPTADO_PROVEEDOR',
        totalPendientes,
        totalVencidas,
        intentos: siguienteIntento,
        proveedorIntentoId: aceptado.intentoId,
        proveedorMensajeId: aceptado.mensajeId ?? null,
        codigoError: null,
        motivoError: null,
      });
      return 'ACEPTADO_PROVEEDOR';
    } catch (error) {
      const esErrorCorreo = error instanceof ErrorEnvioCorreo;
      const codigoError = esErrorCorreo ? error.codigo : 'ERROR_ENVIO';
      const motivoError = esErrorCorreo
        ? error.message
        : 'No se pudo enviar el correo del resumen semanal.';
      const proveedorIntentoId = esErrorCorreo ? error.intentoId : null;

      await this.guardarResultadoEnvio({
        empresaId: empresa.id,
        supervisorId: supervisor.id,
        periodo: periodo.periodo,
        periodoInicio: fechaInicio,
        periodoFin: fechaFin,
        correoDestino: correoLimpio,
        sedeNombre,
        areaNombre,
        estado: 'FALLIDO',
        totalPendientes,
        totalVencidas,
        intentos: siguienteIntento,
        proveedorIntentoId,
        proveedorMensajeId: null,
        codigoError,
        motivoError: motivoError.slice(0, 300),
      });
      this.logger.warn({
        evento: 'resumen_semanal.envio_fallido',
        empresaId: empresa.id,
        supervisorId: supervisor.id,
        periodo: periodo.periodo,
        codigoError,
        intentos: siguienteIntento,
      });
      return 'FALLIDO';
    }
  }

  private async guardarResultadoEnvio(entrada: {
    empresaId: string;
    supervisorId: string;
    periodo: string;
    periodoInicio: Date;
    periodoFin: Date;
    correoDestino: string | null;
    sedeNombre: string | null;
    areaNombre: string | null;
    estado: EstadoEnvioResumenSemanal;
    totalPendientes: number;
    totalVencidas: number;
    intentos: number;
    proveedorIntentoId?: string | null;
    proveedorMensajeId?: string | null;
    codigoError: string | null;
    motivoError: string | null;
  }) {
    await this.prisma.envioResumenSemanal.upsert({
      where: {
        empresaId_supervisorId_periodo: {
          empresaId: entrada.empresaId,
          supervisorId: entrada.supervisorId,
          periodo: entrada.periodo,
        },
      },
      create: {
        id: randomUUID(),
        empresaId: entrada.empresaId,
        supervisorId: entrada.supervisorId,
        periodo: entrada.periodo,
        periodoInicio: entrada.periodoInicio,
        periodoFin: entrada.periodoFin,
        correoDestino: entrada.correoDestino,
        sedeNombre: entrada.sedeNombre,
        areaNombre: entrada.areaNombre,
        estado: entrada.estado,
        totalPendientes: entrada.totalPendientes,
        totalVencidas: entrada.totalVencidas,
        intentos: entrada.intentos,
        proveedorIntentoId: entrada.proveedorIntentoId ?? null,
        proveedorMensajeId: entrada.proveedorMensajeId ?? null,
        codigoError: entrada.codigoError,
        motivoError: entrada.motivoError,
      },
      update: {
        correoDestino: entrada.correoDestino,
        sedeNombre: entrada.sedeNombre,
        areaNombre: entrada.areaNombre,
        estado: entrada.estado,
        totalPendientes: entrada.totalPendientes,
        totalVencidas: entrada.totalVencidas,
        intentos: entrada.intentos,
        proveedorIntentoId: entrada.proveedorIntentoId ?? null,
        proveedorMensajeId: entrada.proveedorMensajeId ?? null,
        codigoError: entrada.codigoError,
        motivoError: entrada.motivoError,
      },
    });
  }

  async obtenerPendientesEquipo(
    alcance: { empresaId: string; sedeId?: string | null; areaId?: string | null },
    hoy: string,
  ): Promise<PendienteResumenSemanalDto[]> {
    if (!alcance.sedeId && !alcance.areaId) return [];
    const filas = await this.prisma.$queryRaw<FilaPendienteResumenBD[]>(
      consultaPendientesEquipo(alcance, hoy),
    );
    return filas
      .map((fila) => mapearPendienteResumen(fila, hoy))
      .filter((item): item is PendienteResumenSemanalDto => item !== null);
  }

  async obtenerVistaPreviaSupervisor(
    sesion: UsuarioSesion,
    ahora = new Date(),
  ): Promise<VistaPreviaResumenSemanalDto> {
    if (sesion.rol !== 'SUPERVISOR' || !sesion.empresaId) {
      throw new ForbiddenException();
    }
    const periodo = periodoSemanalPeru(ahora);
    const empresaId = sesion.empresaId;
    const [supervisor, pendientes] = await Promise.all([
      this.prisma.usuario.findFirst({
        where: { id: sesion.id, empresaId },
        select: {
          email: true,
          sede: { select: { nombre: true } },
          area: { select: { nombre: true } },
        },
      }),
      sesion.sedeId || sesion.areaId
        ? this.obtenerPendientesEquipo(
            { empresaId, sedeId: sesion.sedeId, areaId: sesion.areaId },
            periodo.hoy,
          )
        : Promise.resolve([]),
    ]);

    const correoDestino = supervisor?.email?.trim() || null;
    const totalTrabajadores = new Set(pendientes.map((p) => p.trabajadorId)).size;

    return {
      periodo: periodo.periodo,
      periodoEtiqueta: periodo.etiqueta,
      alcance: {
        sede: supervisor?.sede?.nombre ?? null,
        area: supervisor?.area?.nombre ?? null,
      },
      correoDestino,
      correoValido: esCorreoValido(correoDestino),
      totalPendientes: pendientes.length,
      totalVencidas: pendientes.filter((p) => p.vencida).length,
      totalTrabajadores,
      pendientes,
    };
  }

  async consultarHistorial(
    sesion: UsuarioSesion,
    ahora = new Date(),
  ): Promise<RespuestaHistorialResumenSemanalDto> {
    if (
      !sesion.empresaId ||
      (sesion.rol !== 'ADMINISTRADOR_EMPRESA' && sesion.rol !== 'SUPERVISOR')
    ) {
      throw new ForbiddenException();
    }

    const esSupervisor = sesion.rol === 'SUPERVISOR';
    const [filas, vistaPrevia] = await Promise.all([
      this.prisma.envioResumenSemanal.findMany({
        where: {
          empresaId: sesion.empresaId,
          ...(esSupervisor ? { supervisorId: sesion.id } : {}),
        },
        orderBy: [{ actualizadoEn: 'desc' }, { id: 'desc' }],
        take: 100,
        include: {
          supervisor: {
            select: { nombres: true, apellidos: true, usuario: true },
          },
        },
      }),
      esSupervisor ? this.obtenerVistaPreviaSupervisor(sesion, ahora) : Promise.resolve(null),
    ]);

    const items: EnvioResumenSemanalItemDto[] = filas.map((fila) => ({
      id: fila.id,
      periodo: fila.periodo,
      periodoEtiqueta: etiquetaPeriodoDesdeFechas(
        fila.periodo,
        fila.periodoInicio,
        fila.periodoFin,
      ),
      supervisorId: fila.supervisorId,
      supervisorNombre: `${fila.supervisor.nombres} ${fila.supervisor.apellidos}`.trim(),
      supervisorUsuario: fila.supervisor.usuario,
      correoDestino: fila.correoDestino,
      sedeNombre: fila.sedeNombre,
      areaNombre: fila.areaNombre,
      estado: fila.estado,
      estadoEtiqueta: ETIQUETA_ESTADO_ENVIO[fila.estado],
      totalPendientes: fila.totalPendientes,
      totalVencidas: fila.totalVencidas,
      intentos: fila.intentos,
      proveedorIntentoId: fila.proveedorIntentoId,
      proveedorMensajeId: fila.proveedorMensajeId,
      codigoError: fila.codigoError,
      motivoError: fila.motivoError,
      procesadoEn: fila.actualizadoEn.toISOString(),
    }));

    return {
      programacion: dtoProgramacionResumen(ahora),
      notaProveedor: NOTA_ACEPTACION_PROVEEDOR,
      vistaPrevia,
      items,
    };
  }
}
