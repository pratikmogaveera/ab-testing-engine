import { createHash } from 'node:crypto';

export function generateHash(...values: string[]) {
  return createHash('sha256').update(values.join('')).digest('hex');
}
