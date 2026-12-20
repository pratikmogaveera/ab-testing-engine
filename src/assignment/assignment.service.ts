import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../db/database.service.js';
import { experimentsTable, variantsTable } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { generateHash } from '../lib/helpers.js';

@Injectable()
export class AssignmentService {
  constructor(private databaseService: DatabaseService) {}

  async experimentAssignment(key: string, userId: string) {
    if (!userId)
      throw new BadRequestException('userId query param is required');

    const experimentResult = await this.databaseService.db
      .select()
      .from(experimentsTable)
      .where(eq(experimentsTable.key, key))
      .then((res) => res[0]);

    if (!experimentResult) throw new NotFoundException('Experiment not found');
    if (experimentResult.status !== 'running')
      throw new NotFoundException('No running experiment found');

    const variantsResult = await this.databaseService.db
      .select()
      .from(variantsTable)
      .where(eq(variantsTable.experimentId, experimentResult.id));

    const enrollmentHash = generateHash(userId, key, 'enrollment');
    const enrollmentChance = parseInt(enrollmentHash.slice(0, 8), 16) % 100;

    if (enrollmentChance >= experimentResult.trafficPercentage)
      return { enrolled: false, variant: null };

    const variantBucketHash = generateHash(userId, key, 'variant');
    const variantBucket = parseInt(variantBucketHash.slice(0, 8), 16) % 100;

    let cumulativeBucketWeightSum = 0;
    let variant = null;
    for (const variantItem of variantsResult) {
      cumulativeBucketWeightSum += variantItem.weight;

      if (variantBucket < cumulativeBucketWeightSum) {
        variant = { id: variantItem.id, name: variantItem.name };
        break;
      }
    }

    if (!variant)
      throw new InternalServerErrorException(
        'Experiment misconfigured: no variant resolved',
      );

    return { enrolled: true, variant };
  }
}
