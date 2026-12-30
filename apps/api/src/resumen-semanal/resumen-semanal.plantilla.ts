import type { PendienteResumenSemanalDto } from '@apollo/shared/src/dtos/resumen-semanal.dto';
import type { PeriodoSemanalPeru } from './resumen-semanal.periodo';

const ETIQUETA_ESTADO_PENDIENTE: Record<PendienteResumenSemanalDto['estado'], string> = {
  PENDIENTE: 'Sin empezar',
  EN_CURSO: 'En progreso',
  SIN_INTENTOS: 'Sin intentos',
  DESAPROBADA: 'Desaprobada',
};

export interface DatosCorreoResumenSemanal {
  empresaNombre: string;
  supervisorNombre: string;
  sedeNombre: string | null;
  areaNombre: string | null;
  periodo: PeriodoSemanalPeru;
  pendientes: PendienteResumenSemanalDto[];
}

export interface CorreoResumenSemanalGenerado {
  asunto: string;
  texto: string;
  html: string;
}

function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function limpiarAsunto(valor: string): string {
  return valor
    .replace(/[\r\n\0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatearFechaLimite(fechaLimite: string | null, vencida: boolean): string {
  if (!fechaLimite) return 'Sin fecha límite';
  const [anio, mes, dia] = fechaLimite.split('-');
  const legible = `${dia}/${mes}/${anio}`;
  return vencida ? `${legible} (vencida)` : legible;
}

function etiquetaAlcance(sedeNombre: string | null, areaNombre: string | null): string {
  return [sedeNombre && `Sede ${sedeNombre}`, areaNombre && `Área ${areaNombre}`]
    .filter(Boolean)
    .join(' · ');
}

/**
 * HU-74 (CA-2 y CA-5): arma asunto, texto plano y HTML del resumen semanal de
 * pendientes del equipo de un supervisor. Cubre tanto el caso con pendientes
 * (incluyendo fecha límite cuando esté registrada) como el caso sin pendientes.
 */
export function construirCorreoResumenSemanal(
  datos: DatosCorreoResumenSemanal,
): CorreoResumenSemanalGenerado {
  const { empresaNombre, supervisorNombre, sedeNombre, areaNombre, periodo, pendientes } = datos;
  const alcance = etiquetaAlcance(sedeNombre, areaNombre) || 'Equipo asignado';
  const totalPendientes = pendientes.length;
  const totalVencidas = pendientes.filter((p) => p.vencida).length;
  const totalTrabajadores = new Set(pendientes.map((p) => p.trabajadorId)).size;

  const asunto = limpiarAsunto(
    totalPendientes === 0
      ? `Resumen semanal sin pendientes (${periodo.periodo}) · ${empresaNombre}`
      : `Resumen semanal de pendientes (${periodo.periodo}) · ${empresaNombre}`,
  );

  const lineasTexto: string[] = [
    `Hola ${supervisorNombre},`,
    '',
    `Este es el resumen semanal de capacitaciones pendientes de tu equipo en ${empresaNombre}.`,
    `Periodo: ${periodo.etiqueta} (hora de Perú)`,
    `Alcance: ${alcance}`,
    '',
  ];

  if (totalPendientes === 0) {
    lineasTexto.push(
      'Tu equipo no tiene capacitaciones pendientes registradas en este periodo.',
      '',
      'Cuando se asignen nuevas capacitaciones o alguna quede pendiente de recertificación, aparecerán en el próximo resumen semanal.',
    );
  } else {
    lineasTexto.push(
      `Resumen: ${totalPendientes} ${totalPendientes === 1 ? 'capacitación pendiente' : 'capacitaciones pendientes'} en ${totalTrabajadores} ${totalTrabajadores === 1 ? 'trabajador' : 'trabajadores'}${totalVencidas > 0 ? ` (${totalVencidas} ${totalVencidas === 1 ? 'vencida' : 'vencidas'})` : ''}.`,
      '',
      'Detalle de pendientes:',
    );
    for (const item of pendientes) {
      const estado = ETIQUETA_ESTADO_PENDIENTE[item.estado];
      const limite = formatearFechaLimite(item.fechaLimite, item.vencida);
      lineasTexto.push(
        `- ${item.trabajador} | ${item.capacitacion} | Estado: ${estado} (${item.avance}%) | Fecha límite: ${limite}`,
      );
    }
  }

  lineasTexto.push(
    '',
    'Ingresa a Apollo en la sección Reportes para dar seguimiento al avance de tu equipo.',
  );

  const filasHtml = pendientes
    .map((item) => {
      const estado = ETIQUETA_ESTADO_PENDIENTE[item.estado];
      const limite = formatearFechaLimite(item.fechaLimite, item.vencida);
      const estiloLimite = item.vencida ? 'color:#b42318;font-weight:600;' : 'color:#475467;';
      return `<tr>
        <td style="padding:10px 12px;border-bottom:1px solid #eaecf0;color:#101828;font-weight:500;">${escaparHtml(item.trabajador)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #eaecf0;color:#101828;">${escaparHtml(item.capacitacion)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #eaecf0;color:#475467;">${escaparHtml(estado)} (${item.avance}%)</td>
        <td style="padding:10px 12px;border-bottom:1px solid #eaecf0;${estiloLimite}">${escaparHtml(limite)}</td>
      </tr>`;
    })
    .join('\n');

  const bloqueContenidoHtml =
    totalPendientes === 0
      ? `<div style="margin:20px 0;padding:16px 20px;background:#ecfdf3;border:1px solid #abefc6;border-radius:10px;color:#067647;">
          <strong>Equipo al día:</strong> Tu equipo no tiene capacitaciones pendientes registradas en este periodo.
        </div>`
      : `<p style="margin:16px 0 12px;color:#344054;font-size:14px;">
          <strong>${totalPendientes}</strong> ${totalPendientes === 1 ? 'capacitación pendiente' : 'capacitaciones pendientes'} en <strong>${totalTrabajadores}</strong> ${totalTrabajadores === 1 ? 'trabajador' : 'trabajadores'}${totalVencidas > 0 ? ` · <span style="color:#b42318;font-weight:600;">${totalVencidas} ${totalVencidas === 1 ? 'vencida' : 'vencidas'}</span>` : ''}.
        </p>
        <table role="presentation" style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #eaecf0;border-radius:8px;overflow:hidden;">
          <thead>
            <tr style="background:#f9fafb;text-align:left;color:#475467;">
              <th style="padding:10px 12px;border-bottom:1px solid #eaecf0;">Trabajador</th>
              <th style="padding:10px 12px;border-bottom:1px solid #eaecf0;">Capacitación</th>
              <th style="padding:10px 12px;border-bottom:1px solid #eaecf0;">Estado</th>
              <th style="padding:10px 12px;border-bottom:1px solid #eaecf0;">Fecha límite</th>
            </tr>
          </thead>
          <tbody>
            ${filasHtml}
          </tbody>
        </table>`;

  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f2f4f7;font-family:Arial,Helvetica,sans-serif;color:#101828;">
    <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #eaecf0;border-radius:12px;padding:24px;">
      <p style="margin:0 0 4px;font-size:12px;font-weight:600;color:#155eef;text-transform:uppercase;letter-spacing:0.04em;">${escaparHtml(empresaNombre)}</p>
      <h1 style="margin:0 0 8px;font-size:20px;color:#101828;">Resumen semanal de capacitaciones pendientes</h1>
      <p style="margin:0 0 16px;font-size:14px;color:#475467;">
        Hola <strong>${escaparHtml(supervisorNombre)}</strong>, este es el seguimiento semanal de tu equipo.
      </p>
      <div style="padding:12px 16px;background:#f9fafb;border-radius:8px;font-size:13px;color:#344054;">
        <div><strong>Periodo:</strong> ${escaparHtml(periodo.etiqueta)} (hora de Perú)</div>
        <div style="margin-top:4px;"><strong>Alcance autorizado:</strong> ${escaparHtml(alcance)}</div>
      </div>
      ${bloqueContenidoHtml}
      <p style="margin:20px 0 0;font-size:12px;color:#667085;">
        Correo automático generado por Apollo para el seguimiento de formación SST. Consulta la sección Reportes en la plataforma para el detalle completo.
      </p>
    </div>
  </body>
</html>`;

  return {
    asunto,
    texto: lineasTexto.join('\n'),
    html,
  };
}
