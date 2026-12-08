import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { useAddons } from '../context/AddonsContext';
import { useNotifications } from '../context/NotificationsContext';

export const NotificationCenterButton: React.FC = () => {
  const { addons } = useAddons();
  const enabled = addons.find((addon) => addon.id === 'system-notifications')?.enabled ?? false;
  const { notifications, unreadCount, markRead, markAllRead, clearNotifications } = useNotifications();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const dialogId = useId();

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const panel = panelRef.current;
    if (!open || !enabled || !button || !panel) return;
    const viewport = window.visualViewport;
    const position = () => {
      const anchor = button.getBoundingClientRect();
      const x = viewport?.offsetLeft ?? 0;
      const y = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? document.documentElement.clientWidth;
      const height = viewport?.height ?? document.documentElement.clientHeight;
      const margin = 8;
      const above = anchor.top - y - 2 * margin;
      const below = y + height - anchor.bottom - 2 * margin;
      const opensAbove = below < 240 && above > below;
      panel.style.maxWidth = `${Math.max(0, width - 2 * margin)}px`;
      const left = Math.min(anchor.right - panel.offsetWidth, x + width - panel.offsetWidth - margin);
      panel.style.left = `${Math.max(x + margin, left)}px`;
      panel.style.maxHeight = `${Math.max(0, Math.min(height - 2 * margin, opensAbove ? above : below))}px`;
      const edge = opensAbove ? anchor.top - margin : anchor.bottom + margin;
      panel.style.top = `${Math.max(y + margin, Math.min(edge, y + height - margin))}px`;
      panel.style.transform = opensAbove ? 'translateY(-100%)' : '';
    };
    position();
    panel.focus({ preventScroll: true });
    const observer = new ResizeObserver(position);
    observer.observe(button);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [open, enabled]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); window.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!enabled) return null;
  return <div className="relative">
    <button ref={buttonRef} type="button" aria-label={unreadCount ? `${unreadCount} unread notifications` : 'Notifications'} aria-haspopup="dialog" aria-controls={open ? dialogId : undefined} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="seprator-control relative text-seprator-muted hover:text-seprator-text">
      <Bell className="h-4 w-4" />
      {unreadCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[9px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && createPortal(<section ref={panelRef} id={dialogId} role="dialog" tabIndex={-1} aria-label="Notifications" className="seprator-glass fixed z-[60] flex w-[22rem] flex-col overflow-hidden rounded-xl border border-seprator-border shadow-2xl">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-seprator-border p-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-seprator-text">Notifications</h2>
          <p className="text-[10px] text-seprator-muted">{unreadCount} unread · saved on this account in this browser</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" disabled={!unreadCount} aria-label="Mark all notifications as read" title="Mark all read" onClick={markAllRead} className="rounded-md p-1.5 text-seprator-muted hover:bg-seprator-surface disabled:opacity-40"><CheckCheck className="h-4 w-4" /></button>
          <button type="button" disabled={!notifications.length} aria-label="Clear notifications" title="Clear notifications" onClick={clearNotifications} className="rounded-md p-1.5 text-seprator-muted hover:bg-seprator-surface disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
        </div>
      </header>
      <div className="seprator-scroll-contain min-h-0 overflow-y-auto p-2">
        {notifications.length === 0 ? <p className="p-5 text-center text-xs text-seprator-muted">No notifications yet. Server status changes will appear here.</p> :
          [...notifications].reverse().map((item) => <button key={item.id} type="button" onClick={() => {
            markRead(item.id);
            setOpen(false);
            if (item.href?.startsWith('/') && !item.href.startsWith('//')) navigate(item.href);
            else buttonRef.current?.focus({ preventScroll: true });
          }} className={`mb-1 w-full rounded-lg p-3 text-left [overflow-wrap:anywhere] transition-colors hover:bg-seprator-surface ${item.read ? 'opacity-70' : 'bg-seprator-primary/10'}`}>
            <span className="block text-xs font-semibold text-seprator-text">{item.title}</span>
            <span className="mt-1 block whitespace-pre-wrap text-[11px] text-seprator-muted">{item.message}</span>
            <time className="mt-2 block font-mono text-[9px] text-seprator-subtle" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
          </button>)}
      </div>
    </section>, document.body)}
  </div>;
};
