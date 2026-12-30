import { Module } from '@nestjs/common';
import { BitacoraModule } from '../bitacora/bitacora.module';
import { LimitesModule } from '../limites/limites.module';
import { OrganizacionModule } from '../organizacion/organizacion.module';
import { CargaUsuariosController } from './carga/carga-usuarios.controller';
import { CargaUsuariosService } from './carga/carga-usuarios.service';
import { CatalogosController, CatalogosService } from './catalogos';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';
import { CambioPuestoService } from './cambio-puesto/cambio-puesto.service';
import { PanelEmpresaController } from './panel-empresa.controller';

@Module({
  imports: [OrganizacionModule, LimitesModule, BitacoraModule],
  controllers: [
    CargaUsuariosController,
    UsuariosController,
    CatalogosController,
    PanelEmpresaController,
  ],
  providers: [UsuariosService, CatalogosService, CargaUsuariosService, CambioPuestoService],
})
export class UsuariosModule {}
