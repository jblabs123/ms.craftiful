import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ??= 'http://localhost:54321';
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-key';
process.env.OWNER_TOKEN_SECRET ??= 'x'.repeat(48);

const { createOwnerToken, parseOwnerToken, TOKEN_TTL_MS } = await import('../src/auth.ts');
const { loadPage, pageParam } = await import('../src/paging.ts');
const { detectMime } = await import('../src/files.ts');
const { normalizePhone, normalizeTracking, TRACKING_RE, formatPHP, presetRange } = await import('@craftiful/shared');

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

/** Acts like a Supabase list query over `total` rows, including its error for pages past the end. */
function fakeList(total: number) {
  const rows = Array.from({ length: total }, (_, i) => i + 1);
  return () => ({
    range: async (from: number, to: number) =>
      from > total
        ? { data: null, count: null, error: { code: 'PGRST103', message: 'Requested range not satisfiable' } }
        : { data: rows.slice(from, to + 1), count: total, error: null },
  });
}

test('loadPage returns the page asked for, or the last page when it is gone', async () => {
  const load = (total: number, page: number) => loadPage(fakeList(total), page, (n: number) => n);
  assert.deepEqual(await load(45, 2), { items: Array.from({ length: 20 }, (_, i) => i + 21), total: 45, page: 2, page_size: 20 });
  assert.deepEqual((await load(45, 3)).items, [41, 42, 43, 44, 45]);
  const past = await load(45, 9);
  assert.equal(past.page, 3);
  assert.equal(past.items.length, 5);
  assert.equal((await load(40, 3)).page, 2); // exactly full pages
  assert.deepEqual(await load(0, 4), { items: [], total: 0, page: 1, page_size: 20 });
});

test('pageParam: missing means an older app, nonsense means page 1', () => {
  assert.equal(pageParam(undefined), null);
  assert.equal(pageParam('3'), 3);
  for (const bad of ['', '0', '-2', 'abc', '1e99']) assert.equal(pageParam(bad), 1);
});

test('order date presets use Philippine days', () => {
  const now = Date.parse('2026-12-31T17:30:00Z'); // already January 1, 1:30 AM in Manila
  const none = { from: '', to: '' };
  assert.deepEqual(presetRange('today', none, now), { from: '2027-01-01', to: '2027-01-01' });
  assert.deepEqual(presetRange('week', none, now), { from: '2026-12-26', to: '2027-01-01' });
  assert.deepEqual(presetRange('month', none, now), { from: '2027-01-01', to: '2027-01-01' });
  assert.deepEqual(presetRange('', { from: '2026-01-01', to: '' }, now), none);
});
