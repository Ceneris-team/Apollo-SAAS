import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { EmpresasController } from './../src/empresas/empresas.controller';
import { EmpresasService } from './../src/empresas/empresas.service';
import {
  LOGO_MAX_BYTES,
  MSJ_LOGO_MUY_GRANDE,
} from './../src/empresas/logo.validator';

// OBS-04 (HU-01): un logo por encima del corte de multer responde en español.
describe('POST /empresas con un logo demasiado grande (e2e)', () => {
  let app: INestApplication<App>;
  const crear = jest.fn();

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [EmpresasController],
      providers: [{ provide: EmpresasService, useValue: { crear } }],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 413 con el mensaje en español y no crea la empresa', async () => {
    const res = await request(app.getHttpServer())
      .post('/empresas')
      .field('razonSocial', 'Minera')
      .field('ruc', '20123456789')
      .field('subdominio', 'minera')
      .attach('logo', Buffer.alloc(LOGO_MAX_BYTES * 2 + 1), 'logo.png');

    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({ message: MSJ_LOGO_MUY_GRANDE });
    expect(crear).not.toHaveBeenCalled();
  });
});
