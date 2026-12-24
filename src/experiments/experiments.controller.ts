import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.js';
import {
  CreateExperimentDTO,
  ExperimentStatusChangeDTO,
  UpdateExperimentDTO,
  type CreateExperimentDTOType,
  type ExperimentStatusChangeDTOType,
  type UpdateExperimentDTOType,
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

  @Patch('/:key')
  async update(
    @Param('key') key: string,
    @Body(new ZodValidationPipe(UpdateExperimentDTO))
    dto: UpdateExperimentDTOType,
  ) {
    return await this.experimentsService.update(key, dto);
  }

  @Patch('/:key/status')
  async statusChange(
    @Param('key') key: string,
    @Body(new ZodValidationPipe(ExperimentStatusChangeDTO))
    dto: ExperimentStatusChangeDTOType,
  ) {
    return await this.experimentsService.statusChange(key, dto);
  }

  @Delete('/:key')
  async delete(@Param('key') key: string) {
    return await this.experimentsService.delete(key);
  }
}
