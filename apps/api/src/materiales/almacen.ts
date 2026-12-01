export interface Parte { numero: number; bytes: number; etag: string; checksum?: string }
export abstract class AlmacenMaterial {
  abstract iniciar(key: string): Promise<string>;
  abstract firmar(key: string, uploadId: string, numero: number, checksum: string): Promise<string>;
  abstract partes(key: string, uploadId: string): Promise<Parte[]>;
  abstract completar(key: string, uploadId: string, partes: Parte[]): Promise<void>;
  abstract existe(key: string): Promise<number | null>;
  abstract cancelar(key: string, uploadId: string): Promise<void>;
  abstract descargar(key: string, destino: string, limite: number): Promise<void>;
}
