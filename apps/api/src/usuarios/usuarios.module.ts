import { Module } from '@nestjs/common';
import { OrganizacionModule } from '../organizacion/organizacion.module';
import { CatalogosController, CatalogosService } from './catalogos';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';

@Module({
  imports: [OrganizacionModule],
  controllers: [UsuariosController, CatalogosController],
  providers: [UsuariosService, CatalogosService],
})
export class UsuariosModule {}
