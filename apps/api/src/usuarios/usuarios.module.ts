import { Module } from '@nestjs/common';
import { CatalogosController, CatalogosService } from './catalogos';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';

@Module({
  controllers: [UsuariosController, CatalogosController],
  providers: [UsuariosService, CatalogosService],
})
export class UsuariosModule {}
