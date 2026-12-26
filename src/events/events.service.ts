import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../db/database.service.js';
import { type CreateEventLogType } from './events.dto.js';
import { eventsTable, experimentsTable } from '../db/schema.js';
import { and, eq, isNull } from 'drizzle-orm';

@Injectable()
export class EventsService {
  constructor(private databaseService: DatabaseService) {}

  async track(key: string, dto: CreateEventLogType) {
    const experiment =
      await this.databaseService.db.query.experimentsTable.findFirst({
        where: and(
          eq(experimentsTable.key, key),
          eq(experimentsTable.status, 'running'),
          isNull(experimentsTable.deletedAt),
        ),
        with: {
          variants: true,
        },
      });

    if (!experiment) throw new NotFoundException('Experiment not found');

    if (!experiment.variants.some((variant) => variant.id === dto.variantId))
      throw new BadRequestException('Invalid variant id');

    const [result] = await this.databaseService.db
      .insert(eventsTable)
      .values({
        eventType: dto.eventType,
        experimentId: experiment.id,
        variantId: dto.variantId,
        userId: dto.userId,
        metadata: dto.metadata,
      })
      .returning();

    return result;
  }
}
