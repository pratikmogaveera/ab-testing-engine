import { Body, Controller, Post } from '@nestjs/common';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.js';
import {
  CreateExperimentDTO,
  type CreateExperimentDTOType,
} from './experiments.dto.js';
import { ExperimentsService } from './experiments.service.js';

@Controller('experiments')
export class ExperimentsController {
  constructor(private experimentsService: ExperimentsService) {}

  @Post()
  async create(
    @Body(new ZodValidationPipe(CreateExperimentDTO))
    dto: CreateExperimentDTOType,
  ) {
    return await this.experimentsService.create(dto);
  }
}
