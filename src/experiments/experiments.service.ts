import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseError } from 'pg';
import { DatabaseService } from '../db/database.service.js';
import { experimentsTable, variantsTable } from '../db/schema.js';
import {
  CreateExperimentDTOType,
  ExperimentStatusChangeDTOType,
  UpdateExperimentDTOType,
} from './experiments.dto.js';
import { EXPERIMENT_STATUS_STATE_MACHINE_MASTER } from '../lib/helpers.js';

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

  async update(key: string, dto: UpdateExperimentDTOType) {
    if (!dto.name && dto.description === undefined && !dto.trafficPercentage) {
      throw new BadRequestException('No fields provided to update');
    }
    const [result] = await this.databaseService.db
      .update(experimentsTable)
      .set({
        ...(dto.name && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.trafficPercentage && {
          trafficPercentage: dto.trafficPercentage,
        }),
      })
      .where(
        and(isNull(experimentsTable.deletedAt), eq(experimentsTable.key, key)),
      )
      .returning();

    if (!result) throw new NotFoundException('Experiment not found');

    return result;
  }

  async statusChange(key: string, dto: ExperimentStatusChangeDTOType) {
    const experiment =
      await this.databaseService.db.query.experimentsTable.findFirst({
        where: and(
          eq(experimentsTable.key, key),
          isNull(experimentsTable.deletedAt),
        ),
      });

    if (!experiment) throw new NotFoundException('Experiment not found');

    if (
      EXPERIMENT_STATUS_STATE_MACHINE_MASTER[experiment.status].includes(
        dto.status,
      )
    ) {
      const [result] = await this.databaseService.db
        .update(experimentsTable)
        .set({
          status: dto.status,
        })
        .where(eq(experimentsTable.key, key))
        .returning();

      return result;
    } else {
      throw new BadRequestException(
        `Updating status from ${experiment.status} to ${dto.status} is not valid.`,
      );
    }
  }

  async delete(key: string) {
    const [result] = await this.databaseService.db
      .update(experimentsTable)
      .set({
        deletedAt: new Date(),
      })
      .where(
        and(eq(experimentsTable.key, key), isNull(experimentsTable.deletedAt)),
      )
      .returning();

    if (!result) throw new NotFoundException('No active experiment found');

    return result;
  }
}
