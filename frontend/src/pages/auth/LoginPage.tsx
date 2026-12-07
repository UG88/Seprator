import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, KeyRound, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useSepratorTheme } from '../../context/ThemeContext';
import { getRecaptchaToken } from '../../utils/paths';

function getXsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export const LoginPage: React.FC = () => {
  const { siteName, logoUrl } = useSepratorTheme();
  const displayBrand = (siteName.trim() || 'SEPRATOR').toUpperCase();
  const isStudioPreview =
    typeof window !== 'undefined' &&
    (window.location.search.includes('studio_preview=1') || window.self !== window.top);

  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [confirmationToken, setConfirmationToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockedAccount, setLockedAccount] = useState<{ username: string; email: string } | null>(null);

  useEffect(() => {
    if (!isStudioPreview) return;
    let mounted = true;
    fetch('/api/client/account', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!mounted || !json?.attributes) return;
        const a = json.attributes as Record<string, unknown>;
        setLockedAccount({
          username: String(a.username ?? '').toLowerCase(),
          email: String(a.email ?? '').toLowerCase(),
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isStudioPreview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isStudioPreview) {
      const entered = user.trim().toLowerCase();
      if (
        lockedAccount &&
        entered !== lockedAccount.username &&
        entered !== lockedAccount.email
      ) {
        setError(
          `Preview mode is locked to the active Studio account (${lockedAccount.username || lockedAccount.email}).`
        );
        return;
      }
      sessionStorage.removeItem('seprator:studio-logged-out');
      window.parent.postMessage({ type: 'seprator:studio-login' }, '*');
      window.location.assign('/?studio_preview=1');
      return;
    }

    setLoading(true);
    try {
      const [recaptchaToken] = await Promise.all([
        getRecaptchaToken('login'),
        fetch('/sanctum/csrf-cookie', { credentials: 'include' }),
      ]);
      const xsrf = getXsrfToken();
      const res = await fetch('/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
        },
        body: JSON.stringify({
          user: user.trim(),
          password,
          ...(recaptchaToken ? { 'g-recaptcha-response': recaptchaToken } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data?.errors?.[0]?.detail ||
          data?.message ||
          `Sign in failed (HTTP ${res.status})`;
        throw new Error(msg);
      }

      const payload = data?.data ?? data;
      if (payload?.confirmation_token) {
        setConfirmationToken(String(payload.confirmation_token));
        return;
      }

      if (payload?.complete) {
        window.location.assign(payload.intended || '/');
        return;
      }

      window.location.assign('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationToken) return;
    setLoading(true);
    setError(null);
    try {
      const xsrf = getXsrfToken();
      const res = await fetch('/auth/login/checkpoint', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
        },
        body: JSON.stringify({
          confirmation_token: confirmationToken,
          authentication_code: twoFactorCode.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data?.errors?.[0]?.detail ||
          data?.message ||
          `2FA verification failed (HTTP ${res.status})`;
        throw new Error(msg);
      }

      const payload = data?.data ?? data;
      window.location.assign(payload?.intended || '/');
    } catch (err) {
      setError(err instanceof Error ? err.message : '2FA verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center p-4">
      <div className="seprator-glass seprator-fade-up w-full max-w-md space-y-6 p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandLogo src={logoUrl} alt={displayBrand} sizeClassName="h-11 w-11" className="text-seprator-primary" />
          <div>
            <h1 className="font-display text-xl font-bold tracking-wide text-seprator-text">
              {displayBrand}
            </h1>
            <p className="mt-1 text-xs text-seprator-muted">
              {confirmationToken
                ? 'Enter your two-factor authentication code'
                : 'Sign in to access your server control panel'}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {confirmationToken ? (
          <form onSubmit={handleCheckpoint} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-seprator-muted">Authentication Code</label>
              <div className="seprator-input flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-seprator-subtle" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  placeholder="000000"
                  className="min-w-0 flex-1 bg-transparent font-mono tracking-widest text-inherit placeholder:text-seprator-subtle focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !twoFactorCode.trim()}
              className="seprator-btn flex w-full items-center justify-center gap-2 rounded-lg bg-seprator-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              <span>Verify & Continue</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmationToken(null);
                setTwoFactorCode('');
                setError(null);
              }}
              className="w-full text-center text-xs text-seprator-muted hover:text-seprator-text"
            >
              Back to Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-seprator-muted">Username or Email</label>
              <div className="seprator-input flex items-center gap-2.5">
                <User className="h-4 w-4 shrink-0 text-seprator-subtle" />
                <input
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  value={user}
                  onChange={(e) => setUser(e.target.value)}
                  placeholder="username or you@example.com"
                  className="min-w-0 flex-1 bg-transparent text-inherit placeholder:text-seprator-subtle focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-seprator-muted">Password</label>
                <Link
                  to="/auth/password"
                  className="text-[11px] font-medium text-seprator-cyan hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="seprator-input flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-seprator-subtle" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="min-w-0 flex-1 bg-transparent text-inherit placeholder:text-seprator-subtle focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="seprator-btn flex w-full items-center justify-center gap-2 rounded-lg bg-seprator-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>Sign In</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
