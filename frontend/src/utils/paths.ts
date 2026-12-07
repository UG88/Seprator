declare global {
  interface Window {
    __SEPRATOR_ASSET_BASE__?: string;
  }
}

export const APP_BASENAME = '/';

export function assetPath(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  const base =
    typeof window !== 'undefined' && window.__SEPRATOR_ASSET_BASE__
      ? window.__SEPRATOR_ASSET_BASE__
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${clean}`;
}

export function resolveLogoUrl(url?: string | null): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return assetPath('brand/seprator-mark.svg');

  const legacyMatch = trimmed.match(/^\/(?:assets|seprator-media)\/(seprator-[a-z0-9-]+\.[a-z0-9]+)$/i);
  if (legacyMatch) {
    const file = legacyMatch[1].toLowerCase();
    if (file === 'seprator-favicon.svg' || file === 'seprator-mark.svg') {
      return assetPath(`brand/${file}`);
    }
    // Map seprator-logo.svg (wide wordmark) and any other legacy name to the square icon mark
    return assetPath('brand/seprator-mark.svg');
  }

  return trimmed;
}

export async function getRecaptchaToken(action: string): Promise<string | undefined> {
  if (typeof window === 'undefined') return undefined;
  const cfg = (window as unknown as {
    SiteConfiguration?: { recaptcha?: { enabled?: boolean; siteKey?: string } };
  }).SiteConfiguration?.recaptcha;
  if (!cfg?.enabled || !cfg.siteKey) return undefined;

  const win = window as unknown as {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      execute: (key: string, opts: { action: string }) => Promise<string>;
    };
  };

  if (!win.grecaptcha) {
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-seprator-recaptcha]');
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load reCAPTCHA')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(cfg.siteKey!)}`;
      script.async = true;
      script.defer = true;
      script.setAttribute('data-seprator-recaptcha', '1');
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load reCAPTCHA'));
      document.head.appendChild(script);
    });
  }

  return new Promise<string | undefined>((resolve, reject) => {
    if (!win.grecaptcha) return resolve(undefined);
    win.grecaptcha.ready(() => {
      win.grecaptcha!.execute(cfg.siteKey!, { action }).then(resolve, reject);
    });
  });
}
