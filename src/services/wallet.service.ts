import { db } from '../config/database';
import { WalletModel } from '../models/wallet.model';
import { AssetModel } from '../models/asset.model';
import { AppError } from '../middleware/errorHandler';

export class WalletService {
  static async getUserWallets(userId: string) {
    const wallets = await WalletModel.findAllByUser(db, userId);
    if (wallets.length === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', `No wallets found for user ${userId}`);
    }
    return wallets.map((w) => ({
      walletId: w.id,
      assetName: w.asset_name,
      assetSymbol: w.asset_symbol,
      balance: Number(w.balance),
    }));
  }

  static async getWalletBalance(userId: string, assetSymbol: string) {
    const asset = await AssetModel.findBySymbol(db, assetSymbol);
    if (!asset) {
      throw new AppError(404, 'ASSET_NOT_FOUND', `Asset type '${assetSymbol}' not found`);
    }

    const wallet = await WalletModel.findByUserAndAsset(db, userId, asset.id);
    if (!wallet) {
      throw new AppError(404, 'WALLET_NOT_FOUND', `No wallet found for user ${userId} with asset ${assetSymbol}`);
    }

    return {
      walletId: wallet.id,
      userId: wallet.user_id,
      assetType: assetSymbol,
      balance: Number(wallet.balance),
    };
  }
}
