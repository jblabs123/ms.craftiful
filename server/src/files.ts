import crypto from 'node:crypto';
import multer from 'multer';
import { MAX_UPLOAD_BYTES } from '@craftiful/shared';
import { db, BUCKETS } from './supabase.ts';
import { HttpError, dbError } from './errors.ts';

export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];
type Mime = 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf';

const EXT: Record<Mime, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export const SIGNED_URL_SECONDS = 60 * 60; // 1 hour

/** Files are kept in memory (max 10 MB each) and checked by content before upload. */
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 50, fields: 30 },
});

/** Detects the real file type from its first bytes; the extension and browser MIME are ignored. */
export function detectMime(buf: Buffer): Mime | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

/**
 * Uploads a file after checking its content type.
 * @param allowPdf PDF is allowed for buyer designs, payment proofs and chat files; not for images shown in the catalog.
 * @returns the storage path
 */
export async function storeFile(bucket: Bucket, folder: string, file: Express.Multer.File, allowPdf: boolean): Promise<string> {
  const mime = detectMime(file.buffer);
  if (!mime || (!allowPdf && mime === 'application/pdf')) {
    throw new HttpError(400, allowPdf ? 'Only PNG, JPG, WEBP or PDF files are allowed.' : 'Only PNG, JPG or WEBP images are allowed.');
  }
  const path = `${folder}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${EXT[mime]}`;
  const { error } = await db.storage.from(bucket).upload(path, file.buffer, { contentType: mime, upsert: false });
  if (error) {
    console.error('Storage upload failed', error);
    throw new HttpError(500, 'Could not save the file. Please try again.');
  }
  return path;
}

export async function removeFiles(bucket: Bucket, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await db.storage.from(bucket).remove(paths);
  if (error) console.error('Storage remove failed', bucket, paths, error);
}

export function publicUrl(bucket: Bucket, path: string): string {
  return db.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Signed links (1 hour) for files in a private bucket, keyed by path. */
export async function signedUrls(bucket: Bucket, paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const { data, error } = await db.storage.from(bucket).createSignedUrls(unique, SIGNED_URL_SECONDS);
  if (error) throw dbError(error as { message: string });
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) map.set(row.path, row.signedUrl);
  }
  return map;
}

export async function signedUrl(bucket: Bucket, path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  return (await signedUrls(bucket, [path])).get(path) ?? null;
}
