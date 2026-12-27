import { Module } from '@nestjs/common';
import { AssignmentController } from './assignment.controller.js';
import { AssignmentService } from './assignment.service.js';

@Module({
  controllers: [AssignmentController],
  providers: [AssignmentService],
})
export class AssignmentModule {}
