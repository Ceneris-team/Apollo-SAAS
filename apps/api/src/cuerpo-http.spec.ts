import type { NextFunction, Request, Response } from 'express';
import { manejarErrorCuerpo } from './cuerpo-http';

function respuesta() {
  const res = {
    headersSent: false,
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return res as unknown as Response & { status: jest.Mock; json: jest.Mock };
}

describe('DEF-87: errores del cuerpo de la solicitud en español', () => {
  it('responde 400 en español si el JSON está mal formado, sin el mensaje técnico', () => {
    const res = respuesta();
    const next = jest.fn() as NextFunction;
    const error = Object.assign(new SyntaxError('Unexpected end of JSON input'), {
      type: 'entity.parse.failed',
      status: 400,
    });
    manejarErrorCuerpo(error, {} as Request, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      statusCode: 400,
      error: 'Bad Request',
      message: 'El cuerpo de la solicitud no es un JSON válido.',
    });
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('Unexpected');
    expect(next).not.toHaveBeenCalled();
  });

  it('responde 413 en español si el cuerpo supera el límite', () => {
    const res = respuesta();
    manejarErrorCuerpo({ type: 'entity.too.large' }, {} as Request, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json.mock.calls[0][0].message).toContain('2 MB');
  });

  it('deja pasar los errores que no son del cuerpo', () => {
    const res = respuesta();
    const next = jest.fn();
    const error = new Error('otra cosa');
    manejarErrorCuerpo(error, {} as Request, res, next);
    expect(next).toHaveBeenCalledWith(error);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('no responde dos veces si la respuesta ya se envió', () => {
    const res = respuesta();
    (res as unknown as { headersSent: boolean }).headersSent = true;
    const next = jest.fn();
    const error = { type: 'entity.parse.failed' };
    manejarErrorCuerpo(error, {} as Request, res, next);
    expect(next).toHaveBeenCalledWith(error);
    expect(res.status).not.toHaveBeenCalled();
  });
});
