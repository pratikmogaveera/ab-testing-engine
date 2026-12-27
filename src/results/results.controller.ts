import { Controller, Get, Param } from '@nestjs/common';
import { ResultsService } from './results.service.js';

@Controller('experiments')
export class ResultsController {
  constructor(private resultsService: ResultsService) {}

  @Get('/:key/results')
  async getResults(@Param('key') key: string) {
    return await this.resultsService.getResults(key);
  }
}
