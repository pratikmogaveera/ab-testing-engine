import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../db/database.service.js';
import { CreateExperimentDTOType } from './experiments.dto.js';
import { experimentsTable, variantsTable } from '../db/schema.js';
import { DatabaseError } from 'pg';

@Injectable()
export class ExperimentsService {
  private logger = new Logger('ExperimentsService');
  constructor(private databaseService: DatabaseService) {}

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
      if (error instanceof DatabaseError && error.code === '23505') {
        throw new ConflictException(
          `Experiment key '${dto.key}' already exists`,
        );
      }
      throw error;
    }
  }
}
