import {
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  ValidateBy,
} from 'class-validator';
import politica from '@apollo/shared/src/dtos/politica-password.json';

const { minCaracteres, maxCaracteres, requisitos } = politica;
const patrones = Object.values(requisitos).map(({ patron, texto }) => ({
  expresion: new RegExp(patron, 'u'),
  texto,
}));

export class CambiarClaveDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa tu contraseña actual.' })
  @MaxLength(1024)
  passwordActual!: string;

  @IsString()
  @MinLength(minCaracteres, {
    message: `La nueva contraseña debe tener al menos ${minCaracteres} caracteres.`,
  })
  @MaxLength(maxCaracteres, {
    message: `La nueva contraseña no puede superar los ${maxCaracteres} caracteres.`,
  })
  @ValidateBy({
    name: 'complejidadPassword',
    validator: {
      validate: (valor: unknown) =>
        typeof valor === 'string' &&
        patrones.every(({ expresion }) => expresion.test(valor)),
      defaultMessage: (contexto) => {
        const valor: unknown = contexto?.value;
        if (typeof valor !== 'string') return 'Ingresa la nueva contraseña.';
        const pendientes = patrones.filter(
          ({ expresion }) => !expresion.test(valor),
        );
        return pendientes.map(({ texto }) => `${texto}.`).join(' ');
      },
    },
  })
  passwordNueva!: string;
}

export class CambiarClavePerfilDto extends CambiarClaveDto {
  @IsString()
  @IsNotEmpty({ message: 'Confirma la nueva contraseña.' })
  @MaxLength(maxCaracteres)
  @ValidateBy({
    name: 'confirmacionPassword',
    validator: {
      validate: (valor: unknown, contexto) =>
        valor ===
        (contexto?.object as CambiarClaveDto | undefined)?.passwordNueva,
      defaultMessage: () => 'Las contraseñas nuevas no coinciden.',
    },
  })
  passwordConfirmacion!: string;
}

export class CambiarPasswordDto extends CambiarClaveDto {
  @IsNotEmpty({ message: 'Ingresa tu contraseña temporal.' })
  declare passwordActual: string;
}
