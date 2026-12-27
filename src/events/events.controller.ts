import { Body, Controller, Param, Post } from '@nestjs/common';
import { ZodValidationPipe } from '../pipes/zod-validation-pipe.js';
import { CreateEventLogDTO, type CreateEventLogType } from './events.dto.js';
import { EventsService } from './events.service.js';

@Controller('experiments')
export class EventsController {
  constructor(private eventsService: EventsService) {}

  @Post('/:key/track')
  async track(
    @Param('key') key: string,
    @Body(new ZodValidationPipe(CreateEventLogDTO)) dto: CreateEventLogType,
  ) {
    return await this.eventsService.track(key, dto);
  }
}
