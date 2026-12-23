import { BadRequestException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { traducirErrorSubidaFirma } from '../certificados/firma-tamano.filter';
import { CertificadosConfiguracionController } from './certificados-configuracion.controller';
import {
  CertificadosConfiguracionService,
  FIRMA_CATALOGO_MAX_BYTES,
} from './certificados-configuracion.service';

const sesion: UsuarioSesion = {
  id: randomUUID(),
  empresaId: randomUUID(),
  usuario: 'admin.demo',
  email: null,
  rol: 'ADMINISTRADOR_EMPRESA',
};

test('rechaza la tercera firma por el endpoint y en el servicio', async () => {
  const transaccion = jest.fn();
  const servicio = new CertificadosConfiguracionService({
    $transaction: transaccion,
  } as unknown as PrismaService);
  const controller = new CertificadosConfiguracionController(servicio);
  const curso = randomUUID();
  const datos = { fechaLimite: null, firmaIds: [randomUUID(), randomUUID(), randomUUID()] };

  expect(() => controller.guardarConfiguracion(sesion, curso, undefined, datos)).toThrow(
    BadRequestException,
  );
  await expect(servicio.guardarConfiguracion(sesion, curso, undefined, datos)).rejects.toThrow(
    'hasta 2 firmas',
  );
  expect(transaccion).not.toHaveBeenCalled();
});

test('guarda dos firmas reutilizables de la empresa en el orden elegido', async () => {
  const imagen = await sharp(Buffer.from([255, 255, 255, 0, 0, 0]), {
    raw: { width: 2, height: 1, channels: 3 },
  })
    .png()
    .toBuffer();
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ fechaLimite: null }]),
    firmaCertificado: {
      findMany: jest.fn().mockResolvedValue([
        { nombre: 'Ana', cargo: 'Gerencia', imagen },
        { nombre: 'Carlos', cargo: 'Dirección', imagen },
      ]),
    },
    capacitacion: { update: jest.fn() },
    firmaCapacitacion: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  const servicio = new CertificadosConfiguracionService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const curso = randomUUID();
  const datos = { fechaLimite: null, firmaIds: [randomUUID(), randomUUID()] };

  await expect(servicio.guardarConfiguracion(sesion, curso, undefined, datos)).resolves.toEqual(
    datos,
  );
  expect(tx.firmaCertificado.findMany).toHaveBeenCalledWith({
    where: { empresaId: sesion.empresaId, id: { in: datos.firmaIds }, imagen: { not: null } },
    select: { nombre: true, cargo: true, imagen: true },
  });
  expect(tx.firmaCapacitacion.createMany).toHaveBeenCalledWith({
    data: datos.firmaIds.map((firmaId, i) => ({
      empresaId: sesion.empresaId,
      capacitacionId: curso,
      firmaId,
      orden: i + 1,
    })),
  });
});

describe('DEF-181: errores de subida multipart en español', () => {
  const guardarFirma = jest.fn();
  const editarFirma = jest.fn();
  const imagenMinima = Buffer.from('contenido-prueba');
  let app: INestApplication;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [CertificadosConfiguracionController],
      providers: [
        { provide: CertificadosConfiguracionService, useValue: { guardarFirma, editarFirma } },
      ],
    }).compile();
    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rechaza con 400 en español un campo adicional en POST /api/firmas y PATCH /api/firmas/:id', async () => {
    const post = await request(app.getHttpServer())
      .post('/api/firmas')
      .field('nombre', 'Ana Pérez')
      .field('cargo', 'Gerente SSOMA')
      .field('rol', 'extra')
      .attach('imagen', imagenMinima, 'firma.png')
      .expect(400);
    expect(post.body).toMatchObject({
      statusCode: 400,
      message: 'Se enviaron demasiados campos en la solicitud.',
    });
    expect(post.body.message).not.toMatch(/Too many fields/i);

    const patch = await request(app.getHttpServer())
      .patch(`/api/firmas/${randomUUID()}`)
      .field('nombre', 'Ana Pérez')
      .field('cargo', 'Gerente SSOMA')
      .field('rol', 'extra')
      .attach('imagen', imagenMinima, 'firma.png')
      .expect(400);
    expect(patch.body).toMatchObject({
      statusCode: 400,
      message: 'Se enviaron demasiados campos en la solicitud.',
    });
    expect(guardarFirma).not.toHaveBeenCalled();
    expect(editarFirma).not.toHaveBeenCalled();
  });

  it('rechaza con 400 en español demasiados archivos o un campo de archivo inesperado', async () => {
    const varios = await request(app.getHttpServer())
      .post('/api/firmas')
      .field('nombre', 'Ana Pérez')
      .field('cargo', 'Gerente SSOMA')
      .attach('imagen', imagenMinima, 'firma1.png')
      .attach('imagen', imagenMinima, 'firma2.png')
      .expect(400);
    expect(varios.body).toMatchObject({
      statusCode: 400,
      message: 'Solo puedes subir una imagen de firma.',
    });

    const inesperado = await request(app.getHttpServer())
      .post('/api/firmas')
      .field('nombre', 'Ana Pérez')
      .field('cargo', 'Gerente SSOMA')
      .attach('otra', imagenMinima, 'firma.png')
      .expect(400);
    expect(inesperado.body).toMatchObject({
      statusCode: 400,
      message: 'El archivo enviado no corresponde al campo esperado.',
    });
    expect(guardarFirma).not.toHaveBeenCalled();
  });

  it('conserva el 413 por tamaño y los 400 propios del controlador en español', async () => {
    const grande = await request(app.getHttpServer())
      .post('/api/firmas')
      .field('nombre', 'Ana Pérez')
      .field('cargo', 'Gerente SSOMA')
      .attach('imagen', Buffer.alloc(FIRMA_CATALOGO_MAX_BYTES + 1), 'firma.png')
      .expect(413);
    expect(grande.body).toMatchObject({
      statusCode: 413,
      message: 'La imagen de la firma no puede superar los 2 MB.',
    });

    const incompleto = await request(app.getHttpServer())
      .post('/api/firmas')
      .field('nombre', 'Ana Pérez')
      .field('cargo', '   ')
      .attach('imagen', imagenMinima, 'firma.png')
      .expect(400);
    expect(incompleto.body).toMatchObject({
      statusCode: 400,
      message: 'Revisa el nombre y el cargo de la firma.',
    });
  });

  it('traduce los demás mensajes estándar de Multer y Busboy', () => {
    for (const mensaje of [
      'Too many parts',
      'Field name too long',
      'Field value too long',
      'Field name missing',
      'Field name nesting too deep',
      'Field name array index too large',
      'Invalid field name',
      'Unexpected field - anexo',
      'Multipart: Boundary not found',
      'Multipart: Unexpected end of form',
    ]) {
      const traducido = traducirErrorSubidaFirma(mensaje);
      expect(traducido).toBeTruthy();
      expect(traducido).not.toBe(mensaje);
      expect(traducirErrorSubidaFirma(`${mensaje} - nombre`)).toBe(traducido);
    }
    expect(traducirErrorSubidaFirma('Revisa el nombre y el cargo de la firma.')).toBeNull();
    expect(traducirErrorSubidaFirma('Revisa el campo - nombre.')).toBeNull();
  });
});
