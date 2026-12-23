import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { UsuarioSesion } from '../auth/decoradores';
import { LOGOS_DIR } from '../empresas/empresas.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ConfiguracionCertificadoService } from './configuracion.service';
import { origenVerificacionCertificados, urlVerificacion } from './url-verificacion';
import {
  cargarLogoPng,
  MSJ_FIRMA_FORMATO,
  MSJ_FIRMA_MUY_GRANDE,
  MSJ_LOGO_NO_DISPONIBLE,
  normalizarFirma,
  rutaLogo,
} from './imagenes';

const admin: UsuarioSesion = {
  id: 'admin',
  usuario: 'admin',
  email: null,
  rol: 'ADMINISTRADOR_EMPRESA',
  empresaId: 'empresa',
};

describe('HU-57 imágenes del certificado (APO-262)', () => {
  it('normaliza la firma: quita el margen vacío y da el mismo hash a la misma imagen', async () => {
    const firma = await sharp({
      create: { width: 600, height: 300, channels: 3, background: '#ffffff' },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 200, height: 60, channels: 3, background: '#111111' },
          })
            .png()
            .toBuffer(),
          left: 200,
          top: 120,
        },
      ])
      .jpeg()
      .toBuffer();
    const a = await normalizarFirma(firma);
    const b = await normalizarFirma(firma);
    expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(b.sha256).toBe(a.sha256);
    expect(a.ancho).toBeLessThan(260);
    expect(a.alto).toBeLessThan(100);
    expect((await sharp(a.png).metadata()).format).toBe('png');
  });

  it('limita la medida de una firma grande', async () => {
    const grande = await sharp({
      create: { width: 3000, height: 1000, channels: 4, background: '#222222' },
    })
      .png()
      .toBuffer();
    const { ancho, alto } = await normalizarFirma(grande);
    expect(ancho).toBeLessThanOrEqual(900);
    expect(alto).toBeLessThanOrEqual(300);
  });

  it('rechaza lo que no es PNG ni JPG, y archivos de más de 1 MB', async () => {
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } })
      .gif()
      .toBuffer();
    await expect(normalizarFirma(gif)).rejects.toThrow(MSJ_FIRMA_FORMATO);
    await expect(normalizarFirma(Buffer.from('<svg></svg>'))).rejects.toThrow(MSJ_FIRMA_FORMATO);
    await expect(normalizarFirma(Buffer.alloc(1024 * 1024 + 1))).rejects.toThrow(
      MSJ_FIRMA_MUY_GRANDE,
    );
  });

  it('solo lee logos dentro de la carpeta de logos', () => {
    expect(rutaLogo('/api/uploads/logos/abc-123.png')).toBe(join(LOGOS_DIR, 'abc-123.png'));
    expect(rutaLogo('/api/uploads/logos/abc.svg?v=2')).toBe(join(LOGOS_DIR, 'abc.svg'));
    expect(rutaLogo('/api/uploads/logos/../../.env')).toBeNull();
    expect(rutaLogo('/api/uploads/logos/archivo.exe')).toBeNull();
  });

  it('DEF-94: sin logo devuelve null, pero si la empresa tiene uno y no se puede cargar falla', async () => {
    const entorno = jest.replaceProperty(process, 'env', { ...process.env });
    delete process.env.S3_BUCKET;
    delete process.env.S3_MATERIALES_BUCKET;
    try {
      await expect(cargarLogoPng(null)).resolves.toBeNull();
      await expect(cargarLogoPng('/api/uploads/logos/no-existe-qa.png')).rejects.toThrow(
        MSJ_LOGO_NO_DISPONIBLE,
      );
    } finally {
      entorno.restore();
    }
  });

  it('arma la URL de verificación con la base configurada', () => {
    const entorno = jest.replaceProperty(process, 'env', {
      CERTIFICADOS_URL_BASE: 'https://certificados.apollo.test/',
      PUBLIC_APP_URL: 'https://app.apollo.test',
      CLOUDFRONT_DOMAIN: 'd123.cloudfront.net',
    });
    try {
      expect(urlVerificacion('abc')).toBe('https://certificados.apollo.test/certificados/abc');
      delete process.env.CERTIFICADOS_URL_BASE;
      expect(urlVerificacion('abc')).toBe('https://app.apollo.test/certificados/abc');
      process.env.PUBLIC_APP_URL = 'http://localhost:5173';
      expect(urlVerificacion('abc')).toBe('https://d123.cloudfront.net/certificados/abc');
      delete process.env.CLOUDFRONT_DOMAIN;
      expect(origenVerificacionCertificados()).toBeUndefined();
      expect(() => urlVerificacion('abc')).toThrow('Configura una URL pública');
    } finally {
      entorno.restore();
    }
  });
});

describe('HU-56 firmantes predeterminados del catálogo', () => {
  function preparar(firmas: { nombre: string; cargo: string; imagen: Uint8Array }[] = []) {
    const tx = {
      $executeRaw: jest.fn(),
      firmaCertificado: { findMany: jest.fn().mockResolvedValue(firmas) },
      firmanteCertificado: { deleteMany: jest.fn(), createMany: jest.fn() },
    };
    const db = {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      firmanteCertificado: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    return { tx, servicio: new ConfiguracionCertificadoService(db) };
  }

  it('reemplaza la lista y numera el orden según la posición', async () => {
    const firmaIds = [randomUUID(), randomUUID()];
    const imagen = await sharp(Buffer.from([255, 255, 255, 0, 0, 0]), {
      raw: { width: 2, height: 1, channels: 3 },
    })
      .png()
      .toBuffer();
    const { tx, servicio } = preparar([
      { nombre: 'Carlos', cargo: 'Gerente SSOMA', imagen },
      { nombre: 'Ana', cargo: 'Jefa de seguridad', imagen },
    ]);
    await expect(servicio.guardarFirmantes(admin, { firmaIds })).resolves.toEqual({
      firmaIds,
      maximo: 2,
    });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.firmaCertificado.findMany).toHaveBeenCalledWith({
      where: { empresaId: 'empresa', id: { in: firmaIds }, imagen: { not: null } },
      select: { nombre: true, cargo: true, imagen: true },
    });
    expect(tx.firmanteCertificado.deleteMany).toHaveBeenCalledWith({
      where: { empresaId: 'empresa' },
    });
    expect(tx.firmanteCertificado.createMany).toHaveBeenCalledWith({
      data: firmaIds.map((firmaId, indice) => ({
        empresaId: 'empresa',
        orden: indice + 1,
        firmaId,
        actualizadoPorId: 'admin',
      })),
    });
  });

  it('permite dejar la lista vacía', async () => {
    const { tx, servicio } = preparar();
    await servicio.guardarFirmantes(admin, { firmaIds: [] });
    expect(tx.firmanteCertificado.deleteMany).toHaveBeenCalled();
    expect(tx.firmanteCertificado.createMany).not.toHaveBeenCalled();
  });

  it('rechaza una tercera firma, duplicados, campos extra y firmantes incompletos o ajenos', async () => {
    const { tx, servicio } = preparar();
    const uno = randomUUID();
    await expect(
      servicio.guardarFirmantes(admin, { firmaIds: [uno, randomUUID(), randomUUID()] }),
    ).rejects.toThrow('hasta 2');
    await expect(servicio.guardarFirmantes(admin, { firmaIds: [uno, uno] })).rejects.toThrow(
      'distintos',
    );
    await expect(
      servicio.guardarFirmantes(admin, { firmaIds: [uno], empresaId: 'otra' }),
    ).rejects.toThrow('catálogo');
    await expect(servicio.guardarFirmantes(admin, { firmaIds: [uno] })).rejects.toThrow(
      'cargo e imagen',
    );
    tx.firmaCertificado.findMany.mockResolvedValue([{ nombre: 'Ana', cargo: '  ' }]);
    await expect(servicio.guardarFirmantes(admin, { firmaIds: [uno] })).rejects.toThrow(
      'cargo e imagen',
    );
    expect(tx.firmanteCertificado.deleteMany).not.toHaveBeenCalled();
  });

  it('DEF-96: todos los rechazos salen en español, sin textos de Zod', async () => {
    const { servicio } = preparar();
    const casos: unknown[] = [
      {},
      { firmaIds: 'no-es-lista' },
      { firmaIds: [123] },
      { firmaIds: ['no-es-uuid'] },
      { firmaIds: [randomUUID()], extra: true },
      { firmaIds: [randomUUID(), randomUUID(), randomUUID()] },
    ];
    for (const cuerpo of casos) {
      const error = await servicio.guardarFirmantes(admin, cuerpo).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      const texto = (error as Error).message;
      expect(texto).toMatch(/[áéíóúñ¿¡]|Selecciona|Puedes|Revisa/i);
      expect(texto).not.toMatch(
        /Required|Expected|Unrecognized|Invalid|Too big|Too small|String must|array/i,
      );
    }
  });
});
