import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Validate,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { USUARIO_REGEX } from '../nombre-usuario';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Roles que un administrador de empresa puede asignar. */
export const ROLES_ASIGNABLES = ['SUPERVISOR', 'TRABAJADOR'] as const;
export type RolAsignable = (typeof ROLES_ASIGNABLES)[number];

export const DNI_REGEX = /^\d{8}$/;
/** Carné de extranjería: 9 a 12 caracteres alfanuméricos. */
export const CE_REGEX = /^[A-Z0-9]{9,12}$/;

export function errorDocumento(tipo: unknown, numero: unknown): string | undefined {
  if (tipo === 'DNI') {
    return typeof numero === 'string' && DNI_REGEX.test(numero)
      ? undefined
      : 'El DNI debe tener 8 dígitos numéricos';
  }
  if (tipo === 'CE') {
    return typeof numero === 'string' && CE_REGEX.test(numero)
      ? undefined
      : 'El carné de extranjería debe tener entre 9 y 12 caracteres alfanuméricos';
  }
  return 'Selecciona DNI o carné de extranjería';
}

@ValidatorConstraint({ name: 'documentoPorTipo' })
class DocumentoPorTipo implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments) {
    return !errorDocumento((args.object as CrearUsuarioDto).tipoDocumento, value);
  }
  defaultMessage(args: ValidationArguments) {
    return (
      errorDocumento((args.object as CrearUsuarioDto).tipoDocumento, args.value) ??
      'Documento inválido'
    );
  }
}

export class CrearUsuarioDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  @MaxLength(120)
  nombres!: string;

  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'Los apellidos son obligatorios' })
  @MaxLength(120)
  apellidos!: string;

  @IsIn(['DNI', 'CE'], { message: 'Selecciona DNI o carné de extranjería' })
  tipoDocumento!: 'DNI' | 'CE';

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Validate(DocumentoPorTipo)
  numeroDocumento!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @Matches(USUARIO_REGEX, {
    message:
      'El usuario debe tener de 3 a 50 caracteres: minúsculas, números, punto, guion o guion bajo',
  })
  usuario!: string;

  @IsIn(ROLES_ASIGNABLES, { message: 'El rol debe ser Supervisor o Trabajador' })
  rol!: RolAsignable;

  @IsUUID('4', { message: 'Selecciona una sede' })
  sedeId!: string;

  @IsUUID('4', { message: 'Selecciona un área' })
  areaId!: string;

  @IsUUID('4', { message: 'Selecciona un puesto' })
  puestoId!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || undefined : value,
  )
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(254)
  email?: string;
}
