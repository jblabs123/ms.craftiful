import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface PgError { code?: string; message: string; details?: string | null }

const CHECK_MESSAGES: Record<string, string> = {
  orders_customer_phone_check: 'Enter a PH mobile number like 09XX XXX XXXX.',
  orders_customer_email_check: 'Enter a valid email address.',
  orders_customer_name_check: 'Enter your name.',
  messages_not_empty: 'A message needs text or an attachment.',
};

/** Turns a Supabase/PostgREST error into an HttpError with a readable message. */
export function dbError(err: PgError): HttpError {
  // Raised by our triggers / create_order().
  if (err.code === 'P0001') return new HttpError(400, err.message);
  if (err.code === '23514') {
    const key = Object.keys(CHECK_MESSAGES).find((k) => err.message.includes(k));
    return new HttpError(400, key ? CHECK_MESSAGES[key] : 'Some details are not valid.');
  }
  if (err.code === '22P02') return new HttpError(400, 'Invalid id.');
  if (err.code === 'PGRST116') return new HttpError(404, 'Not found.');
  console.error('Database error', err);
  return new HttpError(500, 'Something went wrong. Please try again.');
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Files must be 10 MB or smaller.' : `Upload error: ${err.message}`;
    res.status(400).json({ error: message });
  } else if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'Invalid request body.' });
  } else {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}
