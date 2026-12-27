import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service.js';
import { eventsTable, experimentsTable, variantsTable } from '../db/schema.js';

@Injectable()
export class ResultsService {
  constructor(private databaseService: DatabaseService) {}

  async result(key: string) {
    const result = await this.databaseService.db
      .select({
        id: variantsTable.id,
        name: variantsTable.name,
        description: variantsTable.description,
        weight: variantsTable.weight,
        impression: sql<number>`COUNT(CASE WHEN ${eventsTable.eventType}='impression' THEN 1 END)::int`,
        conversion: sql<number>`COUNT(CASE WHEN ${eventsTable.eventType}='conversion' THEN 1 END)::int`,
        custom: sql<number>`COUNT(CASE WHEN ${eventsTable.eventType}='custom' THEN 1 END)::int`,
      })
      .from(experimentsTable)
      .leftJoin(
        variantsTable,
        eq(experimentsTable.id, variantsTable.experimentId),
      )
      .leftJoin(eventsTable, eq(variantsTable.id, eventsTable.variantId))
      .where(
        and(eq(experimentsTable.key, key), isNull(experimentsTable.deletedAt)),
      )
      .groupBy(variantsTable.id, experimentsTable.id);

    if (!result.length) throw new NotFoundException('Experiment not found');

    const response = result.map((variant) => {
      return {
        ...variant,
        conversionRate:
          variant.impression === 0
            ? 0
            : variant.conversion / variant.impression,
      };
    });
    return response;
  }
}
