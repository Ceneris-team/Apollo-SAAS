import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';

/**
 * DEF-69 (APO-624): un ciclo de imports deja una dependencia en `undefined` y la
 * API no arranca, aunque cada servicio pase sus pruebas por separado. Esta prueba
 * arma el grafo completo de módulos de Nest (sin conectar a la base: no se llama
 * a init), así que cualquier dependencia sin resolver hace fallar `pnpm test`.
 */
describe('AppModule', () => {
  it('resuelve todas las dependencias de la API', async () => {
    // PrismaService solo exige la URL al construirse; no conecta hasta la primera consulta.
    const anterior = process.env.DATABASE_URL;
    process.env.DATABASE_URL ??= 'postgresql://prueba:prueba@localhost:1/prueba';
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    expect(modulo.get(AppModule)).toBeDefined();
    await modulo.close();
    if (anterior === undefined) delete process.env.DATABASE_URL;
  }, 60_000);
});
