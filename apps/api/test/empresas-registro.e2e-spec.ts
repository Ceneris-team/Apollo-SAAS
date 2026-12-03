import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { EmpresasController } from './../src/empresas/empresas.controller';
import { EmpresasService } from './../src/empresas/empresas.service';
import { MSJ_RUC_INVALIDO, MSJ_SUBDOMINIO_RESERVADO } from './../src/empresas/ruc';
import { crearValidationPipe } from './../src/validacion';

// APO-2 (CP del retest HU-01): RUC con dígito verificador alterado y subdominios
// reservados, por HTTP real con el mismo pipe de validación que la aplicación.
describe('POST /api/empresas: RUC y subdominio (e2e)', () => {
  let app: INestApplication<App>;
  const crear = jest.fn((dto: object) => Promise.resolve({ id: 'nueva', ...dto }));
  const LOGO = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [EmpresasController],
      providers: [{ provide: EmpresasService, useValue: { crear } }],
    }).compile();
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => crear.mockClear());

  const enviar = (ruc: string, subdominio: string) =>
    request(app.getHttpServer())
      .post('/api/empresas')
      .field('razonSocial', 'Minera QA')
      .field('ruc', ruc)
      .field('subdominio', subdominio)
      .attach('logo', LOGO, 'logo.png');

  it('RUC con el último dígito alterado: 400 con mensaje y ninguna alta', async () => {
    const res = await enviar('20131312954', 'minera-qa');
    expect(res.status).toBe(400);
    expect(res.body.message).toEqual([MSJ_RUC_INVALIDO]);
    expect(crear).not.toHaveBeenCalled();
  });

  it.each(['www', 'api', 'admin', 'superadmin'])(
    'subdominio reservado «%s»: 400 y ninguna alta',
    async (subdominio) => {
      const res = await enviar('20131312955', subdominio);
      expect(res.status).toBe(400);
      expect(res.body.message).toEqual([MSJ_SUBDOMINIO_RESERVADO]);
      expect(crear).not.toHaveBeenCalled();
    },
  );

  it('RUC válido y subdominio libre: 201 y una sola alta', async () => {
    const res = await enviar('20131312955', 'minera-qa');
    expect(res.status).toBe(201);
    expect(crear).toHaveBeenCalledTimes(1);
  });
});
