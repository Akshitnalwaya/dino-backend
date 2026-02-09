import { Knex } from 'knex';
import { Transaction } from '../types';

/**
 * Check if a transaction with this idempotency key already exists.
 * Returns the existing transaction if found, null otherwise.
 */
export async function findByIdempotencyKey(
  trx: Knex | Knex.Transaction,
  idempotencyKey: string,
): Promise<Transaction | null> {
  const existing = await trx('transactions')
    .where({ idempotency_key: idempotencyKey })
    .first();

  return existing || null;
}
