import { IsIn } from 'class-validator';

export class AmpliarPaqueteIaDto {
  @IsIn(['PREGUNTAS', 'CAPSULAS'], {
    message: 'Selecciona preguntas o cápsulas para ampliar el contenido.',
  })
  modo!: 'PREGUNTAS' | 'CAPSULAS';
}
