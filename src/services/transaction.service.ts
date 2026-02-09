import { db } from '../config/database';
import { config } from '../config';
import { WalletModel } from '../models/wallet.model';
import { LedgerModel } from '../models/ledger.model';
import { AssetModel } from '../models/asset.model';
import { AppError } from '../middleware/errorHandler';
import { findByIdempotencyKey } from '../utils/idempotency';
import { TransactionRequest, TransactionResponse, TransactionType, Wallet } from '../types';

export class TransactionService {
  /**
   * Top-up: Treasury → User wallet (user purchases credits with real money)
   */
  static async topup(req: TransactionRequest): Promise<TransactionResponse> {
    return TransactionService.executeTransaction(req, 'topup', config.system.treasuryUserId);
  }

  /**
   * Bonus: Treasury → User wallet (system issues free credits)
   */
  static async bonus(req: TransactionRequest): Promise<TransactionResponse> {
    return TransactionService.executeTransaction(req, 'bonus', config.system.treasuryUserId);
  }

  /**
   * Spend: User wallet → Revenue (user buys a service)
   */
  static async spend(req: TransactionRequest): Promise<TransactionResponse> {
    return TransactionService.executeSpend(req);
  }

  /**
   * Credit flow: system account → user wallet
   */
  private static async executeTransaction(
    req: TransactionRequest,
    type: TransactionType,
    systemUserId: string,
  ): Promise<TransactionResponse> {
    return db.transaction(async (trx) => {
      // 1. Idempotency check
      const existing = await findByIdempotencyKey(trx, req.idempotencyKey);
      if (existing) {
        const wallet = await WalletModel.findByUserAndAsset(trx, req.userId, (await AssetModel.findBySymbol(trx, req.assetType))!.id);
        return {
          transactionId: existing.id,
          walletId: wallet!.id,
          newBalance: Number(wallet!.balance),
          type: existing.type,
          amount: Number(existing.amount),
          createdAt: existing.created_at,
        };
      }

      // 2. Resolve asset type
      const asset = await AssetModel.findBySymbol(trx, req.assetType);
      if (!asset) {
        throw new AppError(404, 'ASSET_NOT_FOUND', `Asset type '${req.assetType}' not found`);
      }

      // 3. Lock wallets in consistent order (by ID) to avoid deadlocks
      const systemWallet = await WalletModel.findByUserAndAsset(trx, systemUserId, asset.id);
      const userWallet = await WalletModel.findByUserAndAsset(trx, req.userId, asset.id);

      if (!systemWallet) throw new AppError(500, 'SYSTEM_ERROR', 'System wallet not found');
      if (!userWallet) throw new AppError(404, 'WALLET_NOT_FOUND', 'User wallet not found');

      // Lock in ascending ID order
      const walletIds = [systemWallet.id, userWallet.id].sort();
      const lockedWallets = await trx('wallets').whereIn('id', walletIds).orderBy('id').forUpdate();

      const lockedSystem = lockedWallets.find((w: Wallet) => w.id === systemWallet.id)!;
      const lockedUser = lockedWallets.find((w: Wallet) => w.id === userWallet.id)!;

      // 4. Check system has enough balance
      if (Number(lockedSystem.balance) < req.amount) {
        throw new AppError(400, 'INSUFFICIENT_SYSTEM_BALANCE', 'System wallet has insufficient balance');
      }

      // 5. Update balances
      const newSystemBalance = Number(lockedSystem.balance) - req.amount;
      const newUserBalance = Number(lockedUser.balance) + req.amount;

      await WalletModel.updateBalance(trx, systemWallet.id, newSystemBalance);
      await WalletModel.updateBalance(trx, userWallet.id, newUserBalance);

      // 6. Create transaction record
      const [txn] = await trx('transactions')
        .insert({
          idempotency_key: req.idempotencyKey,
          type,
          status: 'completed',
          amount: req.amount,
          description: req.description || null,
        })
        .returning('*');

      // 7. Create double-entry ledger entries
      await LedgerModel.createEntry(trx, {
        transaction_id: txn.id,
        wallet_id: systemWallet.id,
        entry_type: 'debit',
        amount: req.amount,
        balance_after: newSystemBalance,
      });

      await LedgerModel.createEntry(trx, {
        transaction_id: txn.id,
        wallet_id: userWallet.id,
        entry_type: 'credit',
        amount: req.amount,
        balance_after: newUserBalance,
      });

      return {
        transactionId: txn.id,
        walletId: userWallet.id,
        newBalance: newUserBalance,
        type: txn.type,
        amount: Number(txn.amount),
        createdAt: txn.created_at,
      };
    });
  }

  /**
   * Spend flow: user wallet → revenue account
   */
  private static async executeSpend(req: TransactionRequest): Promise<TransactionResponse> {
    return db.transaction(async (trx) => {
      // 1. Idempotency check
      const existing = await findByIdempotencyKey(trx, req.idempotencyKey);
      if (existing) {
        const asset = await AssetModel.findBySymbol(trx, req.assetType);
        const wallet = await WalletModel.findByUserAndAsset(trx, req.userId, asset!.id);
        return {
          transactionId: existing.id,
          walletId: wallet!.id,
          newBalance: Number(wallet!.balance),
          type: existing.type,
          amount: Number(existing.amount),
          createdAt: existing.created_at,
        };
      }

      // 2. Resolve asset type
      const asset = await AssetModel.findBySymbol(trx, req.assetType);
      if (!asset) {
        throw new AppError(404, 'ASSET_NOT_FOUND', `Asset type '${req.assetType}' not found`);
      }

      // 3. Lock wallets in consistent order
      const userWallet = await WalletModel.findByUserAndAsset(trx, req.userId, asset.id);
      const revenueWallet = await WalletModel.findByUserAndAsset(trx, config.system.revenueUserId, asset.id);

      if (!userWallet) throw new AppError(404, 'WALLET_NOT_FOUND', 'User wallet not found');
      if (!revenueWallet) throw new AppError(500, 'SYSTEM_ERROR', 'Revenue wallet not found');

      // Lock in ascending ID order
      const walletIds = [userWallet.id, revenueWallet.id].sort();
      const lockedWallets = await trx('wallets').whereIn('id', walletIds).orderBy('id').forUpdate();

      const lockedUser = lockedWallets.find((w: Wallet) => w.id === userWallet.id)!;
      const lockedRevenue = lockedWallets.find((w: Wallet) => w.id === revenueWallet.id)!;

      // 4. Check user has enough balance
      if (Number(lockedUser.balance) < req.amount) {
        throw new AppError(
          400,
          'INSUFFICIENT_BALANCE',
          `Wallet balance is ${Number(lockedUser.balance)}, cannot spend ${req.amount}`,
        );
      }

      // 5. Update balances
      const newUserBalance = Number(lockedUser.balance) - req.amount;
      const newRevenueBalance = Number(lockedRevenue.balance) + req.amount;

      await WalletModel.updateBalance(trx, userWallet.id, newUserBalance);
      await WalletModel.updateBalance(trx, revenueWallet.id, newRevenueBalance);

      // 6. Create transaction record
      const [txn] = await trx('transactions')
        .insert({
          idempotency_key: req.idempotencyKey,
          type: 'spend',
          status: 'completed',
          amount: req.amount,
          description: req.description || null,
        })
        .returning('*');

      // 7. Create double-entry ledger entries
      await LedgerModel.createEntry(trx, {
        transaction_id: txn.id,
        wallet_id: userWallet.id,
        entry_type: 'debit',
        amount: req.amount,
        balance_after: newUserBalance,
      });

      await LedgerModel.createEntry(trx, {
        transaction_id: txn.id,
        wallet_id: revenueWallet.id,
        entry_type: 'credit',
        amount: req.amount,
        balance_after: newRevenueBalance,
      });

      return {
        transactionId: txn.id,
        walletId: userWallet.id,
        newBalance: newUserBalance,
        type: txn.type,
        amount: Number(txn.amount),
        createdAt: txn.created_at,
      };
    });
  }

  /**
   * Get transaction history for a wallet
   */
  static async getHistory(walletId: string, limit = 50, offset = 0) {
    return LedgerModel.findByWallet(db, walletId, limit, offset);
  }
}
