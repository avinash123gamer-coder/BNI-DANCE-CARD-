import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { createClient } from '../../lib/supabase/client.js';
import { formatSupabaseError } from '../lib/supabaseService.ts';
import { BrandMark } from '../components/BrandMark.tsx';
import { getPasswordStrength, validateIndianMobile } from '../shared/types.ts';

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="auth-ambient relative min-h-screen flex flex-col">
      {/* Subtle minimal top link */}
      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <Link to="/" className="focus:outline-none hover:opacity-85 transition-opacity">
          <BrandMark />
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#525866] hover:text-[#0B0D10] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to home
        </Link>
      </header>

      {/* Centered Distraction-Free Executive Card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-5 pb-14 pt-4">
        <div className="w-full max-w-[440px] animate-fade-rise">
          <div className="surface-card rounded-3xl p-7 sm:p-9">
            <div className="mb-7 text-center">
              <h1 className="text-2xl sm:text-[26px] font-bold tracking-[-0.03em] text-[#0B0D10]">
                {title}
              </h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#525866]">{subtitle}</p>
            </div>

            {children}
          </div>

          {footer && <div className="mt-6 text-center text-xs text-[#525866]">{footer}</div>}

          <p className="mt-6 text-center text-[11px] text-[#71717A] tracking-wide">
            Givers Gain® · BNI Dance Card by PixelKey
          </p>
        </div>
      </main>
    </div>
  );
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  cancelled: 'Sign-in was cancelled. You can try again anytime.',
  missing_code: 'Verification could not be completed because the confirmation code was missing.',
  exchange_failed: 'Your verification link expired or was already used. Please try signing in again.',
  verification_failed: 'We could not verify your session. Please sign in with your email and password.',
  oauth_failed: 'Authentication failed. Please sign in with your email and password.',
  not_configured: 'Supabase environment variables are not configured on the server.',
};

export function LoginPage() {
  const { member, loading, loginWithPassword } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const authError = params.get('auth_error') || params.get('error');
    if (!authError) return;
    setError(
      AUTH_ERROR_MESSAGES[authError] ||
        (authError === 'access_denied'
          ? AUTH_ERROR_MESSAGES.cancelled
          : AUTH_ERROR_MESSAGES.oauth_failed),
    );
    const next = new URLSearchParams(params);
    next.delete('auth_error');
    next.delete('error');
    next.delete('error_description');
    setParams(next, { replace: true });
  }, [params, setParams]);

  if (!loading && member) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithPassword(email.trim(), password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to access your BNI Dance Card workspace."
      footer={
        <>
          New to BNI Dance Card?{' '}
          <Link to="/signup" className="font-semibold text-[#B91C1C] hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {error && (
        <div
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#B91C1C]" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-[#0B0D10]">
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.in"
            className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#0B0D10]">
              Password
            </label>
            <Link to="/forgot-password" className="text-xs font-medium text-[#B91C1C] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="input-exec px-3.5 py-2.5 pr-10 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#0B0D10] cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-tactile mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 shadow-[0_10px_24px_-10px_rgba(185,28,28,0.5)] cursor-pointer"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Sign In
        </button>
      </form>
    </AuthShell>
  );
}

export function SignupPage() {
  const { member, loading, signupWithPassword } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  if (!loading && member) {
    return <Navigate to="/dashboard" replace />;
  }

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!validateIndianMobile(mobile)) {
      setError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await signupWithPassword({
        fullName: fullName.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        password,
      });
      if (result.confirmationRequired) {
        setSuccessMessage(
          'Account created! Please check your email inbox and click the confirmation link to activate your account, then log in.',
        );
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Enter your details once to prefill your executive Dance Card."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#B91C1C] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {error && (
        <div
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#B91C1C]" />
          <span>{error}</span>
        </div>
      )}
      {successMessage && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="signup-name" className="block text-xs font-semibold text-[#0B0D10]">
            Full Name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Rohan Deshmukh"
            className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="signup-email" className="block text-xs font-semibold text-[#0B0D10]">
            Email Address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="rohan@company.in"
            className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="signup-mobile" className="block text-xs font-semibold text-[#0B0D10]">
            Mobile Number (India)
          </label>
          <div className="mt-1.5 flex rounded-[10px] border border-black/[0.13] bg-white overflow-hidden transition-all focus-within:border-[#B91C1C] focus-within:ring-[3px] focus-within:ring-[#B91C1C]/10 hover:border-black/[0.24]">
            <span className="flex items-center bg-[#FAFAFA] px-3 text-xs font-semibold text-[#525866] border-r border-black/[0.08] font-mono tabular-nums">
              +91
            </span>
            <input
              id="signup-mobile"
              type="tel"
              autoComplete="tel"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="98220 44120"
              className="w-full px-3.5 py-2.5 text-sm text-[#0B0D10] outline-none placeholder:text-[#9CA3AF] tabular-nums"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-password" className="block text-xs font-semibold text-[#0B0D10]">
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="input-exec px-3.5 py-2.5 pr-10 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#0B0D10] cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {password && (
            <div className="mt-2 flex items-center gap-2.5">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={`h-1 flex-1 rounded-full transition-colors duration-200 ${
                      level <= strength.score ? strength.color : 'bg-black/[0.08]'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-medium text-[#525866]">{strength.label}</span>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="signup-confirm" className="block text-xs font-semibold text-[#0B0D10]">
            Confirm Password
          </label>
          <input
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-tactile mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 shadow-[0_10px_24px_-10px_rgba(185,28,28,0.5)] cursor-pointer"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Create Account
        </button>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [params] = useSearchParams();
  const { isPasswordRecovery, mockMode } = useAuth();
  const navigate = useNavigate();
  const isResetMode = isPasswordRecovery || params.get('mode') === 'reset' || Boolean(params.get('token'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      if (mockMode) {
        setMessage(
          'Demo mode is active — no email was sent. Sign in with your demo password, or register again with the same email to reset it locally.',
        );
        return;
      }
      const supabase = createClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/forgot-password?mode=reset`,
      });
      if (resetErr) {
        throw new Error(formatSupabaseError(resetErr, 'Unable to send reset link.'));
      }
      setMessage(
        'If an account exists for that email, a password reset link has been sent to your inbox.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      if (mockMode) {
        setMessage('Password updated in demo mode. Redirecting to your dashboard...');
        window.setTimeout(() => navigate('/dashboard'), 900);
        return;
      }
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        throw new Error(formatSupabaseError(updateErr, 'Unable to reset password.'));
      }
      setMessage('Your password has been updated. Redirecting to your dashboard...');
      window.setTimeout(() => navigate('/dashboard'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={isResetMode ? 'Choose a new password' : 'Reset your password'}
      subtitle={
        isResetMode
          ? 'Enter a strong new password for your BNI Dance Card account.'
          : 'Enter your registered email and we’ll send recovery instructions.'
      }
      footer={
        <Link to="/login" className="font-semibold text-[#B91C1C] hover:underline">
          Back to Sign In
        </Link>
      }
    >
      {error && (
        <div
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#B91C1C]" />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}

      {isResetMode ? (
        <form onSubmit={handleConfirmReset} className="space-y-4">
          <div>
            <label htmlFor="new-password" className="block text-xs font-semibold text-[#0B0D10]">
              New Password
            </label>
            <input
              id="new-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="confirm-new-password" className="block text-xs font-semibold text-[#0B0D10]">
              Confirm New Password
            </label>
            <input
              id="confirm-new-password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Update Password
          </button>
        </form>
      ) : (
        <form onSubmit={handleRequestReset} className="space-y-4">
          <div>
            <label htmlFor="reset-email" className="block text-xs font-semibold text-[#0B0D10]">
              Email Address
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.in"
              className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Send Reset Link
          </button>
        </form>
      )}
    </AuthShell>
  );
}
