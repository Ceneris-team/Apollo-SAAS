import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthService } from '../src/auth/auth.service';
import { SesionGuard } from '../src/auth/sesion.guard';
import { crearValidationPipe } from '../src/validacion';
import { CapsulasController } from '../src/capsulas/capsulas.controller';
import { CapsulasService } from '../src/capsulas/capsulas.service';
import { DiapositivasService } from '../src/capsulas/diapositivas.service';
import { VideoCapsulaService } from '../src/capsulas/video.service';
import { CapsulasIaService } from '../src/capsulas/capsulas-ia.service';

// HU-19 · DEF-98 y DEF-99 por HTTP: ValidationPipe y guard reales, servicio simulado.
// Si un valor inválido pasara la validación, el servicio respondería 200/201 y la
// prueba fallaría, igual que la API real respondía 500 con `null`.
describe('HU-19 validación de cápsulas por HTTP (DEF-98, DEF-99)', () => {
  let app: INestApplication<App>;
  const curso = '19190000-0000-4000-8000-000000000208';
  const capsula = '19190000-0000-4000-8000-000000000301';
  const material = '19190000-0000-4000-8000-000000000401';
  const crear = jest.fn();
  const actualizar = jest.fn();
  const eliminar = jest.fn();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CapsulasController],
      providers: [
        { provide: CapsulasService, useValue: { crear, actualizar, eliminar } },
        { provide: DiapositivasService, useValue: {} },
        { provide: VideoCapsulaService, useValue: {} },
        { provide: CapsulasIaService, useValue: {} },
        {
          provide: AuthService,
          useValue: {
            resolverSesion: (token?: string) =>
              Promise.resolve(
                token === 'ADMINISTRADOR_EMPRESA'
                  ? {
                      usuario: {
                        id: 'creador',
                        username: 'qa',
                        email: null,
                        role: token,
                        tenantId: 'empresa-a',
                      },
                    }
                  : null,
              ),
          },
        },
        { provide: APP_GUARD, useClass: SesionGuard },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(crearValidationPipe());
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    crear.mockResolvedValue({ capsulas: [], version: 1 });
    actualizar.mockResolvedValue({ capsulas: [], version: 1 });
    eliminar.mockResolvedValue({ capsulas: [], version: 1 });
  });
  afterAll(async () => {
    await app.close();
  });

  const sesion = (r: request.Test) => r.set('Cookie', 'apollo_access=ADMINISTRADOR_EMPRESA');
  const api = () => request(app.getHttpServer());

  it('DEF-98: POST con «version» null → 400 y ninguna escritura', async () => {
    const r = await sesion(api().post(`/api/capacitaciones/${curso}/capsulas`))
      .send({ tipo: 'JUEGO', titulo: 'Juego', version: null })
      .expect(400);
    expect(r.body.message).toEqual(['«version» es obligatorio.']);
    expect(crear).not.toHaveBeenCalled();
  });

  it.each([
    ['version', { version: null }, '«version» es obligatorio.'],
    ['titulo', { titulo: null }, '«titulo» es obligatorio.'],
    ['materialId', { materialId: null }, '«materialId» es obligatorio.'],
  ])('DEF-98: PATCH con «%s» null → 400 y ninguna escritura', async (_campo, cuerpo, mensaje) => {
    const r = await sesion(api().patch(`/api/capacitaciones/${curso}/capsulas/${capsula}`))
      .send(cuerpo)
      .expect(400);
    expect(r.body.message).toEqual([mensaje]);
    expect(actualizar).not.toHaveBeenCalled();
  });

  it('DEF-99: un opcional vacío no dice «es obligatorio»', async () => {
    const juego = await sesion(api().post(`/api/capacitaciones/${curso}/capsulas`))
      .send({ tipo: 'JUEGO', titulo: 'Juego', materialId: '' })
      .expect(400);
    expect(juego.body.message).toEqual(['«materialId» no es un identificador válido.']);
    const video = await sesion(api().post(`/api/capacitaciones/${curso}/capsulas`))
      .send({ tipo: 'VIDEO', titulo: 'Video', materialId: material, inicioSeg: '' })
      .expect(400);
    expect(video.body.message).toEqual(['«inicioSeg» debe ser un número.']);
  });

  it('lo válido sigue pasando: cápsula de diapositivas «hasta el final»', async () => {
    await sesion(api().post(`/api/capacitaciones/${curso}/capsulas`))
      .send({ tipo: 'DIAPOSITIVAS', titulo: 'PPT', materialId: material, desde: 1, hasta: null })
      .expect(201);
    expect(crear).toHaveBeenCalledWith(
      expect.anything(),
      curso,
      expect.objectContaining({ desde: 1, hasta: null }),
    );
  });

  it('DELETE con «?version=» vacío → 400, no la versión 0', async () => {
    const r = await sesion(
      api().delete(`/api/capacitaciones/${curso}/capsulas/${capsula}?version=`),
    ).expect(400);
    expect(r.body.message).toEqual(['«version» debe ser un número entero.']);
    expect(eliminar).not.toHaveBeenCalled();
  });
});
