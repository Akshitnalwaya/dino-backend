import { Router } from 'express';
import { WalletController } from '../controllers/wallet.controller';
import { TransactionController } from '../controllers/transaction.controller';
import { validateRequest } from '../middleware/validateRequest';
import { transactionSchema } from '../utils/validation';

export const router = Router();

// Wallet routes
router.get('/wallets/:userId', WalletController.getUserWallets);
router.get('/wallets/:userId/:assetSymbol', WalletController.getWalletBalance);

// Transaction routes
router.post('/transactions/topup', validateRequest(transactionSchema), TransactionController.topup);
router.post('/transactions/bonus', validateRequest(transactionSchema), TransactionController.bonus);
router.post('/transactions/spend', validateRequest(transactionSchema), TransactionController.spend);
router.get('/transactions/:walletId', TransactionController.getHistory);
