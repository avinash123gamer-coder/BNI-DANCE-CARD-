import { createServerClient } from '@supabase/ssr';

/**
 * Creates a Supabase server client using @supabase/ssr.
 * Reads configuration strictly from process.env (never hardcoded).
 *
 * @param {{
 *   getAll?: () => Array<{ name: string; value: string }>;
 *   setAll?: (cookies: Array<{ name: string; value: string; options?: Record<string, unknown> }>) => void;
 *   cookieOptions?: Record<string, unknown>;
 * }} [cookieMethods]
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function createClient(cookieMethods = {}) {
  const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anonKey = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (!url || !anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in server environment.',
    );
  }

  return createServerClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    cookieOptions: cookieMethods.cookieOptions,
    cookies: {
      getAll() {
        return typeof cookieMethods.getAll === 'function' ? cookieMethods.getAll() : [];
      },
      setAll(cookiesToSet) {
        if (typeof cookieMethods.setAll === 'function') {
          cookieMethods.setAll(cookiesToSet);
        }
      },
    },
  });
}
