import { Knex } from 'knex';
import { Wallet } from '../types';

export class WalletModel {
  static async findByUserAndAsset(
    db: Knex | Knex.Transaction,
    userId: string,
    assetTypeId: string,
  ): Promise<Wallet | undefined> {
    return db('wallets').where({ user_id: userId, asset_type_id: assetTypeId }).first();
  }

  static async findByUserAndAssetForUpdate(
    trx: Knex.Transaction,
    userId: string,
    assetTypeId: string,
  ): Promise<Wallet | undefined> {
    return trx('wallets')
      .where({ user_id: userId, asset_type_id: assetTypeId })
      .forUpdate()
      .first();
  }

  static async findByIdForUpdate(
    trx: Knex.Transaction,
    walletId: string,
  ): Promise<Wallet | undefined> {
    return trx('wallets').where({ id: walletId }).forUpdate().first();
  }

  static async findAllByUser(db: Knex, userId: string): Promise<(Wallet & { asset_name: string; asset_symbol: string })[]> {
    return db('wallets')
      .join('asset_types', 'wallets.asset_type_id', 'asset_types.id')
      .where({ user_id: userId })
      .select('wallets.*', 'asset_types.name as asset_name', 'asset_types.symbol as asset_symbol');
  }

  static async updateBalance(
    trx: Knex.Transaction,
    walletId: string,
    newBalance: string | number,
  ): Promise<void> {
    await trx('wallets').where({ id: walletId }).update({
      balance: newBalance,
      updated_at: new Date(),
    });
  }
}
