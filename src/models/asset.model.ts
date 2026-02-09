import { Knex } from 'knex';
import { AssetType } from '../types';

export class AssetModel {
  static async findBySymbol(db: Knex, symbol: string): Promise<AssetType | undefined> {
    return db('asset_types').where({ symbol }).first();
  }

  static async findAll(db: Knex): Promise<AssetType[]> {
    return db('asset_types').select('*');
  }
}
