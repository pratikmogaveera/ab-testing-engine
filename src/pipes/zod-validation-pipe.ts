import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { z } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private schema: z.ZodType) {}

  transform(value: unknown) {
    const result = z.safeParse(this.schema, value);
    if (!result.success) throw new BadRequestException(result.error.issues);
    return result.data;
  }
}
