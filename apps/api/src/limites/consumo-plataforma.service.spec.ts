import * as ExcelJS from 'exceljs';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import {
  ConsumoPlataformaService,
  horaConsultaPeru,
  MSJ_MES_CONSUMO_INVALIDO,
} from './consumo-plataforma.service';

describe('HU-04: consumo mensual de IA y almacenamiento', () => {
  const prisma = {
    empresa: { findMany: jest.fn() },
    usoIaModelo: { groupBy: jest.fn() },
    $queryRaw: jest.fn(),
  };
  let servicio: ConsumoPlataformaService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.empresa.findMany.mockResolvedValue([
      { id: 'e1', razonSocial: 'Alfa', ruc: '20123456789' },
      { id: 'e2', razonSocial: 'Beta', ruc: '20987654321' },
    ]);
    prisma.usoIaModelo.groupBy.mockResolvedValue([
      {
        empresaId: 'e1',
        _sum: {
          tokensEntrada: 1000,
          tokensSalida: 250,
          tokensCacheLectura: 40000,
          tokensCacheEscritura: 500,
          costoUsd: new Prisma.Decimal('0.001234'),
        },
      },
    ]);
    prisma.$queryRaw.mockResolvedValue([
      { empresa_id: 'e1', bytes: 2_000_000_000n },
      { empresa_id: 'e2', bytes: 500_000_000n },
    ]);
    servicio = new ConsumoPlataformaService(prisma as unknown as PrismaService);
  });

  it('agrega IA por mes, muestra todas las empresas y suma almacenamiento actual', async () => {
    const resultado = await servicio.consultar('2026-12');

    expect(prisma.usoIaModelo.groupBy).toHaveBeenCalledWith({
      by: ['empresaId'],
      where: {
        creadoEn: {
          gte: new Date('2026-12-01T05:00:00.000Z'),
          lt: new Date('2027-01-01T05:00:00.000Z'),
        },
      },
      _sum: {
        tokensEntrada: true,
        tokensSalida: true,
        tokensCacheLectura: true,
        tokensCacheEscritura: true,
        costoUsd: true,
      },
    });
    expect(resultado.empresas).toEqual([
      expect.objectContaining({
        empresaId: 'e1',
        tokensEntrada: 1000,
        tokensSalida: 250,
        tokensCacheLectura: 40000,
        tokensCacheEscritura: 500,
        tokensTotales: 41750,
        costoEstimadoUsd: 0.001234,
        almacenamientoGb: 2,
      }),
      expect.objectContaining({
        empresaId: 'e2',
        tokensTotales: 0,
        costoEstimadoUsd: 0,
        almacenamientoGb: 0.5,
      }),
    ]);
    expect(resultado.totales).toMatchObject({
      tokensEntrada: 1000,
      tokensSalida: 250,
      tokensTotales: 41750,
      costoEstimadoUsd: 0.001234,
      almacenamientoGb: 2.5,
    });
  });

  it.each(['2026-13', '2026-00', '26-01', 'diciembre'])(
    'rechaza el mes inválido %s',
    async (mes) => {
      await expect(servicio.consultar(mes)).rejects.toThrow(MSJ_MES_CONSUMO_INVALIDO);
      expect(prisma.empresa.findMany).not.toHaveBeenCalled();
    },
  );

  it('exporta un Excel con las mismas métricas por empresa y fila total', async () => {
    const archivo = await servicio.exportarExcel('2026-12');
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(archivo.contenido as unknown as ArrayBuffer);
    const hoja = libro.getWorksheet('Consumo por empresa');

    expect(archivo.nombre).toBe('consumo-ia-2026-12.xlsx');
    expect(hoja?.getRow(1).values).toEqual([
      undefined,
      'Empresa',
      'RUC',
      'Mes de IA',
      'Tokens de entrada',
      'Tokens de salida',
      'Tokens caché lectura',
      'Tokens caché escritura',
      'Tokens totales',
      'Costo estimado (USD)',
      'Almacenamiento del mes (GB)',
    ]);
    expect(hoja?.getRow(2).values).toEqual([
      undefined,
      'Alfa',
      '20123456789',
      '2026-12',
      1000,
      250,
      40000,
      500,
      41750,
      0.001234,
      2,
    ]);
    expect(hoja?.getRow(4).getCell(1).value).toBe('TOTAL');
    expect(hoja?.getRow(4).getCell(8).value).toBe(41750);
  });

  it.each([
    ['2026-11', '2026-11-01T05:00:00.000Z', '2026-12-01T05:00:00.000Z'],
    ['2026-12', '2026-12-01T05:00:00.000Z', '2027-01-01T05:00:00.000Z'],
  ])('DEF-246: corta el mes %s en medianoche de Perú', async (mes, desde, hasta) => {
    await servicio.consultar(mes);
    expect(prisma.usoIaModelo.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          creadoEn: {
            gte: new Date(desde),
            lt: new Date(hasta),
          },
        },
      }),
    );
  });

  it('DEF-248: muestra la hora de consulta en Lima aunque el servidor use UTC', async () => {
    expect(horaConsultaPeru('2026-12-29T20:00:00.000Z')).toContain('29/12/26');
    expect(horaConsultaPeru('2026-12-29T20:00:00.000Z')).toContain('3:00:00 p. m.');
    expect(horaConsultaPeru('2026-12-29T02:00:00.000Z')).toContain('28/12/26');
  });
});
