import { ForbiddenException, Injectable } from '@nestjs/common';
import type {
  ActorBitacoraDto,
  AmbitoBitacoraDto,
  EmpresaFiltroBitacoraDto,
  EventoBitacoraItemDto,
  RespuestaBitacoraDto,
  TipoAccionBitacora,
} from '@apollo/shared/src/dtos/bitacora.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import { MSJ_SIN_PERMISO } from '../auth/mensajes';
import type { CampoFotoIdentidad, Prisma, Rol } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CATALOGO_ACCIONES_BITACORA,
  esTipoAccionBitacora,
  normalizarBusquedaBitacora,
  opcionesAccionParaRol,
  RETENCION_BITACORA_ANIOS,
  sanitizarTextoBitacora,
} from './bitacora.catalogo';
import { validarFiltrosBitacora } from './bitacora.filtros';

export interface RegistrarEventoBitacoraInput {
  ambito: AmbitoBitacoraDto;
  empresaId: string | null;
  actor: Pick<UsuarioSesion, 'id' | 'usuario' | 'rol'> & {
    nombreCompleto?: string;
  };
  accion: TipoAccionBitacora;
  recursoTipo: string;
  recursoId?: string | null;
  recursoEtiqueta: string;
  detalle?: string | null;
}

interface EventoInterno extends EventoBitacoraItemDto {
  ocurridoEnMs: number;
}

const NOMBRE_PLAN: Record<string, string> = {
  BASICO: 'Básico',
  ESTANDAR: 'Estándar',
  PREMIUM: 'Premium',
};

const ETIQUETA_FOTO_IDENTIDAD: Record<CampoFotoIdentidad, string> = {
  anverso: 'anverso del documento',
  reverso: 'reverso del documento',
  selfie: 'fotografía selfie',
};

const ETIQUETA_TIPO_RECURSO: Record<string, string> = {
  EMPRESA: 'Empresa',
  USUARIO: 'Usuario',
  DOCUMENTO_IDENTIDAD: 'Documento de identidad',
  VERIFICACION_IDENTIDAD: 'Verificación de identidad',
  PLAN_LIMITES: 'Plan y límites',
  TEMA_EMPRESA: 'Tema de marca',
};

function formatearNombrePersona(
  persona: { nombres: string; apellidos: string } | null | undefined,
  respaldo: string,
): string {
  if (!persona) return respaldo;
  const completo = `${persona.nombres} ${persona.apellidos}`.trim().replace(/\s+/g, ' ');
  return completo || respaldo;
}

function formatearEtiquetaUsuario(
  persona: { nombres: string; apellidos: string; usuario?: string | null } | null | undefined,
  respaldo = 'Usuario registrado',
): string {
  if (!persona) return respaldo;
  const nombre = formatearNombrePersona(persona, respaldo);
  return persona.usuario ? `${nombre} (${persona.usuario})` : nombre;
}

function actorDesdeRelacion(
  actorId: string,
  relacion:
    | { id?: string; nombres: string; apellidos: string; usuario?: string | null; rol?: Rol }
    | null
    | undefined,
  respaldoPlataforma: boolean,
): ActorBitacoraDto {
  if (relacion) {
    return {
      id: relacion.id ?? actorId,
      nombre: formatearNombrePersona(relacion, relacion.usuario ?? 'Administrador'),
      usuario: relacion.usuario ?? null,
      rol: relacion.rol ?? (respaldoPlataforma ? 'SUPERADMIN' : 'ADMINISTRADOR_EMPRESA'),
    };
  }
  if (respaldoPlataforma) {
    return {
      id: actorId,
      nombre: 'Superadministrador de plataforma',
      usuario: null,
      rol: 'SUPERADMIN',
    };
  }
  return {
    id: actorId,
    nombre: 'Usuario registrado',
    usuario: null,
    rol: 'ADMINISTRADOR_EMPRESA',
  };
}

function coincideActor(actor: ActorBitacoraDto, palabrasActor: string[]): boolean {
  if (palabrasActor.length === 0) return true;
  const base = normalizarBusquedaBitacora(`${actor.nombre} ${actor.usuario ?? ''}`);
  return palabrasActor.every((palabra) => base.includes(palabra));
}

function rangoFechaPrisma(desde?: Date, hasta?: Date): Prisma.DateTimeFilter | undefined {
  if (!desde && !hasta) return undefined;
  return {
    ...(desde && { gte: desde }),
    ...(hasta && { lte: hasta }),
  };
}

@Injectable()
export class BitacoraService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra un nuevo evento administrativo inmutable en `eventos_bitacora`,
   * garantizando que no se almacenen contraseñas, tokens ni datos sensibles.
   * DEF-270: admite un TransactionClient para escribir acción y evento en la misma transacción.
   */
  async registrar(
    entrada: RegistrarEventoBitacoraInput,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await this.registrarVarios([entrada], tx);
  }

  /**
   * DEF-269 y DEF-270: registra uno o varios eventos administrativos de forma atómica
   * dentro de la transacción activa (p. ej. carga masiva de usuarios desde Excel).
   */
  async registrarVarios(
    entradas: readonly RegistrarEventoBitacoraInput[],
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (entradas.length === 0) return;
    const db = tx ?? this.prisma;

    const nombresPorActor = new Map<string, string>();
    const idsSinNombre = [
      ...new Set(entradas.filter((e) => !e.actor.nombreCompleto?.trim()).map((e) => e.actor.id)),
    ];
    if (idsSinNombre.length > 0) {
      const encontrados = await db.usuario
        .findMany({
          where: { id: { in: idsSinNombre } },
          select: { id: true, nombres: true, apellidos: true },
        })
        .catch(() => []);
      for (const persona of encontrados) {
        const nombre = formatearNombrePersona(persona, '');
        if (nombre) nombresPorActor.set(persona.id, nombre);
      }
    }

    const filas = entradas.map((entrada) => {
      const actorNombre =
        entrada.actor.nombreCompleto?.trim() ||
        nombresPorActor.get(entrada.actor.id) ||
        (entrada.actor.rol === 'SUPERADMIN'
          ? 'Superadministrador de plataforma'
          : entrada.actor.usuario);

      const etiquetaLimpia =
        sanitizarTextoBitacora(entrada.recursoEtiqueta, 250) ?? entrada.recursoTipo;
      const detalleLimpio = sanitizarTextoBitacora(entrada.detalle, 500);

      return {
        ambito: entrada.ambito,
        empresaId: entrada.empresaId,
        actorId: entrada.actor.id,
        actorNombre: actorNombre.slice(0, 250),
        actorUsuario: entrada.actor.usuario.slice(0, 80),
        actorRol: entrada.actor.rol,
        accion: entrada.accion,
        recursoTipo: entrada.recursoTipo.slice(0, 40),
        recursoId: entrada.recursoId ? entrada.recursoId.slice(0, 100) : null,
        recursoEtiqueta: etiquetaLimpia,
        detalle: detalleLimpio,
      };
    });

    if (filas.length === 1) {
      await db.eventoBitacora.create({ data: filas[0] });
    } else {
      for (let i = 0; i < filas.length; i += 1000) {
        await db.eventoBitacora.createMany({ data: filas.slice(i, i + 1000) });
      }
    }
  }

  async etiquetaEmpresaPorId(empresaId: string): Promise<string> {
    const emp = await this.prisma.empresa
      .findUnique({ where: { id: empresaId }, select: { razonSocial: true } })
      .catch(() => null);
    return emp?.razonSocial ?? 'Empresa registrada';
  }

  async etiquetaUsuarioPorId(empresaId: string, usuarioId: string): Promise<string> {
    const usr = await this.prisma.usuario
      .findFirst({
        where: { id: usuarioId, empresaId },
        select: { nombres: true, apellidos: true, usuario: true },
      })
      .catch(() => null);
    return formatearEtiquetaUsuario(usr, 'Usuario de la empresa');
  }

  /**
   * HU-73: consulta unificada, sanitizada y paginada de las acciones administrativas
   * disponibles dentro del ámbito que corresponde al usuario autenticado.
   */
  async consultar(
    sesion: UsuarioSesion,
    query: Record<string, unknown> = {},
  ): Promise<RespuestaBitacoraDto> {
    const filtros = validarFiltrosBitacora(query, sesion);
    const esSuperadmin = sesion.rol === 'SUPERADMIN';
    const empresaScope = esSuperadmin ? filtros.empresaId : sesion.empresaId!;
    if (!esSuperadmin && !empresaScope) {
      throw new ForbiddenException(MSJ_SIN_PERMISO);
    }

    const fechaFiltro = rangoFechaPrisma(filtros.desde, filtros.hasta);
    const quiereAccion = (...acciones: TipoAccionBitacora[]) =>
      !filtros.accion || acciones.includes(filtros.accion);

    const eventos: EventoInterno[] = [];

    // 1 y 2. Suspensión/reactivación (HU-02) y cambios de plan/límites (HU-03).
    const filasEmpresa = quiereAccion('EMPRESA_SUSPENDIDA', 'EMPRESA_REACTIVADA')
      ? await this.prisma.auditoriaEmpresa.findMany({
          where: {
            ...(empresaScope && { empresaId: empresaScope }),
            ...(filtros.accion === 'EMPRESA_SUSPENDIDA' && { accion: 'SUSPENDER' }),
            ...(filtros.accion === 'EMPRESA_REACTIVADA' && { accion: 'REACTIVAR' }),
            ...(fechaFiltro && { realizadoEn: fechaFiltro }),
          },
          orderBy: { realizadoEn: 'desc' },
          select: {
            id: true,
            accion: true,
            motivo: true,
            realizadoPorId: true,
            realizadoEn: true,
            empresa: { select: { razonSocial: true } },
            realizadoPor: {
              select: { id: true, nombres: true, apellidos: true, usuario: true, rol: true },
            },
          },
        })
      : [];

    const filasLimites = quiereAccion('PLAN_LIMITES_ACTUALIZADOS')
      ? await this.prisma.cambioLimitesEmpresa.findMany({
          where: {
            ...(empresaScope && { empresaId: empresaScope }),
            ...(fechaFiltro && { realizadoEn: fechaFiltro }),
          },
          orderBy: { realizadoEn: 'desc' },
          select: {
            id: true,
            planAnteriorId: true,
            planNuevoId: true,
            realizadoPorId: true,
            realizadoEn: true,
            empresa: { select: { razonSocial: true } },
            realizadoPor: {
              select: { id: true, nombres: true, apellidos: true, usuario: true, rol: true },
            },
          },
        })
      : [];

    // DEF-271: cuando consulta un administrador de empresa, RLS sobre `usuarios` oculta la fila
    // del superadministrador (`realizadoPor === null`). Resolvemos su nombre/usuario real con la
    // función SECURITY DEFINER dedicada para mostrar siempre el mismo actor en todas sus acciones.
    const mapaActoresPlataforma = new Map<
      string,
      { id: string; nombres: string; apellidos: string; usuario: string; rol: Rol }
    >();
    const idsPlataformaFaltantes = [
      ...new Set(
        [...filasEmpresa, ...filasLimites]
          .filter((f) => !f.realizadoPor)
          .map((f) => f.realizadoPorId),
      ),
    ];
    if (idsPlataformaFaltantes.length > 0 && typeof this.prisma.$queryRaw === 'function') {
      const actoresPlataforma = await this.prisma.$queryRaw<
        { id: string; nombres: string; apellidos: string; usuario: string; rol: Rol }[]
      >`SELECT id, nombres, apellidos, usuario, rol FROM obtener_actores_plataforma_bitacora(${idsPlataformaFaltantes}::uuid[])`.catch(
        () => [],
      );
      for (const actor of actoresPlataforma) {
        mapaActoresPlataforma.set(actor.id, actor);
      }
    }

    for (const fila of filasEmpresa) {
      const codigo: TipoAccionBitacora =
        fila.accion === 'SUSPENDER' ? 'EMPRESA_SUSPENDIDA' : 'EMPRESA_REACTIVADA';
      const def = CATALOGO_ACCIONES_BITACORA[codigo];
      const resumenEstado =
        fila.accion === 'SUSPENDER'
          ? 'Estado cambiado de Activa a Suspendida'
          : 'Estado cambiado de Suspendida a Activa';
      const detalle = sanitizarTextoBitacora(
        fila.motivo ? `${resumenEstado} · Motivo: ${fila.motivo}` : resumenEstado,
      );
      eventos.push({
        id: `aud-emp-${fila.id}`,
        ocurridoEn: fila.realizadoEn.toISOString(),
        ocurridoEnMs: fila.realizadoEn.getTime(),
        ambito: def.ambito,
        accion: codigo,
        accionEtiqueta: def.etiqueta,
        actor: actorDesdeRelacion(
          fila.realizadoPorId,
          fila.realizadoPor ?? mapaActoresPlataforma.get(fila.realizadoPorId),
          true,
        ),
        recurso: {
          tipo: 'Empresa',
          etiqueta: fila.empresa.razonSocial,
          empresaNombre: fila.empresa.razonSocial,
        },
        detalle,
      });
    }

    for (const fila of filasLimites) {
      const def = CATALOGO_ACCIONES_BITACORA.PLAN_LIMITES_ACTUALIZADOS;
      const planAntes = NOMBRE_PLAN[fila.planAnteriorId] ?? fila.planAnteriorId;
      const planDespues = NOMBRE_PLAN[fila.planNuevoId] ?? fila.planNuevoId;
      const detalle =
        fila.planAnteriorId === fila.planNuevoId
          ? `Ajuste de límites personalizados en plan ${planDespues}`
          : `Plan actualizado de ${planAntes} a ${planDespues}`;
      eventos.push({
        id: `lim-emp-${fila.id}`,
        ocurridoEn: fila.realizadoEn.toISOString(),
        ocurridoEnMs: fila.realizadoEn.getTime(),
        ambito: def.ambito,
        accion: 'PLAN_LIMITES_ACTUALIZADOS',
        accionEtiqueta: def.etiqueta,
        actor: actorDesdeRelacion(
          fila.realizadoPorId,
          fila.realizadoPor ?? mapaActoresPlataforma.get(fila.realizadoPorId),
          true,
        ),
        recurso: {
          tipo: 'Plan y límites',
          etiqueta: fila.empresa.razonSocial,
          empresaNombre: fila.empresa.razonSocial,
        },
        detalle: sanitizarTextoBitacora(detalle),
      });
    }

    // 3. Fuentes exclusivas del ámbito interno de la empresa (solo ADMINISTRADOR_EMPRESA).
    if (!esSuperadmin && empresaScope) {
      // 3a. Acceso a documentos de identidad (HT-24: accesos_fotos_identidad).
      if (quiereAccion('ACCESO_DOCUMENTO_IDENTIDAD')) {
        const filasAccesos = await this.prisma.accesoFotoIdentidad.findMany({
          where: {
            empresaId: empresaScope,
            ...(fechaFiltro && { consultadoEn: fechaFiltro }),
          },
          orderBy: { consultadoEn: 'desc' },
          select: {
            id: true,
            usuarioId: true,
            actorId: true,
            foto: true,
            consultadoEn: true,
          },
        });

        if (filasAccesos.length > 0) {
          const idsUsuarios = [...new Set(filasAccesos.flatMap((f) => [f.actorId, f.usuarioId]))];
          const usuarios = await this.prisma.usuario.findMany({
            where: { empresaId: empresaScope, id: { in: idsUsuarios } },
            select: { id: true, nombres: true, apellidos: true, usuario: true, rol: true },
          });
          const mapaUsuarios = new Map(usuarios.map((u) => [u.id, u]));
          const def = CATALOGO_ACCIONES_BITACORA.ACCESO_DOCUMENTO_IDENTIDAD;

          for (const fila of filasAccesos) {
            const actorUsuario = mapaUsuarios.get(fila.actorId);
            const titular = mapaUsuarios.get(fila.usuarioId);
            eventos.push({
              id: `acc-id-${fila.id}`,
              ocurridoEn: fila.consultadoEn.toISOString(),
              ocurridoEnMs: fila.consultadoEn.getTime(),
              ambito: def.ambito,
              accion: 'ACCESO_DOCUMENTO_IDENTIDAD',
              accionEtiqueta: def.etiqueta,
              actor: actorDesdeRelacion(fila.actorId, actorUsuario, false),
              recurso: {
                tipo: 'Documento de identidad',
                etiqueta: formatearEtiquetaUsuario(titular, 'Trabajador de la empresa'),
              },
              detalle: `Visualización de ${ETIQUETA_FOTO_IDENTIDAD[fila.foto]}`,
            });
          }
        }
      }

      // 3b. Aprobación y rechazo de verificación de identidad (HU-61: verificaciones_identidad).
      if (quiereAccion('IDENTIDAD_APROBADA', 'IDENTIDAD_RECHAZADA')) {
        const filasVerif = await this.prisma.verificacionIdentidad.findMany({
          where: {
            empresaId: empresaScope,
            ...(filtros.accion === 'IDENTIDAD_APROBADA' && { estado: 'APROBADA' }),
            ...(filtros.accion === 'IDENTIDAD_RECHAZADA' && { estado: 'RECHAZADA' }),
            ...(filtros.accion === undefined && { estado: { in: ['APROBADA', 'RECHAZADA'] } }),
            ...(fechaFiltro && { verificadoEn: fechaFiltro }),
          },
          orderBy: { verificadoEn: 'desc' },
          select: {
            usuarioId: true,
            version: true,
            enviadoEn: true,
            estado: true,
            motivoRechazo: true,
            verificadoPorId: true,
            verificadoEn: true,
            nombreVerificado: true,
            verificadoPor: {
              select: { id: true, nombres: true, apellidos: true, usuario: true, rol: true },
            },
          },
        });

        if (filasVerif.length > 0) {
          const idsTitulares = [...new Set(filasVerif.map((f) => f.usuarioId))];
          const titulares = await this.prisma.usuario.findMany({
            where: { empresaId: empresaScope, id: { in: idsTitulares } },
            select: { id: true, nombres: true, apellidos: true, usuario: true },
          });
          const mapaTitulares = new Map(titulares.map((u) => [u.id, u]));

          for (const fila of filasVerif) {
            const codigo: TipoAccionBitacora =
              fila.estado === 'APROBADA' ? 'IDENTIDAD_APROBADA' : 'IDENTIDAD_RECHAZADA';
            const def = CATALOGO_ACCIONES_BITACORA[codigo];
            const titular = mapaTitulares.get(fila.usuarioId);
            const etiquetaTitular = titular
              ? formatearEtiquetaUsuario(titular)
              : fila.nombreVerificado || 'Trabajador de la empresa';
            const detalle =
              fila.estado === 'APROBADA'
                ? 'Documento y selfie verificados'
                : sanitizarTextoBitacora(
                    fila.motivoRechazo
                      ? `Envío rechazado · Motivo: ${fila.motivoRechazo}`
                      : 'Envío rechazado',
                  );

            eventos.push({
              id: `ver-id-${fila.usuarioId}-${fila.version}-${fila.enviadoEn.getTime()}`,
              ocurridoEn: fila.verificadoEn.toISOString(),
              ocurridoEnMs: fila.verificadoEn.getTime(),
              ambito: def.ambito,
              accion: codigo,
              accionEtiqueta: def.etiqueta,
              actor: actorDesdeRelacion(fila.verificadoPorId, fila.verificadoPor, false),
              recurso: {
                tipo: 'Verificación de identidad',
                etiqueta: etiquetaTitular,
              },
              detalle,
            });
          }
        }
      }

      // 3c. Cambios de sede, área y puesto de trabajadores (HU-16: historial_puestos).
      if (quiereAccion('PUESTO_USUARIO_CAMBIADO')) {
        const filasPuesto = await this.prisma.historialPuesto.findMany({
          where: {
            empresaId: empresaScope,
            ...(fechaFiltro && { realizadoEn: fechaFiltro }),
          },
          orderBy: { realizadoEn: 'desc' },
          select: {
            id: true,
            realizadoPorId: true,
            realizadoEn: true,
            usuario: { select: { nombres: true, apellidos: true, usuario: true } },
            realizadoPor: {
              select: { id: true, nombres: true, apellidos: true, usuario: true, rol: true },
            },
            puestoAnterior: { select: { nombre: true } },
            puestoNuevo: { select: { nombre: true } },
            sedeNueva: { select: { nombre: true } },
          },
        });

        const def = CATALOGO_ACCIONES_BITACORA.PUESTO_USUARIO_CAMBIADO;
        for (const fila of filasPuesto) {
          const transicion = fila.puestoAnterior
            ? `${fila.puestoAnterior.nombre} → ${fila.puestoNuevo.nombre}`
            : `Asignado a ${fila.puestoNuevo.nombre}`;
          eventos.push({
            id: `his-pue-${fila.id}`,
            ocurridoEn: fila.realizadoEn.toISOString(),
            ocurridoEnMs: fila.realizadoEn.getTime(),
            ambito: def.ambito,
            accion: 'PUESTO_USUARIO_CAMBIADO',
            accionEtiqueta: def.etiqueta,
            actor: actorDesdeRelacion(fila.realizadoPorId, fila.realizadoPor, false),
            recurso: {
              tipo: 'Usuario',
              etiqueta: formatearEtiquetaUsuario(fila.usuario),
            },
            detalle: sanitizarTextoBitacora(`${transicion} · Sede ${fila.sedeNueva.nombre}`),
          });
        }
      }
    }

    // 4. Eventos administrativos registrados en `eventos_bitacora` (HU-73).
    // DEF-268: el superadministrador también ve las acciones de ámbito PLATAFORMA que realizó
    // sobre usuarios desde el panel de la empresa (nunca las de ámbito EMPRESA).
    const accionesTablaBitacora: TipoAccionBitacora[] = esSuperadmin
      ? [
          'EMPRESA_CREADA',
          'ADMIN_EMPRESA_CREADO',
          'PASSWORD_ADMIN_RESTABLECIDO',
          'TEMA_EMPRESA_ACTUALIZADO',
          'USUARIO_EDITADO',
          'USUARIO_DESACTIVADO',
          'USUARIO_REACTIVADO',
        ]
      : [
          'EMPRESA_CREADA',
          'ADMIN_EMPRESA_CREADO',
          'PASSWORD_ADMIN_RESTABLECIDO',
          'TEMA_EMPRESA_ACTUALIZADO',
          'USUARIO_CREADO',
          'USUARIO_EDITADO',
          'USUARIO_DESACTIVADO',
          'USUARIO_REACTIVADO',
          'PASSWORD_USUARIO_RESTABLECIDO',
        ];

    if (quiereAccion(...accionesTablaBitacora)) {
      const filasBitacora = await this.prisma.eventoBitacora.findMany({
        where: {
          ...(esSuperadmin ? { ambito: 'PLATAFORMA' } : { empresaId: empresaScope! }),
          ...(esSuperadmin && empresaScope && { empresaId: empresaScope }),
          ...(filtros.accion && { accion: filtros.accion }),
          ...(fechaFiltro && { ocurridoEn: fechaFiltro }),
        },
        orderBy: { ocurridoEn: 'desc' },
      });

      const idsEmpresas = [
        ...new Set(filasBitacora.map((f) => f.empresaId).filter((id): id is string => !!id)),
      ];
      const mapaEmpresas = new Map<string, string>();
      if (esSuperadmin && idsEmpresas.length > 0) {
        const empresas = await this.prisma.empresa.findMany({
          where: { id: { in: idsEmpresas } },
          select: { id: true, razonSocial: true },
        });
        for (const emp of empresas) mapaEmpresas.set(emp.id, emp.razonSocial);
      }

      for (const fila of filasBitacora) {
        if (!esTipoAccionBitacora(fila.accion)) continue;
        const def = CATALOGO_ACCIONES_BITACORA[fila.accion];
        if (esSuperadmin && !def.visibleParaSuperadmin) continue;

        eventos.push({
          id: `evt-bit-${fila.id}`,
          ocurridoEn: fila.ocurridoEn.toISOString(),
          ocurridoEnMs: fila.ocurridoEn.getTime(),
          ambito: fila.ambito,
          accion: fila.accion,
          accionEtiqueta: def.etiqueta,
          actor: {
            id: fila.actorId,
            nombre: sanitizarTextoBitacora(fila.actorNombre, 250) ?? 'Administrador',
            usuario: sanitizarTextoBitacora(fila.actorUsuario, 80),
            rol: fila.actorRol,
          },
          recurso: {
            tipo: ETIQUETA_TIPO_RECURSO[fila.recursoTipo] ?? fila.recursoTipo,
            etiqueta: sanitizarTextoBitacora(fila.recursoEtiqueta, 250) ?? 'Recurso',
            ...(esSuperadmin
              ? {
                  empresaNombre: fila.empresaId ? (mapaEmpresas.get(fila.empresaId) ?? null) : null,
                }
              : {}),
          },
          detalle: sanitizarTextoBitacora(fila.detalle, 500),
        });
      }
    }

    const filtrados = eventos
      .filter((evento) => coincideActor(evento.actor, filtros.palabrasActor))
      .sort((a, b) => b.ocurridoEnMs - a.ocurridoEnMs || a.id.localeCompare(b.id));

    const total = filtrados.length;
    const paginas = Math.ceil(total / filtros.tamano);
    const inicio = (filtros.pagina - 1) * filtros.tamano;
    const items: EventoBitacoraItemDto[] = filtrados
      .slice(inicio, inicio + filtros.tamano)
      .map(({ ocurridoEnMs: _ms, ...publico }) => {
        void _ms;
        return publico;
      });

    let empresasDisponibles: EmpresaFiltroBitacoraDto[] | undefined;
    if (esSuperadmin) {
      empresasDisponibles = await this.prisma.empresa.findMany({
        orderBy: { razonSocial: 'asc' },
        select: { id: true, razonSocial: true },
      });
    }

    return {
      items,
      total,
      pagina: filtros.pagina,
      tamano: filtros.tamano,
      paginas,
      retencionAnios: RETENCION_BITACORA_ANIOS,
      tiposAccionDisponibles: opcionesAccionParaRol(
        esSuperadmin ? 'SUPERADMIN' : 'ADMINISTRADOR_EMPRESA',
      ),
      ...(empresasDisponibles ? { empresasDisponibles } : {}),
    };
  }
}
