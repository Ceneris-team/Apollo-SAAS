import { Module } from '@nestjs/common';
import { OrganizacionModule } from '../organizacion/organizacion.module';
import { CargaUsuariosController } from './carga/carga-usuarios.controller';
import { CargaUsuariosService } from './carga/carga-usuarios.service';
import { CatalogosController, CatalogosService } from './catalogos';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';

@Module({
  imports: [OrganizacionModule],
  controllers: [CargaUsuariosController, UsuariosController, CatalogosController],
  providers: [UsuariosService, CatalogosService, CargaUsuariosService],
})
export class UsuariosModule {}
