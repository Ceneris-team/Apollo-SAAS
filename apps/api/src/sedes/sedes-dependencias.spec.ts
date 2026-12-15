import 'reflect-metadata';
import { LimitesService } from '../limites/limites.service';
import { SedesService } from './sedes.service';

describe('SedesService: dependencias', () => {
  // Un ciclo de imports deja la dependencia en `undefined` y la API no arranca.
  it('resuelve LimitesService al cargarse primero el módulo de sedes', () => {
    const dependencias = Reflect.getMetadata('design:paramtypes', SedesService) as unknown[];
    expect(dependencias[1]).toBe(LimitesService);
  });
});
