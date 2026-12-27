import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// The app currently uses a runtime-validated schema rather than generated DB
// types. Keep the client generic broad until generated Database types are
// introduced; otherwise Supabase infers query rows as never.
let client: SupabaseClient<any> | undefined;

export function getSupabase(): SupabaseClient<any> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.');
  }
  if (!client) client = createClient<any>(url, key);
  return client;
}
