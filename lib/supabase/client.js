import { createBrowserClient } from '@supabase/ssr';

/**
 * Reads Supabase configuration strictly from environment variables.
 * Never hardcode project URLs or API keys in source files.
 */
export function getSupabaseConfig() {
  const url =
    (typeof import.meta !== 'undefined' && import.meta.env?.NEXT_PUBLIC_SUPABASE_URL) ||
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
    '';

  const anonKey =
    (typeof import.meta !== 'undefined' && import.meta.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    '';

  return { url: String(url).trim(), anonKey: String(anonKey).trim() };
}

export function isSupabaseConfigured() {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey);
}

/** @type {import('@supabase/supabase-js').SupabaseClient | null} */
let browserClient = null;

/**
 * Creates (or reuses) the singleton Supabase browser client.
 * Uses @supabase/ssr with PKCE flow and browser cookies so session persistence
 * works consistently across refreshes, navigation, and OAuth callbacks.
 *
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function createClient() {
  if (browserClient) {
    return browserClient;
  }

  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) {
    throw new Error(
      'Supabase environment variables are missing. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to your .env.local file.',
    );
  }

  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';

  browserClient = createBrowserClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
    cookieOptions: {
      path: '/',
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
    },
  });
  return browserClient;
}
