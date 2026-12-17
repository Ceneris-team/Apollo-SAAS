import { claveImagen, densaEnHoja, prefijoRender, validarManifiesto, ventanaFirma } from './render';
import { enParalelo } from './render.worker';

const hoja = { ancho: 2560, alto: 1440, lqip: 'data:image/webp;base64,AAAA' };

describe('HU20: reglas del render', () => {
  it('guarda el render junto al material, en una carpeta por versión', () => {
    const prefijo = prefijoRender('empresas/e1/capacitaciones/c1/m1.pptx', 'm1', 'abcd1234');
    expect(prefijo).toBe('empresas/e1/capacitaciones/c1/render/m1/abcd1234/');
    expect(claveImagen(prefijo, 3, 1280)).toBe(
      'empresas/e1/capacitaciones/c1/render/m1/abcd1234/3-1280.webp',
    );
  });
  it('no escribe fuera del prefijo de empresas', () => {
    expect(() => prefijoRender('otro/m1.pdf', 'm1', 'x')).toThrow();
  });
  it('acepta un manifiesto bien formado', () => {
    expect(
      validarManifiesto({
        version: 1,
        paginas: 2,
        anchos: [480, 1280, 2560, 5120],
        hojas: [hoja, hoja],
      }).paginas,
    ).toBe(2);
  });
  it('DEF-42: acepta la marca por página de la versión de 5120 px', () => {
    const m = validarManifiesto({
      version: 1,
      paginas: 2,
      anchos: [480, 1280, 2560, 5120],
      hojas: [
        { ...hoja, densa: true },
        { ...hoja, densa: false },
      ],
    });
    expect(m.hojas.map((h) => h.densa)).toEqual([true, false]);
  });
  it('DEF-42: densaEnHoja distingue las páginas con y sin la versión de 5120 px', () => {
    const conDensa = { anchos: [480, 1280, 2560, 5120] };
    expect(densaEnHoja(conDensa, { ...hoja, densa: true })).toBe(true);
    expect(densaEnHoja(conDensa, { ...hoja, densa: false })).toBe(false);
    // Render que la generó para todas (sin la marca por hoja): la tienen todas.
    expect(densaEnHoja(conDensa, hoja)).toBe(true);
    // Render anterior a DEF-42: ninguna la tiene, diga lo que diga la hoja.
    expect(densaEnHoja({ anchos: [480, 1280, 2560] }, { ...hoja, densa: true })).toBe(false);
    expect(densaEnHoja(conDensa, undefined)).toBe(true);
  });
  it('DEF-42: acepta un documento largo sin la versión de 5120 px y conserva sus anchos', () => {
    const m = validarManifiesto({
      version: 1,
      paginas: 1,
      anchos: [480, 1280, 2560],
      hojas: [hoja],
    });
    expect(m.anchos).toEqual([480, 1280, 2560]);
  });
  it.each([
    { version: 1, paginas: 2, anchos: [480, 1280, 2560, 5120], hojas: [hoja] },
    { version: 1, paginas: 1, anchos: [480, 1280], hojas: [hoja] },
    {
      version: 1,
      paginas: 1,
      anchos: [480, 1280, 2560, 5120],
      hojas: [{ ...hoja, lqip: 'https://externo/x.png' }],
    },
    {
      version: 1,
      paginas: 1,
      anchos: [480, 1280, 2560, 5120],
      hojas: [{ ...hoja, ancho: 0 }],
    },
    null,
  ])('rechaza un manifiesto inválido %#', (m) => {
    expect(() => validarManifiesto(m)).toThrow();
  });
  it('mantiene la misma firma durante la hora y garantiza al menos una hora de validez', () => {
    const a = ventanaFirma(Date.UTC(2026, 11, 2, 10, 5));
    const b = ventanaFirma(Date.UTC(2026, 11, 2, 10, 55));
    expect(a.firmadoEn).toEqual(b.firmadoEn);
    expect(b.expiraEn.getTime() - Date.UTC(2026, 11, 2, 10, 55)).toBeGreaterThanOrEqual(3600_000);
  });
  it('limita las subidas simultáneas', async () => {
    let activas = 0,
      maximo = 0;
    const tareas = Array.from({ length: 20 }, () => async () => {
      activas++;
      maximo = Math.max(maximo, activas);
      await new Promise((r) => setTimeout(r, 2));
      activas--;
    });
    await enParalelo(tareas, 6);
    expect(maximo).toBe(6);
  });
});
