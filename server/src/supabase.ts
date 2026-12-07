import { createClient } from '@supabase/supabase-js';
import { env } from './env.ts';

/** Service-role client. Only this server holds the key; RLS blocks everyone else. */
export const db = createClient(env.supabaseUrl, env.supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const BUCKETS = {
  catalog: 'design-catalog',
  ownerAssets: 'owner-assets',
  buyerDesigns: 'buyer-designs',
  paymentProofs: 'payment-proofs',
  chatFiles: 'chat-files',
} as const;
