import React, { useEffect, useRef, useState } from 'react';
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
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onPointer); window.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!enabled) return null;
  return <div className="relative" ref={rootRef}>
    <button type="button" aria-label={unreadCount ? `${unreadCount} unread notifications` : 'Notifications'} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="seprator-control relative text-seprator-muted hover:text-seprator-text">
      <Bell className="h-4 w-4" />
      {unreadCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[9px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && <section role="dialog" aria-label="Notifications" className="seprator-glass absolute right-0 top-full z-50 mt-2 flex max-h-[70vh] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-seprator-border shadow-2xl">
      <header className="flex items-center justify-between gap-3 border-b border-seprator-border p-3"><div><h2 className="text-sm font-semibold text-seprator-text">Notifications</h2><p className="text-[10px] text-seprator-muted">{unreadCount} unread · saved on this account in this browser</p></div><div className="flex gap-1"><button type="button" disabled={!unreadCount} aria-label="Mark all notifications as read" title="Mark all read" onClick={markAllRead} className="rounded-md p-1.5 text-seprator-muted hover:bg-seprator-surface disabled:opacity-40"><CheckCheck className="h-4 w-4" /></button><button type="button" disabled={!notifications.length} aria-label="Clear notifications" title="Clear notifications" onClick={clearNotifications} className="rounded-md p-1.5 text-seprator-muted hover:bg-seprator-surface disabled:opacity-40"><Trash2 className="h-4 w-4" /></button></div></header>
      <div className="seprator-scroll-contain overflow-y-auto p-2">{notifications.length === 0 ? <p className="p-5 text-center text-xs text-seprator-muted">No notifications yet. Server status changes will appear here.</p> : [...notifications].reverse().map((item) => <button key={item.id} type="button" onClick={() => { markRead(item.id); setOpen(false); if (item.href?.startsWith('/') && !item.href.startsWith('//')) navigate(item.href); }} className={`mb-1 w-full rounded-lg p-3 text-left transition-colors hover:bg-seprator-surface ${item.read ? 'opacity-70' : 'bg-seprator-primary/10'}`}><span className="block text-xs font-semibold text-seprator-text">{item.title}</span><span className="mt-1 block whitespace-pre-wrap break-words text-[11px] text-seprator-muted">{item.message}</span><time className="mt-2 block font-mono text-[9px] text-seprator-subtle" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></button>)}</div>
    </section>}
  </div>;
};
