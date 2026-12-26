import { z } from 'zod';

export const CreateEventLogDTO = z.object({
  userId: z.string().min(1),
  variantId: z.uuidv4(),
  eventType: z.enum(['impression', 'conversion', 'custom']),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type CreateEventLogType = z.infer<typeof CreateEventLogDTO>;
