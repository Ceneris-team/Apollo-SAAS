import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { crearCapacitacionSchema, type CrearCapacitacion } from '@apollo/schemas';

@Injectable()
export class CrearCapacitacionPipe implements PipeTransform<unknown, CrearCapacitacion> {
  transform(value: unknown): CrearCapacitacion {
    const resultado = crearCapacitacionSchema.safeParse(value);
    if (!resultado.success) {
      throw new BadRequestException(
        resultado.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
      );
    }
    return resultado.data;
  }
}
