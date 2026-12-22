import { createHash } from 'node:crypto';

export function generateHash(...values: string[]) {
  return createHash('sha256').update(values.join('')).digest('hex');
}

export const EXPERIMENT_STATUS_STATE_MACHINE_MASTER = {
  draft: ['running', 'concluded'],
  running: ['paused', 'concluded'],
  paused: ['running', 'concluded'],
  concluded: ['no-next-state-available'],
};
