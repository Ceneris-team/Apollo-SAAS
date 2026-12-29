import type { HistorialCapacitacionesDto } from '@apollo/shared/src/dtos/historial-capacitaciones.dto';

export interface FirmaCertificadoPdf {
  nombre: string;
  cargo?: string | null;
  imagenDataUrl?: string;
}

export interface CertificadoPdfDatos {
  nombre: string;
  curso: string;
  fecha: string;
  nota: number | null;
  empresa?: string;
  documento?: string;
  logoDataUrl?: string;
  firmas?: FirmaCertificadoPdf[];
}

export interface FilaReportePdf {
  trabajador: string;
  sede: string | null;
  area: string | null;
  capacitacion: string;
  nota: number | null;
  aprobada: boolean;
  avance: number;
  estado?:
    | 'Aprobada'
    | 'Desaprobada'
    | 'En progreso'
    | 'PENDIENTE'
    | 'EN_CURSO'
    | 'SIN_INTENTOS'
    | 'DESAPROBADA'
    | 'APROBADA';
  fechaLimite?: string | null;
  urgencia?: 'VENCIDA' | 'HOY' | 'PRONTO' | null;
}

export function urlVerificacionCertificado(publicUrl: string, codigo: string) {
  return `${publicUrl.replace(/\/+$/, '')}/certificados/${encodeURIComponent(codigo)}`;
}

function escaparHtml(valor: string) {
  return valor.replace(/[&<>"']/g, (caracter) => {
    const entidades: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entidades[caracter];
  });
}

function formatoFecha(fecha: string) {
  return escaparHtml(
    new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'long',
      timeZone: 'America/Lima',
    }).format(new Date(fecha)),
  );
}

export function plantillaHistorialCapacitaciones(
  historial: HistorialCapacitacionesDto,
  ahora: Date,
) {
  const fecha = (valor: string | null) => (valor ? formatoFecha(valor) : '—');
  const filas = historial.capacitaciones
    .map((curso) => {
      const certificados = curso.certificados
        .map(
          (c) =>
            `<div class="certificado"><strong>${escaparHtml(c.titulo)}</strong> · ${c.vigente ? 'Vigente' : c.vencido ? 'Vencido' : 'Anterior'}<br>Nota ${c.nota === null ? '—' : `${c.nota}/20`} · Aprobado ${fecha(c.aprobadoEn)}<br>Emisión ${fecha(c.emitidoEn)}<br>${escaparHtml(c.codigo)}</div>`,
        )
        .join('');
      const evaluaciones = curso.evaluaciones
        .map(
          (e) => `<div>${fecha(e.fecha)} · ${e.nota === null ? 'Sin nota' : `${e.nota}/20`}</div>`,
        )
        .join('');
      const otrasAprobaciones = (curso.aprobaciones ?? [])
        .slice(1)
        .map(
          (a) =>
            `<div><strong>${escaparHtml(a.titulo)}</strong><br>Aprobado ${fecha(a.aprobadoEn)} · Nota ${a.nota ?? '-'}/20${a.version ? ` · Versión ${escaparHtml(a.version)}` : ''}</div>`,
        )
        .join('');
      return `<tr><td>${escaparHtml(curso.titulo)}${otrasAprobaciones}</td><td>${etiquetaEstadoReporte({ estado: curso.estado, aprobada: curso.estado === 'APROBADA' })}<br>${curso.avance}%</td><td>${curso.nota ?? '—'}</td><td>${curso.intentosUsados ?? '-'}/${curso.intentosMaximos ?? '-'}${evaluaciones}</td><td>Asignación: ${fecha(curso.asignadaEn)}<br>Inicio: ${fecha(curso.iniciadoEn)}<br>Fin: ${fecha(curso.completadoEn)}<br>Aprobación: ${fecha(curso.aprobadoEn)}</td><td>${certificados || 'Sin certificado'}</td></tr>`;
    })
    .join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font: 12px Arial, sans-serif; color: #183044; }
    h1 { color: #07587d; font-size: 24px; margin: 8px 0; }
    h2 { font-size: 16px; margin: 8px 0; }
    table { border-collapse: collapse; width: 100%; table-layout: fixed; margin-top: 16px; }
    thead { display: table-header-group; }
    th { background: #e4edf3; text-align: left; }
    th, td { border: 1px solid #c6d3df; padding: 8px; vertical-align: top; overflow-wrap: anywhere; }
    .certificado { margin-bottom: 6px; break-inside: avoid; }
  </style></head><body><strong>Apollo · Formación</strong>
    <h1>Historial de capacitaciones</h1><h2>${escaparHtml(historial.trabajador)}</h2>
    <p>${[historial.sede, historial.area, historial.puesto]
      .filter(Boolean)
      .map((v) => escaparHtml(v!))
      .join(' · ')}</p>
    <p>Generado el ${fecha(ahora.toISOString())} · ${historial.capacitaciones.length} capacitaciones</p>
    <table><thead><tr><th style="width:21%">Capacitación</th><th style="width:13%">Estado / avance</th><th style="width:7%">Nota /20</th><th style="width:8%">Intentos</th><th style="width:24%">Fechas</th><th>Certificados</th></tr></thead><tbody>${filas || '<tr><td colspan="6">No tiene capacitaciones registradas.</td></tr>'}</tbody></table>
  </body></html>`;
}

function etiquetaEstadoReporte(fila: Pick<FilaReportePdf, 'estado' | 'aprobada'>) {
  switch (fila.estado) {
    case 'PENDIENTE':
      return 'Sin empezar';
    case 'EN_CURSO':
      return 'En progreso';
    case 'SIN_INTENTOS':
      return 'Sin intentos';
    case 'DESAPROBADA':
      return 'Desaprobada';
    case 'APROBADA':
    case 'Aprobada':
      return 'Aprobada';
    case 'Desaprobada':
      return 'Desaprobada';
    case 'En progreso':
      return 'En progreso';
    default:
      return fila.aprobada ? 'Aprobada' : 'En progreso';
  }
}

function fechaLimiteReporte(fecha: string | null | undefined) {
  return fecha ? escaparHtml(fecha.split('-').reverse().join('/')) : '—';
}

export function plantillaCertificado(
  datos: CertificadoPdfDatos,
  codigo: string,
  qr: string,
  urlVerificacion: string,
) {
  const nombreTamano = datos.nombre.length > 160 ? 18 : datos.nombre.length > 100 ? 21 : 28;
  const cursoTamano = datos.curso.length > 150 ? 15 : datos.curso.length > 100 ? 17 : 21;
  const firmas = datos.firmas?.length
    ? datos.firmas
        .map(
          (firma) =>
            `<div class="firma">
              ${firma.imagenDataUrl ? `<img class="firma-trazo" src="${escaparHtml(firma.imagenDataUrl)}" alt="">` : ''}
              <div class="firma-datos${Math.max(firma.nombre.length, firma.cargo?.length ?? 0) > 60 ? ' firma-datos-largos' : ''}"><strong>${escaparHtml(firma.nombre)}</strong>${firma.cargo ? `<span>${escaparHtml(firma.cargo)}</span>` : ''}</div>
            </div>`,
        )
        .join('')
    : `<div class="firma"><div class="firma-datos"><strong>${escaparHtml(datos.empresa ?? 'Apollo')}</strong><span>Firma institucional</span></div></div>`;
  const logo = datos.logoDataUrl
    ? `<img class="logo" src="${escaparHtml(datos.logoDataUrl)}" alt="Logo de la empresa">`
    : '';

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #183044; font: 16px Arial, sans-serif; }
    main { min-height: 185mm; border: 2px solid #1686a3; padding: 13mm 22mm 6mm; text-align: center; position: relative; }
    .logo { position: absolute; left: 22mm; top: 14mm; max-width: 32mm; max-height: 18mm; }
    .marca { margin: 0; color: #07587d; font-size: 15px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; }
    h1 { margin: 8mm 0 4mm; color: #007491; font-size: 27px; text-transform: uppercase; }
    .nombre { margin: 4mm 0; font-size: ${nombreTamano}px; line-height: 1.15; font-weight: 700; }
    .curso { margin: 4mm 0; color: #07587d; font-size: ${cursoTamano}px; line-height: 1.15; font-weight: 700; }
    .nota { margin: 4mm 0; font-size: 14px; }
    .pie { margin: 5mm -4mm 0; display: grid; grid-template-columns: minmax(0, 1fr) 40mm 40mm; gap: 4mm; align-items: center; }
    .firmas { display: flex; align-items: end; justify-content: center; gap: 4mm; }
    .firma { flex: 1; min-width: 0; max-width: 52mm; overflow-wrap: anywhere; font-size: 11px; }
    .firma-trazo { display: block; width: 100%; height: 13mm; object-fit: contain; }
    .firma-datos { border-top: 1px solid #8298ab; padding-top: 2mm; }
    .firma-datos-largos { font-size: 8px; line-height: 1.1; }
    .pie .fecha { overflow-wrap: anywhere; }
    .firma span { display: block; margin-top: 1mm; color: #536b7d; }
    .qr { width: 28mm; height: 28mm; }
    .codigo { margin: 1mm 0 0; font: 9px monospace; overflow-wrap: anywhere; }
    .fecha { color: #536b7d; font-size: 13px; }
  </style>
</head>
<body>
  <main>
    ${logo}
    <p class="marca">Apollo · Formación</p>
    <h1>Certificado de aprobación</h1>
    ${datos.empresa ? `<p class="marca">${escaparHtml(datos.empresa)}</p>` : ''}
    <p>Se otorga el presente certificado a</p>
    <p class="nombre">${escaparHtml(datos.nombre)}</p>
    ${datos.documento ? `<p class="nota">${escaparHtml(datos.documento)}</p>` : ''}
    <p>por haber completado y aprobado la capacitación</p>
    <p class="curso">${escaparHtml(datos.curso)}</p>
    <p class="nota">Nota final: <strong>${datos.nota === null ? 'No registrada' : `${datos.nota} / 20`}</strong></p>
    <p class="fecha">Emitido el ${formatoFecha(datos.fecha)}</p>
    <footer class="pie">
      <div class="firmas">${firmas}</div>
      <div>
        <img class="qr" src="${escaparHtml(qr)}" alt="Código QR de verificación">
        <p class="codigo">Código: ${escaparHtml(codigo)}</p>
      </div>
      <div class="fecha">Verificación pública<br>${escaparHtml(urlVerificacion)}</div>
    </footer>
  </main>
</body>
</html>`;
}

/** HU-12: sede y área que limitan el reporte del supervisor. */
export interface AlcanceReportePdf {
  sede: string | null;
  area: string | null;
}

export function plantillaReporte(
  filas: FilaReportePdf[],
  pagina: number,
  generadoEn: Date,
  alcance: AlcanceReportePdf | null = null,
  qr?: string,
  urlVerificacion?: string,
  empresa = 'Apollo',
) {
  const limite = [
    `Empresa ${empresa}`,
    ...(alcance
      ? [alcance.sede && `Sede ${alcance.sede}`, alcance.area && `Área ${alcance.area}`]
      : []),
  ]
    .filter(Boolean)
    .join(' · ');
  const filasHtml = filas
    .map(
      (fila) => `<tr>
        <td>${escaparHtml(fila.trabajador)}</td>
        <td>${escaparHtml(fila.sede ?? '—')}</td>
        <td>${escaparHtml(fila.area ?? '—')}</td>
        <td>${escaparHtml(fila.capacitacion)}</td>
        <td>${fila.nota === null ? '—' : `${fila.nota} / 20`}</td>
        <td>${fila.urgencia === 'VENCIDA' ? '<strong class="vencida">Vencida · </strong>' : ''}${escaparHtml(etiquetaEstadoReporte(fila))}</td>
        <td>${fechaLimiteReporte(fila.fechaLimite)}</td>
        <td>${fila.aprobada ? 100 : Math.round(fila.avance)}%</td>
      </tr>`,
    )
    .join('');
  const fecha = new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  }).format(generadoEn);

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <style>
    @page { size: A4 landscape; margin: 14mm; }
    * { box-sizing: border-box; }
    body { color: #183044; font: 12px Arial, sans-serif; }
    h1 { margin: 0 0 3mm; color: #07587d; font-size: 22px; }
    .fecha { margin: 0 0 8mm; color: #536b7d; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 3mm 2mm; border-bottom: 1px solid #d5e0e7; text-align: left; vertical-align: top; }
    th { background: #eaf4f8; color: #07587d; font-size: 10px; text-transform: uppercase; }
    tr { break-inside: avoid; }
    .vacio { padding: 12mm; color: #536b7d; text-align: center; }
    .vencida { color: #a12626; }
    footer { margin-top: 7mm; color: #536b7d; font-size: 10px; text-align: right; }
    .verificacion { position: absolute; right: 14mm; bottom: 14mm; text-align: center; font-size: 8px; }
    .verificacion img { width: 22mm; height: 22mm; }
  </style>
</head>
<body>
  <h1>Reporte de formación</h1>
  <p class="fecha">${limite ? `${escaparHtml(limite)} · ` : ''}Página ${pagina} · Generado el ${escaparHtml(fecha)}</p>
  <table>
    <thead><tr><th>Trabajador</th><th>Sede</th><th>Área</th><th>Capacitación</th><th>Nota</th><th>Estado</th><th>Fecha límite</th><th>Avance</th></tr></thead>
    <tbody>${filasHtml || '<tr><td class="vacio" colspan="8">No hay capacitaciones para los filtros seleccionados.</td></tr>'}</tbody>
  </table>
  ${qr ? `<aside class="verificacion"><img src="${escaparHtml(qr)}" alt="QR del reporte"><br>${urlVerificacion ? escaparHtml(urlVerificacion) : ''}</aside>` : ''}
  <footer>Apollo · Reporte generado desde la plataforma</footer>
</body>
</html>`;
}
