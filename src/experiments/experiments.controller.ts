import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.js';
import {
  CreateExperimentDTO,
  type CreateExperimentDTOType,
} from './experiments.dto.js';
import { ExperimentsService } from './experiments.service.js';

@Controller('experiments')
export class ExperimentsController {
  constructor(private experimentsService: ExperimentsService) {}

  @Get()
  async get() {
    return this.experimentsService.get();
  }

  @Get('/:key')
  async getByKey(@Param('key') key: string) {
    return this.experimentsService.getByKey(key);
  }

  @Post()
  async create(
    @Body(new ZodValidationPipe(CreateExperimentDTO))
    dto: CreateExperimentDTOType,
  ) {
    return await this.experimentsService.create(dto);
  }
}
