import type { Response } from 'express';
import { CapsulasController } from './capsulas.controller';
import { CapsulasService } from './capsulas.service';
import { DiapositivasService } from './diapositivas.service';
import { VideoCapsulaService } from './video.service';
import { CapsulasIaService } from './capsulas-ia.service';
import { EscenariosService } from './escenarios.service';
import type { UsuarioSesion } from '../auth/decoradores';

describe('CapsulasController', () => {
  it('envía cookies firmadas de CloudFront en headers y no en el JSON', async () => {
    const resultadoVideo = {
      estado: 'LISTO',
      url: 'https://d123.cloudfront.net/media/empresa/material/v1/index.m3u8',
      cookies: {
        'CloudFront-Policy': 'policy',
        'CloudFront-Signature': 'signature',
        'CloudFront-Key-Pair-Id': 'key-id',
      },
      cookiePath: '/media/empresa/material/v1/',
    };
    const videoServicio = { obtener: jest.fn().mockResolvedValue(resultadoVideo) };
    const response = { append: jest.fn() };
    const controller = new CapsulasController(
      {} as CapsulasService,
      {} as DiapositivasService,
      videoServicio as unknown as VideoCapsulaService,
      {} as CapsulasIaService,
      {} as EscenariosService,
    );

    const respuesta = await controller.video(
      {} as UsuarioSesion,
      'curso',
      'capsula',
      response as unknown as Response,
    );

    expect(response.append).toHaveBeenCalledTimes(3);
    expect(response.append).toHaveBeenCalledWith(
      'Set-Cookie',
      'CloudFront-Policy=policy; Path=/media/empresa/material/v1/; Max-Age=3600; Secure; HttpOnly; SameSite=Lax',
    );
    expect(respuesta).toEqual({
      estado: 'LISTO',
      url: 'https://d123.cloudfront.net/media/empresa/material/v1/index.m3u8',
    });
  });
});
