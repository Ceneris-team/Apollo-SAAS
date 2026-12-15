import { ServiceUnavailableException } from '@nestjs/common';

export function origenVerificacionCertificados() {
  const cloudFront = process.env.CLOUDFRONT_DOMAIN?.trim();
  const candidatos = [
    process.env.CERTIFICADOS_URL_BASE,
    process.env.PUBLIC_APP_URL,
    cloudFront && `https://${cloudFront}`,
  ];
  for (const candidato of candidatos) {
    if (!candidato?.trim()) continue;
    const url = URL.parse(candidato.trim());
    if (!url || !['https:', 'http:'].includes(url.protocol)) continue;
    if (url.username || url.password || url.search || url.hash) continue;
    const host = url.hostname.replace(/\.$/, '');
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.startsWith('127.') ||
      ['0.0.0.0', '[::]', '[::1]'].includes(host)
    )
      continue;
    return url.toString().replace(/\/+$/, '');
  }
}

export function urlVerificacion(codigo: string, origen = origenVerificacionCertificados()) {
  if (!origen)
    throw new ServiceUnavailableException(
      'Configura una URL pública en CERTIFICADOS_URL_BASE o PUBLIC_APP_URL para generar el QR.',
    );
  return `${origen}/certificados/${encodeURIComponent(codigo)}`;
}
