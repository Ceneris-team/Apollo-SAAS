/**
 * Convierte un error del procesamiento en un motivo apto para mostrar al usuario.
 * Nunca publica respuestas de AWS que podrían revelar bucket, claves o URLs.
 */
export function motivoSeguro(e: unknown, generico: string, excedido: string) {
  const nombre = (e as { name?: string }).name;
  if (
    nombre &&
    ['AccessDenied', 'CredentialsProviderError', 'NoSuchBucket'].includes(
      nombre,
    )
  )
    return 'No se pudo acceder al almacenamiento. Contacta al administrador y reintenta.';
  if (nombre === 'NoSuchUpload')
    return 'La subida caducó. Selecciona el archivo y crea una carga nueva.';
  if ((e as { killed?: boolean }).killed) return excedido;
  if (e instanceof Error && e.name === 'Error' && !('code' in e))
    return e.message.slice(0, 500);
  return generico;
}
