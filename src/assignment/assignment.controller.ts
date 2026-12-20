import { Controller, Get, Param, Query } from '@nestjs/common';
import { AssignmentService } from './assignment.service.js';

@Controller('experiments')
export class AssignmentController {
  constructor(private assignmentService: AssignmentService) {}
  @Get('/:key/assign')
  async assign(@Param('key') key: string, @Query('userId') userId: string) {
    return this.assignmentService.experimentAssignment(key, userId);
  }
}
