import { join } from 'node:path';
import sharp from 'sharp';
import type { UsuarioSesion } from '../auth/decoradores';
import { LOGOS_DIR } from '../empresas/empresas.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ConfiguracionCertificadoService, MSJ_FIRMA_NO_ENCONTRADA } from './configuracion.service';
import { origenVerificacionCertificados, urlVerificacion } from './url-verificacion';
import { MSJ_FIRMA_FORMATO, MSJ_FIRMA_MUY_GRANDE, normalizarFirma, rutaLogo } from './imagenes';

const admin: UsuarioSesion = {
  id: 'admin',
  usuario: 'admin',
  email: null,
  rol: 'ADMINISTRADOR_EMPRESA',
  empresaId: 'empresa',
};
const hash = (letra: string) => letra.repeat(64);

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

describe('HU-57 firmantes del certificado (APO-262)', () => {
  function preparar(imagenesExistentes = 0) {
    const tx = {
      imagenFirma: { count: jest.fn().mockResolvedValue(imagenesExistentes) },
      firmanteCertificado: { deleteMany: jest.fn(), createMany: jest.fn() },
    };
    const db = {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      firmanteCertificado: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    return { tx, servicio: new ConfiguracionCertificadoService(db) };
  }

  it('reemplaza la lista y numera el orden según la posición', async () => {
    const { tx, servicio } = preparar(1);
    await servicio.guardarFirmantes(admin, {
      firmantes: [
        { nombre: '  Carlos Rojas ', cargo: 'Gerente SSOMA', imagenSha256: hash('a') },
        { nombre: 'Lucía Fernández', cargo: '  ' },
      ],
    });
    expect(tx.imagenFirma.count).toHaveBeenCalledWith({
      where: { empresaId: 'empresa', sha256: { in: [hash('a')] } },
    });
    expect(tx.firmanteCertificado.deleteMany).toHaveBeenCalledWith({
      where: { empresaId: 'empresa' },
    });
    expect(tx.firmanteCertificado.createMany).toHaveBeenCalledWith({
      data: [
        {
          empresaId: 'empresa',
          orden: 1,
          nombre: 'Carlos Rojas',
          cargo: 'Gerente SSOMA',
          imagenSha256: hash('a'),
          actualizadoPorId: 'admin',
        },
        {
          empresaId: 'empresa',
          orden: 2,
          nombre: 'Lucía Fernández',
          cargo: null,
          imagenSha256: null,
          actualizadoPorId: 'admin',
        },
      ],
    });
  });

  it('permite dejar la lista vacía', async () => {
    const { tx, servicio } = preparar();
    await servicio.guardarFirmantes(admin, { firmantes: [] });
    expect(tx.firmanteCertificado.deleteMany).toHaveBeenCalled();
    expect(tx.firmanteCertificado.createMany).not.toHaveBeenCalled();
  });

  it('rechaza más de 3 firmantes, nombres vacíos, campos extra e imágenes de otra empresa', async () => {
    const { tx, servicio } = preparar(0);
    const uno = { nombre: 'Carlos Rojas' };
    await expect(
      servicio.guardarFirmantes(admin, { firmantes: [uno, uno, uno, uno] }),
    ).rejects.toThrow('hasta 3');
    await expect(
      servicio.guardarFirmantes(admin, { firmantes: [{ nombre: ' ' }] }),
    ).rejects.toThrow('nombre');
    await expect(
      servicio.guardarFirmantes(admin, { firmantes: [{ ...uno, empresaId: 'otra' }] }),
    ).rejects.toThrow();
    await expect(
      servicio.guardarFirmantes(admin, { firmantes: [{ ...uno, imagenSha256: hash('b') }] }),
    ).rejects.toThrow(MSJ_FIRMA_NO_ENCONTRADA);
    expect(tx.firmanteCertificado.deleteMany).not.toHaveBeenCalled();
  });
});
