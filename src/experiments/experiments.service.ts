import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseError } from 'pg';
import { DatabaseService } from '../db/database.service.js';
import { experimentsTable, variantsTable } from '../db/schema.js';
import { CreateExperimentDTOType } from './experiments.dto.js';

@Injectable()
export class ExperimentsService {
  private logger = new Logger('ExperimentsService');
  constructor(private databaseService: DatabaseService) {}

  async get() {
    return await this.databaseService.db.query.experimentsTable.findMany({
      with: { variants: true },
      where: isNull(experimentsTable.deletedAt),
    });
  }

  async getByKey(key: string) {
    const experiment =
      await this.databaseService.db.query.experimentsTable.findFirst({
        with: { variants: true },
        where: and(
          eq(experimentsTable.key, key),
          isNull(experimentsTable.deletedAt),
        ),
      });

    if (!experiment) throw new NotFoundException('Experiment not found');
    return experiment;
  }

  async create(dto: CreateExperimentDTOType) {
    try {
      return await this.databaseService.db.transaction(async (tx) => {
        const [experiment] = await tx
          .insert(experimentsTable)
          .values({
            key: dto.key,
            name: dto.name,
            description: dto.description,
            status: 'draft',
            trafficPercentage: dto.trafficPercentage,
          })
          .returning();

        await Promise.all(
          dto.variants.map((variant) =>
            tx.insert(variantsTable).values({
              name: variant.name,
              experimentId: experiment.id,
              description: variant.description,
              weight: variant.weight,
            }),
          ),
        );

        return experiment;
      });
    } catch (error) {
      const cause = (error as any)?.cause;
      if (cause instanceof DatabaseError && cause.code === '23505') {
        throw new ConflictException(
          `Experiment key '${dto.key}' already exists`,
        );
      }
      throw error;
    }
  }
}
