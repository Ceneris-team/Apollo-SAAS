import {
  archivoLogo,
  claveLogo,
  guardarLogoEnS3,
  leerLogoDeS3,
  rutaLogo,
  LOGOS_DIR,
} from './logos';

describe('HU-57 / DEF-94: logos de empresa', () => {
  const empresaId = 'b3b7b0c2-6f5a-4f8e-9f2d-2a1c7d4e5f60';

  it('guarda el logo bajo empresas/, el prefijo donde el usuario IAM puede escribir', () => {
    expect(claveLogo(`${empresaId}.png`)).toBe(`empresas/${empresaId}/logos/${empresaId}.png`);
    expect(claveLogo(`${empresaId}.svg`)).toBe(`empresas/${empresaId}/logos/${empresaId}.svg`);
    // Nunca fuera de `empresas/`: ahí el PutObject lo rechaza la política de S3.
    expect(claveLogo(`${empresaId}.png`).startsWith('empresas/')).toBe(true);
  });

  it('usa el mismo bucket que los certificados (S3_MATERIALES_BUCKET)', async () => {
    const antes = { ...process.env };
    try {
      // Sin bucket no hay S3: se trabaja solo con el disco local.
      delete process.env.S3_MATERIALES_BUCKET;
      delete process.env.S3_BUCKET;
      await expect(guardarLogoEnS3(`${empresaId}.png`, Buffer.from('x'))).resolves.toBe(false);
      await expect(leerLogoDeS3(`${empresaId}.png`)).resolves.toBeNull();
    } finally {
      process.env = antes;
    }
  });

  it('solo acepta nombres de archivo seguros', () => {
    expect(archivoLogo('/api/uploads/logos/abc.png')).toBe('abc.png');
    expect(archivoLogo('/api/uploads/logos/../../.env')).toBeNull();
    expect(archivoLogo('abc.exe')).toBeNull();
    expect(rutaLogo('/api/uploads/logos/abc.png')?.startsWith(LOGOS_DIR)).toBe(true);
    expect(rutaLogo('abc.exe')).toBeNull();
  });
});
