import { Module } from '@nestjs/common';
import { S3Client } from '@aws-sdk/client-s3';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';
import { S3_CLIENT } from './uploads.constants';

@Module({
  controllers: [UploadsController],
  providers: [
    UploadsService,
    {
      provide: S3_CLIENT,
      useFactory: () =>
        new S3Client({
          region: process.env.AWS_REGION || process.env.S3_REGION || 'us-east-1',
          endpoint: process.env.S3_ENDPOINT || undefined,
          forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
        }),
    },
  ],
})
export class UploadsModule {}
