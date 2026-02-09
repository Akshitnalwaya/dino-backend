import { Request, Response, NextFunction } from 'express';
import { TransactionService } from '../services/transaction.service';

export class TransactionController {
  static async topup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await TransactionService.topup(req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async bonus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await TransactionService.bonus(req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async spend(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await TransactionService.spend(req.body);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async getHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { walletId } = req.params;
      const limit = Number(req.query.limit) || 50;
      const offset = Number(req.query.offset) || 0;
      const history = await TransactionService.getHistory(walletId, limit, offset);
      res.json({ success: true, data: history });
    } catch (err) {
      next(err);
    }
  }
}
