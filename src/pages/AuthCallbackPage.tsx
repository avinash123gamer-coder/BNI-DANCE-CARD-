import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '../../lib/supabase/client.js';
import { useAuth } from '../contexts/AuthContext.tsx';
import { BrandMark } from '../components/BrandMark.tsx';

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/dashboard';
  }
  return raw;
}

/**
 * Client-side fallback handler for /auth/callback.
 * In normal full-stack runs, Express (server.ts) exchanges the OAuth code
 * server-side before this page ever mounts. If served statically, this component
 * completes the PKCE exchange once (guarded by a ref) and verifies getUser().
 */
export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refreshMember } = useAuth();
  const [errorMessage, setErrorMessage] = useState('');
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    async function completeCallback() {
      const oauthError = params.get('error');
      if (oauthError) {
        navigate(`/login?auth_error=${encodeURIComponent(oauthError === 'access_denied' ? 'cancelled' : 'oauth_failed')}`, {
          replace: true,
        });
        return;
      }

      const nextPath = sanitizeNextPath(params.get('next'));
      const code = params.get('code');

      if (!isSupabaseConfigured()) {
        setErrorMessage('Supabase environment variables are missing.');
        return;
      }

      const supabase = createClient();

      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          navigate('/login?auth_error=exchange_failed', { replace: true });
          return;
        }
      }

      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) {
        navigate(code ? '/login?auth_error=verification_failed' : '/login?auth_error=missing_code', {
          replace: true,
        });
        return;
      }

      await refreshMember();
      navigate(nextPath, { replace: true });
    }

    void completeCallback();
  }, [navigate, params, refreshMember]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center px-6 text-center">
      <BrandMark />
      {errorMessage ? (
        <div className="mt-6 max-w-sm rounded-2xl border border-red-200 bg-white p-6 shadow-xs space-y-4">
          <p className="text-sm font-medium text-red-700">{errorMessage}</p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center rounded-lg bg-[#CF2030] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B01927]"
          >
            Back to Log In
          </Link>
        </div>
      ) : (
        <div className="mt-6 flex items-center gap-3 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#CF2030]" />
          <span>Completing your sign-in securely...</span>
        </div>
      )}
    </div>
  );
}
