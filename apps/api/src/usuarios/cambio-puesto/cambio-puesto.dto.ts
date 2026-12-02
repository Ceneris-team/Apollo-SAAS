import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

/** HU-16: máximo de usuarios por cambio masivo. */
export const MAX_USUARIOS_CAMBIO = 200;
const MSJ_SIN_USUARIOS = 'Selecciona al menos un usuario';
const MSJ_DEMASIADOS = `Puedes cambiar hasta ${MAX_USUARIOS_CAMBIO} usuarios a la vez`;

/** HU-16: nueva ubicación del usuario (las mismas reglas que al crearlo). */
export class CambiarPuestoDto {
  @IsUUID('4', { message: 'Selecciona una sede' })
  sedeId!: string;

  @IsUUID('4', { message: 'Selecciona un área' })
  areaId!: string;

  @IsUUID('4', { message: 'Selecciona un puesto' })
  puestoId!: string;
}

/** HU-16: cambio masivo de puesto. */
export class CambiarPuestoMasivoDto extends CambiarPuestoDto {
  @IsArray({ message: MSJ_SIN_USUARIOS })
  @ArrayMinSize(1, { message: MSJ_SIN_USUARIOS })
  @ArrayMaxSize(MAX_USUARIOS_CAMBIO, { message: MSJ_DEMASIADOS })
  @ArrayUnique()
  @IsUUID('4', { each: true })
  usuarioIds!: string[];
}

/** HU-16: vista previa del impacto de mover a estos usuarios a un puesto. */
export class ImpactoPuestoDto {
  @IsArray({ message: MSJ_SIN_USUARIOS })
  @ArrayMinSize(1, { message: MSJ_SIN_USUARIOS })
  @ArrayMaxSize(MAX_USUARIOS_CAMBIO, { message: MSJ_DEMASIADOS })
  @ArrayUnique()
  @IsUUID('4', { each: true })
  usuarioIds!: string[];

  @IsUUID('4', { message: 'Selecciona un puesto' })
  puestoId!: string;
}
