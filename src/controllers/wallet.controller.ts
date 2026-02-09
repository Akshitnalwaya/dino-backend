import { Request, Response, NextFunction } from 'express';
import { WalletService } from '../services/wallet.service';

export class WalletController {
  static async getUserWallets(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { userId } = req.params;
      const wallets = await WalletService.getUserWallets(userId);
      res.json({ success: true, data: wallets });
    } catch (err) {
      next(err);
    }
  }

  static async getWalletBalance(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { userId, assetSymbol } = req.params;
      const wallet = await WalletService.getWalletBalance(userId, assetSymbol);
      res.json({ success: true, data: wallet });
    } catch (err) {
      next(err);
    }
  }
}
