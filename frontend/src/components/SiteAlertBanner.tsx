import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

type SiteAlert = {
  enabled?: boolean;
  id?: string | null;
  title?: string | null;
  message?: string | null;
  href?: string | null;
  action_label?: string | null;
  variant?: 'info' | 'warning' | 'success';
  dismissible?: boolean;
  expires_at?: string | null;
};

const DISMISSED_KEY = 'seprator:dismissed-site-alert:v1';

export const SiteAlertBanner: React.FC = () => {
  const [alert, setAlert] = useState<SiteAlert | null>(null);
  const [dismissedId, setDismissedId] = useState(() => {
    try { return localStorage.getItem(DISMISSED_KEY) ?? ''; } catch { return ''; }
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch('/api/seprator/site-alert', { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error(`Site alert request failed (${response.status})`); return response.json() as Promise<SiteAlert>; })
      .then((next) => { if (active) setAlert(next); })
      .catch(() => { if (active) setAlert(null); });
    return () => { active = false; controller.abort(); };
  }, []);

  const alertId = useMemo(() => {
    if (!alert) return '';
    const stable = alert.id?.trim() || `${alert.title ?? ''}|${alert.message ?? ''}|${alert.href ?? ''}`;
    return stable ? `site-alert:${stable}` : '';
  }, [alert]);

  const actionUrl = useMemo(() => {
    if (!alert?.href) return null;
    try {
      const url = new URL(alert.href, window.location.origin);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
    } catch { return null; }
  }, [alert?.href]);

  if (!alert?.enabled || !alert.message?.trim() || !alertId || dismissedId === alertId) return null;
  if (alert.expires_at) {
    const expiry = Date.parse(alert.expires_at);
    if (!Number.isFinite(expiry) || expiry <= Date.now()) return null;
  }

  const variant = alert.variant ?? 'info';
  const styles = variant === 'warning'
    ? { box: 'border-amber-400/30 bg-amber-500/10 text-amber-100', icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" /> }
    : variant === 'success'
      ? { box: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100', icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" /> }
      : { box: 'border-sky-400/30 bg-sky-500/10 text-sky-100', icon: <Info className="h-4 w-4 shrink-0 text-sky-300" /> };

  return (
    <aside role="status" aria-label={alert.title || 'Site announcement'} className={`mb-4 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${styles.box}`}>
      {styles.icon}
      <div className="min-w-0 flex-1">
        {alert.title && <h2 className="font-semibold">{alert.title}</h2>}
        <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">{alert.message}</p>
        {actionUrl && alert.action_label && <a href={actionUrl.toString()} target={actionUrl.origin === window.location.origin ? undefined : '_blank'} rel={actionUrl.origin === window.location.origin ? undefined : 'noopener noreferrer'} className="mt-2 inline-flex text-xs font-semibold underline underline-offset-2">{alert.action_label}</a>}
      </div>
      {alert.dismissible !== false && <button type="button" aria-label="Dismiss announcement" onClick={() => { setDismissedId(alertId); try { localStorage.setItem(DISMISSED_KEY, alertId); } catch { /* dismissal still applies for this render */ } }} className="rounded p-1 text-current/70 hover:bg-black/10 hover:text-current"><X className="h-4 w-4" /></button>}
    </aside>
  );
};
