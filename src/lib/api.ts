import { getSupabaseAccessToken } from './supabaseService.ts';

// Kept strictly in JS memory for compatibility with optional server endpoints
let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null) {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export async function getActiveBearerToken(): Promise<string | null> {
  if (memorySessionToken) {
    return memorySessionToken;
  }
  return getSupabaseAccessToken();
}

export async function apiFetch<T = unknown>(
  input: string,
  init: RequestInit = {},
  options: { requireAuth?: boolean } = { requireAuth: true },
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = await getActiveBearerToken();

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (options.requireAuth) {
    throw new Error('Please sign in to continue.');
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(input, { ...init, headers });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const errMessage = (data as { error?: string } | null)?.error || 'Something went wrong. Please try again.';
    const error = new Error(errMessage) as Error & { status?: number; code?: string; cardId?: string };
    error.status = response.status;
    if (data && typeof data === 'object') {
      const obj = data as Record<string, unknown>;
      if (typeof obj.code === 'string') error.code = obj.code;
      if (typeof obj.cardId === 'string') error.cardId = obj.cardId;
    }
    throw error;
  }

  return data as T;
}
