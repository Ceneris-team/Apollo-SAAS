import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import type {
  ConsumoEmpresaDto,
  ConsumoPlataformaDto,
} from '@apollo/shared/src/dtos/consumo-plataforma.dto';
import { PrismaService } from '../prisma/prisma.service';

export const MSJ_MES_CONSUMO_INVALIDO = 'Selecciona un mes válido en formato AAAA-MM.';
const BYTES_POR_GB = 1_000_000_000;

function rangoMes(mes: string) {
  const coincidencia = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mes);
  if (!coincidencia) throw new BadRequestException(MSJ_MES_CONSUMO_INVALIDO);
  const anio = Number(coincidencia[1]);
  const numeroMes = Number(coincidencia[2]);
  if (anio < 2000 || anio > 9998) throw new BadRequestException(MSJ_MES_CONSUMO_INVALIDO);
  // Perú es UTC-5 todo el año. El límite mensual debe empezar y terminar
  // a medianoche de Lima, no a medianoche UTC.
  return {
    desde: new Date(Date.UTC(anio, numeroMes - 1, 1, 5)),
    hasta: new Date(Date.UTC(anio, numeroMes, 1, 5)),
  };
}

const numero = (valor: number | null | undefined) => valor ?? 0;

export function horaConsultaPeru(fecha: Date | string) {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(fecha));
}

@Injectable()
export class ConsumoPlataformaService {
  constructor(private readonly prisma: PrismaService) {}

  async consultar(mes: string): Promise<ConsumoPlataformaDto> {
    const { desde, hasta } = rangoMes(mes);
    const [empresas, usoIa, almacenamiento] = await Promise.all([
      this.prisma.empresa.findMany({
        select: { id: true, razonSocial: true, ruc: true },
        orderBy: [{ razonSocial: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.usoIaModelo.groupBy({
        by: ['empresaId'],
        where: { creadoEn: { gte: desde, lt: hasta } },
        _sum: {
          tokensEntrada: true,
          tokensSalida: true,
          tokensCacheLectura: true,
          tokensCacheEscritura: true,
          costoUsd: true,
        },
      }),
      this.prisma.$queryRaw<{ empresa_id: string; bytes: bigint }[]>`
        SELECT c.empresa_id, COALESCE(SUM(m.bytes), 0)::bigint AS bytes
        FROM materiales_capacitacion m
        JOIN capacitaciones c ON c.id = m.capacitacion_id
        WHERE (m.creado_en AT TIME ZONE 'UTC') < ${hasta}
          AND (
            m.estado <> 'CANCELADO'
            OR (m.actualizado_en AT TIME ZONE 'UTC') >= ${hasta}
          )
        GROUP BY c.empresa_id
      `,
    ]);

    const usoPorEmpresa = new Map(usoIa.map((uso) => [uso.empresaId, uso._sum]));
    const bytesPorEmpresa = new Map(
      almacenamiento.map((uso) => [uso.empresa_id, Number(uso.bytes)]),
    );
    const filas: ConsumoEmpresaDto[] = empresas.map((empresa) => {
      const uso = usoPorEmpresa.get(empresa.id);
      const tokensEntrada = numero(uso?.tokensEntrada);
      const tokensSalida = numero(uso?.tokensSalida);
      const tokensCacheLectura = numero(uso?.tokensCacheLectura);
      const tokensCacheEscritura = numero(uso?.tokensCacheEscritura);
      const almacenamientoBytes = bytesPorEmpresa.get(empresa.id) ?? 0;
      return {
        empresaId: empresa.id,
        empresa: empresa.razonSocial,
        ruc: empresa.ruc,
        tokensEntrada,
        tokensSalida,
        tokensCacheLectura,
        tokensCacheEscritura,
        tokensTotales: tokensEntrada + tokensSalida + tokensCacheLectura + tokensCacheEscritura,
        costoEstimadoUsd: Number(uso?.costoUsd ?? 0),
        almacenamientoBytes,
        almacenamientoGb: almacenamientoBytes / BYTES_POR_GB,
      };
    });
    const totales = filas.reduce(
      (suma, fila) => ({
        tokensEntrada: suma.tokensEntrada + fila.tokensEntrada,
        tokensSalida: suma.tokensSalida + fila.tokensSalida,
        tokensCacheLectura: suma.tokensCacheLectura + fila.tokensCacheLectura,
        tokensCacheEscritura: suma.tokensCacheEscritura + fila.tokensCacheEscritura,
        tokensTotales: suma.tokensTotales + fila.tokensTotales,
        costoEstimadoUsd: suma.costoEstimadoUsd + fila.costoEstimadoUsd,
        almacenamientoBytes: suma.almacenamientoBytes + fila.almacenamientoBytes,
        almacenamientoGb: suma.almacenamientoGb + fila.almacenamientoGb,
      }),
      {
        tokensEntrada: 0,
        tokensSalida: 0,
        tokensCacheLectura: 0,
        tokensCacheEscritura: 0,
        tokensTotales: 0,
        costoEstimadoUsd: 0,
        almacenamientoBytes: 0,
        almacenamientoGb: 0,
      },
    );

    return {
      mes,
      almacenamientoConsultadoEn: new Date().toISOString(),
      empresas: filas,
      totales,
    };
  }

  async exportarExcel(mes: string) {
    const datos = await this.consultar(mes);
    const libro = new ExcelJS.Workbook();
    libro.creator = 'Apollo';
    libro.subject = `Consumo de IA y almacenamiento · ${mes}`;
    libro.created = new Date();
    const hoja = libro.addWorksheet('Consumo por empresa');
    hoja.columns = [
      { header: 'Empresa', key: 'empresa', width: 34 },
      { header: 'RUC', key: 'ruc', width: 16 },
      { header: 'Mes de IA', key: 'mes', width: 14 },
      { header: 'Tokens de entrada', key: 'tokensEntrada', width: 20 },
      { header: 'Tokens de salida', key: 'tokensSalida', width: 20 },
      { header: 'Tokens caché lectura', key: 'tokensCacheLectura', width: 22 },
      { header: 'Tokens caché escritura', key: 'tokensCacheEscritura', width: 24 },
      { header: 'Tokens totales', key: 'tokensTotales', width: 18 },
      { header: 'Costo estimado (USD)', key: 'costoEstimadoUsd', width: 24 },
      { header: 'Almacenamiento del mes (GB)', key: 'almacenamientoGb', width: 30 },
    ];
    hoja.addRows(
      datos.empresas.map((empresa) => ({
        empresa: empresa.empresa,
        ruc: empresa.ruc,
        mes: datos.mes,
        tokensEntrada: empresa.tokensEntrada,
        tokensSalida: empresa.tokensSalida,
        tokensCacheLectura: empresa.tokensCacheLectura,
        tokensCacheEscritura: empresa.tokensCacheEscritura,
        tokensTotales: empresa.tokensTotales,
        costoEstimadoUsd: empresa.costoEstimadoUsd,
        almacenamientoGb: empresa.almacenamientoGb,
      })),
    );
    const encabezado = hoja.getRow(1);
    encabezado.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17325F' } };
    hoja.autoFilter = { from: 'A1', to: 'J1' };
    hoja.views = [{ state: 'frozen', ySplit: 1 }];
    hoja.getColumn('costoEstimadoUsd').numFmt = '$#,##0.000000';
    hoja.getColumn('almacenamientoGb').numFmt = '#,##0.000';
    hoja.addRow({
      empresa: 'TOTAL',
      mes: datos.mes,
      tokensEntrada: datos.totales.tokensEntrada,
      tokensSalida: datos.totales.tokensSalida,
      tokensCacheLectura: datos.totales.tokensCacheLectura,
      tokensCacheEscritura: datos.totales.tokensCacheEscritura,
      tokensTotales: datos.totales.tokensTotales,
      costoEstimadoUsd: datos.totales.costoEstimadoUsd,
      almacenamientoGb: datos.totales.almacenamientoGb,
    });
    const total = hoja.lastRow;
    if (total) total.font = { bold: true };
    const consultaPeru = horaConsultaPeru(datos.almacenamientoConsultadoEn);
    hoja.addRow({
      empresa: `Almacenamiento consultado el: ${consultaPeru}`,
    });
    return {
      contenido: Buffer.from(await libro.xlsx.writeBuffer()),
      nombre: `consumo-ia-${mes}.xlsx`,
    };
  }
}
