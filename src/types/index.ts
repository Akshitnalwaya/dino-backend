export interface AssetType {
  id: string;
  name: string;
  symbol: string;
  description: string | null;
  created_at: Date;
}

export interface User {
  id: string;
  username: string;
  email: string;
  is_system: boolean;
  created_at: Date;
}

/**
 * Wallet interface matching PostgreSQL schema.
 * Note: PostgreSQL returns DECIMAL/NUMERIC columns as strings to preserve precision.
 * Use Decimal.js for calculations, convert to number only for API responses.
 */
export interface Wallet {
  id: string;
  user_id: string;
  asset_type_id: string;
  balance: string; // PostgreSQL DECIMAL returns as string
  created_at: Date;
  updated_at: Date;
}

export type TransactionType = 'topup' | 'bonus' | 'spend';
export type TransactionStatus = 'pending' | 'completed' | 'failed';
export type EntryType = 'debit' | 'credit';

/**
 * Transaction interface matching PostgreSQL schema.
 * Note: amount is returned as string from PostgreSQL DECIMAL column.
 */
export interface Transaction {
  id: string;
  idempotency_key: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: string; // PostgreSQL DECIMAL returns as string
  description: string | null;
  metadata: Record<string, unknown>;
  created_at: Date;
}

/**
 * LedgerEntry interface matching PostgreSQL schema.
 * Note: amount and balance_after are returned as strings from PostgreSQL DECIMAL columns.
 */
export interface LedgerEntry {
  id: string;
  transaction_id: string;
  wallet_id: string;
  entry_type: EntryType;
  amount: string; // PostgreSQL DECIMAL returns as string
  balance_after: string; // PostgreSQL DECIMAL returns as string
  created_at: Date;
}

export interface TransactionRequest {
  userId: string;
  assetType: string;
  amount: number;
  idempotencyKey: string;
  description?: string;
}

export interface TransactionResponse {
  transactionId: string;
  walletId: string;
  newBalance: number;
  type: TransactionType;
  amount: number;
  createdAt: Date;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}
