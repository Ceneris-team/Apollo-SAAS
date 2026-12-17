export interface FirmaCertificadoPdf {
  nombre: string;
  cargo?: string;
}

export interface CertificadoPdfDatos {
  nombre: string;
  curso: string;
  fecha: string;
  nota: number | null;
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
  estado?: 'PENDIENTE' | 'EN_CURSO' | 'SIN_INTENTOS' | 'APROBADA';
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

export function plantillaCertificado(
  datos: CertificadoPdfDatos,
  codigo: string,
  qr: string,
  urlVerificacion: string,
) {
  const firmas = datos.firmas?.length
    ? datos.firmas
        .map(
          (firma) =>
            `<div class="firma"><strong>${escaparHtml(firma.nombre)}</strong>${firma.cargo ? `<span>${escaparHtml(firma.cargo)}</span>` : ''}</div>`,
        )
        .join('')
    : '<div class="firma"><strong>Apollo</strong><span>Firma institucional</span></div>';

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #183044; font: 16px Arial, sans-serif; }
    main { min-height: 186mm; border: 2px solid #1686a3; padding: 18mm 22mm 14mm; text-align: center; position: relative; }
    .marca { margin: 0; color: #07587d; font-size: 15px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; }
    h1 { margin: 8mm 0 4mm; color: #007491; font-size: 27px; text-transform: uppercase; }
    .nombre { margin: 4mm 0; font-size: 28px; font-weight: 700; }
    .curso { margin: 4mm 0; color: #07587d; font-size: 21px; font-weight: 700; }
    .nota { margin: 4mm 0; font-size: 14px; }
    .pie { position: absolute; inset: auto 18mm 10mm; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8mm; align-items: end; }
    .firmas { display: flex; justify-content: center; gap: 10mm; }
    .firma { min-width: 38mm; border-top: 1px solid #8298ab; padding-top: 2mm; font-size: 11px; }
    .firma span { display: block; margin-top: 1mm; color: #536b7d; }
    .qr { width: 28mm; height: 28mm; }
    .codigo { margin: 1mm 0 0; font: 9px monospace; overflow-wrap: anywhere; }
    .fecha { color: #536b7d; font-size: 13px; }
  </style>
</head>
<body>
  <main>
    <p class="marca">Apollo · Formación</p>
    <h1>Certificado de aprobación</h1>
    <p>Se otorga el presente certificado a</p>
    <p class="nombre">${escaparHtml(datos.nombre)}</p>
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
) {
  const limite = alcance
    ? [alcance.sede && `Sede ${alcance.sede}`, alcance.area && `Área ${alcance.area}`]
        .filter(Boolean)
        .join(' · ')
    : '';
  const filasHtml = filas
    .map(
      (fila) => `<tr>
        <td>${escaparHtml(fila.trabajador)}</td>
        <td>${escaparHtml(fila.sede ?? '—')}</td>
        <td>${escaparHtml(fila.area ?? '—')}</td>
        <td>${escaparHtml(fila.capacitacion)}</td>
        <td>${fila.nota === null ? '—' : `${fila.nota} / 20`}</td>
        <td>${fila.urgencia === 'VENCIDA' ? '<strong class="vencida">Vencida</strong><br>' : ''}${fila.aprobada ? 'Aprobada' : fila.estado === 'PENDIENTE' ? 'Sin empezar' : fila.estado === 'SIN_INTENTOS' ? 'Sin intentos' : 'En progreso'}</td>
        <td>${fila.fechaLimite ? escaparHtml(fila.fechaLimite.split('-').reverse().join('/')) : '-'}</td>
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
  </style>
</head>
<body>
  <h1>Reporte de formación</h1>
  <p class="fecha">${limite ? `${escaparHtml(limite)} · ` : ''}Página ${pagina} · Generado el ${escaparHtml(fecha)}</p>
  <table>
    <thead><tr><th>Trabajador</th><th>Sede</th><th>Área</th><th>Capacitación</th><th>Nota</th><th>Estado</th><th>Fecha límite</th><th>Avance</th></tr></thead>
    <tbody>${filasHtml || '<tr><td class="vacio" colspan="8">No hay capacitaciones para los filtros seleccionados.</td></tr>'}</tbody>
  </table>
  <footer>Apollo · Reporte generado desde la plataforma</footer>
</body>
</html>`;
}
