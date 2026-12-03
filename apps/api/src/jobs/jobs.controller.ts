import {
  BadRequestException,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { Alcances, Roles } from '../auth/decoradores';
import { JobsService } from './jobs.service';

@Controller('trabajos')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get('errores')
  @Roles('SUPERADMIN')
  @Alcances({ SUPERADMIN: 'PLATAFORMA' })
  listarErrores(@Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number) {
    if (limit < 1 || limit > 100) {
      throw new BadRequestException('«limit» debe estar entre 1 y 100.');
    }
    return this.jobs.listarErrores(limit);
  }
}
