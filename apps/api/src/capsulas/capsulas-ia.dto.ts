import { IsInt, IsUUID, Min } from 'class-validator';

export class GenerarCapsulasIaDto {
  @IsUUID()
  materialId!: string;

  @IsInt()
  @Min(0)
  version!: number;
}
