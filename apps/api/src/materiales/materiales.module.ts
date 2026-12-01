import { Module } from '@nestjs/common';
import { AlmacenMaterial } from './almacen';
import { S3Almacen } from './s3.almacen';
import { MaterialesService } from './materiales.service';
import { MaterialesWorker } from './materiales.worker';
import { MaterialesController, LimiteMaterialController } from './materiales.controller';
@Module({ controllers: [MaterialesController, LimiteMaterialController], providers: [MaterialesService, MaterialesWorker, { provide: AlmacenMaterial, useClass: S3Almacen }] })
export class MaterialesModule {}
