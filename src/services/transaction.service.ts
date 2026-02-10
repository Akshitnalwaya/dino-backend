import { Knex } from 'knex';
import Decimal from 'decimal.js';
import { db } from '../config/database';
import { config } from '../config';
import { WalletModel } from '../models/wallet.model';
import { LedgerModel } from '../models/ledger.model';
import { AssetModel } from '../models/asset.model';
import { AppError } from '../middleware/errorHandler';
import { findByIdempotencyKey } from '../utils/idempotency';
import { TransactionRequest, TransactionResponse, TransactionType, Transaction, Wallet } from '../types';

// Configure Decimal.js for financial calculations (20 decimal places, round half up)
Decimal.config({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

/**
 * Check if error is a PostgreSQL unique constraint violation
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: string }).code === '23505'
  );
}

/**
 * Build idempotent response from existing transaction and ledger entry.
 * Uses balance_after from ledger to return the correct historical balance.
 */
async function buildIdempotentResponse(
  dbOrTrx: Knex | Knex.Transaction,
  existing: Transaction,
  walletId: string,
): Promise<TransactionResponse> {
  const ledgerEntry = await LedgerModel.findByTransactionAndWallet(dbOrTrx, existing.id, walletId);

  if (!ledgerEntry) {
    throw new AppError(500, 'SYSTEM_ERROR', 'Ledger entry not found for existing transaction');
  }

  return {
    transactionId: existing.id,
    walletId: walletId,
    newBalance: Number(ledgerEntry.balance_after),
    type: existing.type,
    amount: Number(existing.amount),
    createdAt: existing.created_at,
  };
}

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
   * Handles idempotency with correct historical balance and race condition protection.
   */
  private static async executeTransaction(
    req: TransactionRequest,
    type: TransactionType,
    systemUserId: string,
  ): Promise<TransactionResponse> {
    try {
      return await db.transaction(async (trx) => {
        // 1. Idempotency check - return cached response if exists
        const existing = await findByIdempotencyKey(trx, req.idempotencyKey);
        if (existing) {
          const asset = await AssetModel.findBySymbol(trx, req.assetType);
          if (!asset) {
            throw new AppError(404, 'ASSET_NOT_FOUND', `Asset type '${req.assetType}' not found`);
          }
          const wallet = await WalletModel.findByUserAndAsset(trx, req.userId, asset.id);
          if (!wallet) {
            throw new AppError(404, 'WALLET_NOT_FOUND', 'User wallet not found');
          }
          // Return historical balance from ledger entry, not current balance
          return buildIdempotentResponse(trx, existing, wallet.id);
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

        // 4. Use Decimal.js for precise financial calculations
        const systemBalance = new Decimal(lockedSystem.balance);
        const userBalance = new Decimal(lockedUser.balance);
        const amount = new Decimal(req.amount);

        // Check system has enough balance
        if (systemBalance.lessThan(amount)) {
          throw new AppError(400, 'INSUFFICIENT_SYSTEM_BALANCE', 'System wallet has insufficient balance');
        }

        // 5. Calculate new balances with Decimal precision
        const newSystemBalance = systemBalance.minus(amount);
        const newUserBalance = userBalance.plus(amount);

        await WalletModel.updateBalance(trx, systemWallet.id, newSystemBalance.toString());
        await WalletModel.updateBalance(trx, userWallet.id, newUserBalance.toString());

        // 6. Create transaction record
        const [txn] = await trx('transactions')
          .insert({
            idempotency_key: req.idempotencyKey,
            type,
            status: 'completed',
            amount: amount.toString(),
            description: req.description || null,
          })
          .returning('*');

        // 7. Create double-entry ledger entries
        await LedgerModel.createEntry(trx, {
          transaction_id: txn.id,
          wallet_id: systemWallet.id,
          entry_type: 'debit',
          amount: amount.toString(),
          balance_after: newSystemBalance.toString(),
        });

        await LedgerModel.createEntry(trx, {
          transaction_id: txn.id,
          wallet_id: userWallet.id,
          entry_type: 'credit',
          amount: amount.toString(),
          balance_after: newUserBalance.toString(),
        });

        return {
          transactionId: txn.id,
          walletId: userWallet.id,
          newBalance: newUserBalance.toNumber(),
          type: txn.type,
          amount: amount.toNumber(),
          createdAt: txn.created_at,
        };
      });
    } catch (error) {
      // Handle race condition: if unique constraint violation on idempotency_key,
      // another concurrent request won the race - retry to get the idempotent response
      if (isUniqueViolation(error)) {
        const existing = await findByIdempotencyKey(db, req.idempotencyKey);
        if (existing) {
          const asset = await AssetModel.findBySymbol(db, req.assetType);
          if (!asset) {
            throw new AppError(404, 'ASSET_NOT_FOUND', `Asset type '${req.assetType}' not found`);
          }
          const wallet = await WalletModel.findByUserAndAsset(db, req.userId, asset.id);
          if (!wallet) {
            throw new AppError(404, 'WALLET_NOT_FOUND', 'User wallet not found');
          }
          return buildIdempotentResponse(db, existing, wallet.id);
        }
      }
      throw error;
    }
  }

  /**
   * Spend flow: user wallet → revenue account
   * Handles idempotency with correct historical balance and race condition protection.
   */
  private static async executeSpend(req: TransactionRequest): Promise<TransactionResponse> {
    try {
      return await db.transaction(async (trx) => {
        // 1. Idempotency check - return cached response if exists
        const existing = await findByIdempotencyKey(trx, req.idempotencyKey);
        if (existing) {
          const asset = await AssetModel.findBySymbol(trx, req.assetType);
          if (!asset) {
            throw new AppError(404, 'ASSET_NOT_FOUND', `Asset type '${req.assetType}' not found`);
          }
          const wallet = await WalletModel.findByUserAndAsset(trx, req.userId, asset.id);
          if (!wallet) {
            throw new AppError(404, 'WALLET_NOT_FOUND', 'User wallet not found');
          }
          // Return historical balance from ledger entry, not current balance
          return buildIdempotentResponse(trx, existing, wallet.id);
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

        // 4. Use Decimal.js for precise financial calculations
        const userBalanceDecimal = new Decimal(lockedUser.balance);
        const revenueBalance = new Decimal(lockedRevenue.balance);
        const amount = new Decimal(req.amount);

        // Check user has enough balance
        if (userBalanceDecimal.lessThan(amount)) {
          throw new AppError(
            400,
            'INSUFFICIENT_BALANCE',
            `Wallet balance is ${userBalanceDecimal.toString()}, cannot spend ${amount.toString()}`,
          );
        }

        // 5. Calculate new balances with Decimal precision
        const newUserBalance = userBalanceDecimal.minus(amount);
        const newRevenueBalance = revenueBalance.plus(amount);

        await WalletModel.updateBalance(trx, userWallet.id, newUserBalance.toString());
        await WalletModel.updateBalance(trx, revenueWallet.id, newRevenueBalance.toString());

        // 6. Create transaction record
        const [txn] = await trx('transactions')
          .insert({
            idempotency_key: req.idempotencyKey,
            type: 'spend',
            status: 'completed',
            amount: amount.toString(),
            description: req.description || null,
          })
          .returning('*');

        // 7. Create double-entry ledger entries
        await LedgerModel.createEntry(trx, {
          transaction_id: txn.id,
          wallet_id: userWallet.id,
          entry_type: 'debit',
          amount: amount.toString(),
          balance_after: newUserBalance.toString(),
        });

        await LedgerModel.createEntry(trx, {
          transaction_id: txn.id,
          wallet_id: revenueWallet.id,
          entry_type: 'credit',
          amount: amount.toString(),
          balance_after: newRevenueBalance.toString(),
        });

        return {
          transactionId: txn.id,
          walletId: userWallet.id,
          newBalance: newUserBalance.toNumber(),
          type: txn.type,
          amount: amount.toNumber(),
          createdAt: txn.created_at,
        };
      });
    } catch (error) {
      // Handle race condition: if unique constraint violation on idempotency_key,
      // another concurrent request won the race - retry to get the idempotent response
      if (isUniqueViolation(error)) {
        const existing = await findByIdempotencyKey(db, req.idempotencyKey);
        if (existing) {
          const asset = await AssetModel.findBySymbol(db, req.assetType);
          if (!asset) {
            throw new AppError(404, 'ASSET_NOT_FOUND', `Asset type '${req.assetType}' not found`);
          }
          const wallet = await WalletModel.findByUserAndAsset(db, req.userId, asset.id);
          if (!wallet) {
            throw new AppError(404, 'WALLET_NOT_FOUND', 'User wallet not found');
          }
          return buildIdempotentResponse(db, existing, wallet.id);
        }
      }
      throw error;
    }
  }

  /**
   * Get transaction history for a wallet
   */
  static async getHistory(walletId: string, limit = 50, offset = 0) {
    // Verify wallet exists before fetching history
    const wallet = await db('wallets').where({ id: walletId }).first();
    if (!wallet) {
      throw new AppError(404, 'WALLET_NOT_FOUND', `Wallet with ID '${walletId}' not found`);
    }
    return LedgerModel.findByWallet(db, walletId, limit, offset);
  }
}
