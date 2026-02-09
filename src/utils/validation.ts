import { z } from 'zod';

export const transactionSchema = z.object({
  userId: z.string().uuid('userId must be a valid UUID'),
  assetType: z.string().min(1, 'assetType is required'),
  amount: z.number().positive('amount must be greater than 0'),
  idempotencyKey: z.string().min(1, 'idempotencyKey is required').max(255),
  description: z.string().optional(),
});
