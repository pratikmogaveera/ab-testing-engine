import { z } from 'zod';

const CreateExperimentVariantDTO = z.object({
  name: z.string(),
  description: z.string().optional(),
  weight: z.int().min(1).max(99),
});

export const CreateExperimentDTO = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string().optional(),
  trafficPercentage: z.int().min(1).max(100),
  variants: z
    .array(CreateExperimentVariantDTO)
    .min(2)
    .refine(
      (data) => data.reduce((prev, curr) => prev + curr.weight, 0) === 100,
      { error: 'Variant weights must sum to 100' },
    ),
});

export const UpdateExperimentDTO = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  trafficPercentage: z.int().min(1).max(100).optional(),
});

export const ExperimentStatusChangeDTO = z.object({
  status: z.enum(['running', 'paused', 'concluded']),
});

export type CreateExperimentDTOType = z.infer<typeof CreateExperimentDTO>;
export type ExperimentStatusChangeDTOType = z.infer<
  typeof ExperimentStatusChangeDTO
>;
export type UpdateExperimentDTOType = z.infer<typeof UpdateExperimentDTO>;
