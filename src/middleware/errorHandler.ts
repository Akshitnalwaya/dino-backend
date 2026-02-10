import { Request, Response, NextFunction } from 'express';
import { ApiResponse } from '../types';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * PostgreSQL error interface
 */
interface PostgresError extends Error {
  code?: string;
  constraint?: string;
  detail?: string;
  table?: string;
  column?: string;
}

/**
 * Map PostgreSQL error codes to user-friendly responses
 */
function handlePostgresError(err: PostgresError): { statusCode: number; code: string; message: string } | null {
  switch (err.code) {
    case '23505': // unique_violation
      if (err.constraint?.includes('idempotency_key')) {
        return {
          statusCode: 409,
          code: 'DUPLICATE_TRANSACTION',
          message: 'A transaction with this idempotency key already exists',
        };
      }
      return {
        statusCode: 409,
        code: 'DUPLICATE_ENTRY',
        message: `Duplicate entry: ${err.detail || 'A record with this value already exists'}`,
      };

    case '23503': // foreign_key_violation
      return {
        statusCode: 400,
        code: 'INVALID_REFERENCE',
        message: `Referenced record not found: ${err.detail || 'Invalid foreign key'}`,
      };

    case '23514': // check_violation (e.g., balance >= 0)
      if (err.constraint?.includes('balance')) {
        return {
          statusCode: 400,
          code: 'INSUFFICIENT_BALANCE',
          message: 'Operation would result in negative balance',
        };
      }
      return {
        statusCode: 400,
        code: 'CONSTRAINT_VIOLATION',
        message: `Data constraint violated: ${err.constraint || 'Unknown constraint'}`,
      };

    case '40001': // serialization_failure (deadlock/retry)
      return {
        statusCode: 503,
        code: 'TRANSACTION_CONFLICT',
        message: 'Transaction conflict occurred. Please retry.',
      };

    case '40P01': // deadlock_detected
      return {
        statusCode: 503,
        code: 'DEADLOCK_DETECTED',
        message: 'Deadlock detected. Please retry the operation.',
      };

    case '57014': // query_canceled (timeout)
      return {
        statusCode: 504,
        code: 'QUERY_TIMEOUT',
        message: 'Database query timed out. Please try again.',
      };

    default:
      return null;
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Handle custom AppError
  if (err instanceof AppError) {
    const response: ApiResponse = {
      success: false,
      error: { code: err.code, message: err.message },
    };
    res.status(err.statusCode).json(response);
    return;
  }

  // Handle PostgreSQL-specific errors
  const pgError = err as PostgresError;
  if (pgError.code && /^[0-9A-Z]{5}$/.test(pgError.code)) {
    const handled = handlePostgresError(pgError);
    if (handled) {
      const response: ApiResponse = {
        success: false,
        error: { code: handled.code, message: handled.message },
      };
      res.status(handled.statusCode).json(response);
      return;
    }
  }

  // Log unhandled errors
  console.error('Unhandled error:', err);

  const response: ApiResponse = {
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
  };
  res.status(500).json(response);
}
