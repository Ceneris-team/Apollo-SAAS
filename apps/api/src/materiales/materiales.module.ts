import { Module } from '@nestjs/common';
import { LimitesModule } from '../limites/limites.module';
import { AlmacenMaterial } from './almacen';
import { S3Almacen } from './s3.almacen';
import { MaterialesService } from './materiales.service';
import { MaterialesWorker } from './materiales.worker';
import { RenderWorker } from './render.worker';
import { VideoHlsWorker } from './video-hls.worker';
import { TranscripcionWorker } from './transcripcion.worker';
import { MaterialesController, LimiteMaterialController } from './materiales.controller';
@Module({
  imports: [LimitesModule],
  controllers: [MaterialesController, LimiteMaterialController],
  providers: [
    MaterialesService,
    MaterialesWorker,
    RenderWorker,
    VideoHlsWorker,
    TranscripcionWorker,
    { provide: AlmacenMaterial, useClass: S3Almacen },
  ],
  exports: [AlmacenMaterial],
})
export class MaterialesModule {}
