import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Mail, Send } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useSepratorTheme } from '../../context/ThemeContext';
import { getRecaptchaToken } from '../../utils/paths';

function getXsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export const ForgotPasswordPage: React.FC = () => {
  const { siteName, logoUrl } = useSepratorTheme();
  const displayBrand = (siteName.trim() || 'SEPRATOR').toUpperCase();

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError(null);
    setSent(false);
    try {
      const [recaptchaToken] = await Promise.all([
        getRecaptchaToken('password_reset'),
        fetch('/sanctum/csrf-cookie', { credentials: 'include' }),
      ]);
      const xsrf = getXsrfToken();
      const res = await fetch('/auth/password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
        },
        body: JSON.stringify({
          email: email.trim(),
          ...(recaptchaToken ? { 'g-recaptcha-response': recaptchaToken } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data?.errors?.[0]?.detail ||
          data?.message ||
          `Request failed (HTTP ${res.status})`;
        throw new Error(msg);
      }

      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset link');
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
              Reset Password
            </h1>
            <p className="mt-1 text-xs text-seprator-muted">
              Enter your account email to receive a password reset link
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {sent && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            If an account matches that email, a password reset link has been sent.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-seprator-muted">Email Address</label>
            <div className="seprator-input flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-seprator-subtle" />
              <input
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-w-0 flex-1 bg-transparent text-inherit placeholder:text-seprator-subtle focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !email.trim()}
            className="seprator-btn flex w-full items-center justify-center gap-2 rounded-lg bg-seprator-primary px-4 py-2.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>Send Reset Link</span>
          </button>
        </form>

        <div className="text-center">
          <Link
            to="/auth/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-seprator-muted hover:text-seprator-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
