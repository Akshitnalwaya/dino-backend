import { Knex } from 'knex';
import { LedgerEntry } from '../types';

export class LedgerModel {
  static async createEntry(
    trx: Knex.Transaction,
    entry: Omit<LedgerEntry, 'id' | 'created_at'>,
  ): Promise<LedgerEntry> {
    const [created] = await trx('ledger_entries').insert(entry).returning('*');
    return created;
  }

  /**
   * Find ledger entry by transaction ID and wallet ID.
   * Used to retrieve the balance_after for idempotent responses.
   */
  static async findByTransactionAndWallet(
    db: Knex | Knex.Transaction,
    transactionId: string,
    walletId: string,
  ): Promise<LedgerEntry | undefined> {
    return db('ledger_entries')
      .where({ transaction_id: transactionId, wallet_id: walletId })
      .first();
  }

  static async findByWallet(
    db: Knex,
    walletId: string,
    limit = 50,
    offset = 0,
  ): Promise<(LedgerEntry & { transaction_type: string; description: string })[]> {
    return db('ledger_entries')
      .join('transactions', 'ledger_entries.transaction_id', 'transactions.id')
      .where({ wallet_id: walletId })
      .select(
        'ledger_entries.*',
        'transactions.type as transaction_type',
        'transactions.description',
      )
      .orderBy('ledger_entries.created_at', 'desc')
      .limit(limit)
      .offset(offset);
  }
}
