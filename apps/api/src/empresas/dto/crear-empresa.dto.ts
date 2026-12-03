import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength, ValidateBy } from 'class-validator';
import {
  MSJ_RUC_INVALIDO,
  MSJ_SUBDOMINIO_RESERVADO,
  rucValido,
  SUBDOMINIOS_RESERVADOS,
} from '../ruc';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Letras minúsculas, números y guiones; sin guion al inicio/fin (regla DNS). */
export const SUBDOMINIO_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export const RUC_REGEX = /^\d{11}$/;

export class CrearEmpresaDto {
  @Transform(recortar)
  @IsString()
  @IsNotEmpty({ message: 'La razón social es obligatoria' })
  @MaxLength(200, { message: 'La razón social admite hasta 200 caracteres' })
  razonSocial!: string;

  @Transform(recortar)
  @IsString()
  @Matches(RUC_REGEX, { message: 'El RUC debe tener 11 dígitos' })
  @ValidateBy(
    {
      name: 'rucValido',
      // Solo se informa si ya tiene 11 dígitos; si no, basta el mensaje de formato.
      validator: {
        validate: (v: unknown) => typeof v !== 'string' || !RUC_REGEX.test(v) || rucValido(v),
      },
    },
    { message: MSJ_RUC_INVALIDO },
  )
  ruc!: string;

  @Transform(recortar)
  @IsString()
  @Matches(SUBDOMINIO_REGEX, {
    message:
      'El subdominio solo admite letras minúsculas, números y guiones (sin guion al inicio ni al final, máx. 63)',
  })
  @ValidateBy(
    {
      name: 'subdominioNoReservado',
      validator: {
        validate: (v: unknown) => typeof v !== 'string' || !SUBDOMINIOS_RESERVADOS.has(v),
      },
    },
    { message: MSJ_SUBDOMINIO_RESERVADO },
  )
  subdominio!: string;
}
