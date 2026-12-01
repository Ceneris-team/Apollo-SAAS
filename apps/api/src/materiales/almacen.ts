export interface Parte {
  numero: number;
  bytes: number;
  etag: string;
  checksum?: string;
}
export abstract class AlmacenMaterial {
  abstract iniciar(key: string): Promise<string>;
  abstract firmar(
    key: string,
    uploadId: string,
    numero: number,
    checksum: string,
  ): Promise<string>;
  abstract partes(key: string, uploadId: string): Promise<Parte[]>;
  abstract completar(
    key: string,
    uploadId: string,
    partes: Parte[],
  ): Promise<void>;
  abstract existe(key: string): Promise<number | null>;
  abstract cancelar(key: string, uploadId: string): Promise<void>;
  abstract descargar(
    key: string,
    destino: string,
    limite: number,
  ): Promise<void>;
  /** HU-20: sube un archivo generado (imagen de diapositiva, texto) como objeto privado. */
  abstract subir(
    key: string,
    ruta: string,
    tipo: string,
    cache: string,
  ): Promise<void>;
  /**
   * HU-20: URL de lectura temporal. Con `firmadoEn` fijo, la URL es idéntica
   * durante toda la ventana y el navegador reutiliza su caché.
   */
  abstract firmarLectura(
    key: string,
    firmadoEn: Date,
    segundos: number,
  ): Promise<string>;
}
