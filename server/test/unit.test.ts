import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ??= 'http://localhost:54321';
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-key';
process.env.OWNER_TOKEN_SECRET ??= 'x'.repeat(48);

const { createOwnerToken, parseOwnerToken, TOKEN_TTL_MS } = await import('../src/auth.ts');
const { detectMime } = await import('../src/files.ts');
const { normalizePhone, normalizeTracking, TRACKING_RE, formatPHP } = await import('@craftiful/shared');

test('owner token round-trips and carries the session version', () => {
  const { token } = createOwnerToken(3);
  assert.equal(parseOwnerToken(token)?.sv, 3);
});

test('owner token is rejected when tampered with or expired', () => {
  const { token } = createOwnerToken(1);
  const [body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ sv: 1, exp: Date.now() + 1e12 })).toString('base64url');
  assert.equal(parseOwnerToken(`${forged}.${sig}`), null);
  assert.equal(parseOwnerToken(`${body}.${sig.slice(0, -2)}xx`), null);
  assert.equal(parseOwnerToken('garbage'), null);
  assert.equal(parseOwnerToken(token, Date.now() + TOKEN_TTL_MS + 1000), null);
});

test('detectMime checks file content, not the name', () => {
  assert.equal(detectMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), 'image/png');
  assert.equal(detectMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(detectMime(Buffer.from('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp');
  assert.equal(detectMime(Buffer.from('%PDF-1.7\n')), 'application/pdf');
  assert.equal(detectMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
  assert.equal(detectMime(Buffer.from('MZ\x90\x00')), null);
});

test('tracking numbers and phone numbers are normalized', () => {
  assert.equal(normalizeTracking(' mc7k4p92qx '), 'MC-7K4P-92QX');
  assert.equal(normalizeTracking('mc-7k4p-92qx'), 'MC-7K4P-92QX');
  assert.ok(TRACKING_RE.test('MC-7K4P-92QX'));
  assert.ok(!TRACKING_RE.test('MC-0000-1111')); // 0 and 1 are not in the alphabet
  assert.equal(normalizePhone('0917 123 4567'), '09171234567');
  assert.equal(normalizePhone('+63 917-123-4567'), '09171234567');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(formatPHP(1234.5), 'PHP 1,234.50');
});
