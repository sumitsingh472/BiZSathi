import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, message: string, code = 'APP_ERROR', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const asyncHandler =
  <T extends Request = Request>(
    fn: (req: T, res: Response, next: NextFunction) => Promise<void | Response>,
  ) =>
  (req: T, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.join('.') || 'Field'}: ${firstIssue.message}`
      : 'Validation failed';
    res.status(400).json({
      error: message,
      code: 'VALIDATION_ERROR',
      details: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return;
  }

  // Handle PostgreSQL unique / foreign key violations safely without leaking schema internals
  const pgErr = err as { code?: string; cause?: { code?: string } };
  const pgCode = pgErr?.code || pgErr?.cause?.code;
  if (pgCode === '23505') {
    res.status(409).json({
      error: 'A record with this unique value already exists.',
      code: 'DUPLICATE_RECORD',
    });
    return;
  }
  if (pgCode === '23503') {
    res.status(400).json({
      error: 'Cannot complete action because this record is referenced by other business records.',
      code: 'REFERENCE_CONSTRAINT',
    });
    return;
  }

  console.error('Unhandled server error:', err);
  res.status(500).json({
    error: 'An unexpected server error occurred. Please try again.',
    code: 'INTERNAL_SERVER_ERROR',
  });
}
