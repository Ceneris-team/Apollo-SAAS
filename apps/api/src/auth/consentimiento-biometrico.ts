import { createHash } from 'node:crypto';

export const textoConsentimiento =
  'Autorizo a Apollo a tratar las imágenes de ambas caras de mi documento de identidad, mi selfie y los datos biométricos de mi rostro únicamente para verificar mi identidad en la plataforma.';
export const versionConsentimiento = createHash('sha256').update(textoConsentimiento).digest('hex');
