/** GET /api/consumo/empresas?mes=AAAA-MM: consumo de IA del mes y almacenamiento actual. */
export interface ConsumoEmpresaDto {
  empresaId: string
  empresa: string
  ruc: string
  tokensEntrada: number
  tokensSalida: number
  tokensCacheLectura: number
  tokensCacheEscritura: number
  tokensTotales: number
  costoEstimadoUsd: number
  almacenamientoBytes: number
  almacenamientoGb: number
}

export interface ConsumoPlataformaDto {
  mes: string
  almacenamientoConsultadoEn: string
  empresas: ConsumoEmpresaDto[]
  totales: {
    tokensEntrada: number
    tokensSalida: number
    tokensCacheLectura: number
    tokensCacheEscritura: number
    tokensTotales: number
    costoEstimadoUsd: number
    almacenamientoBytes: number
    almacenamientoGb: number
  }
}
