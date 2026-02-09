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

export interface Wallet {
  id: string;
  user_id: string;
  asset_type_id: string;
  balance: number;
  created_at: Date;
  updated_at: Date;
}

export type TransactionType = 'topup' | 'bonus' | 'spend';
export type TransactionStatus = 'pending' | 'completed' | 'failed';
export type EntryType = 'debit' | 'credit';

export interface Transaction {
  id: string;
  idempotency_key: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  description: string | null;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export interface LedgerEntry {
  id: string;
  transaction_id: string;
  wallet_id: string;
  entry_type: EntryType;
  amount: number;
  balance_after: number;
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
