import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getAccount } from '../api/pterodactyl';
import { useAddons } from './AddonsContext';

export type AppNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  href?: string;
  read: boolean;
};

type NotificationInput = Pick<AppNotification, 'title' | 'message'> & { href?: string };
type NotificationsValue = {
  notifications: AppNotification[];
  unreadCount: number;
  notify: (notification: NotificationInput) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearNotifications: () => void;
};

const NotificationsContext = createContext<NotificationsValue | null>(null);
const STORAGE_PREFIX = 'seprator:notifications:v1:';
const MAX_NOTIFICATIONS = 100;

function readNotifications(key: string): AppNotification[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is AppNotification => Boolean(item && typeof item === 'object'
      && typeof item.id === 'string' && typeof item.title === 'string'
      && typeof item.message === 'string' && typeof item.createdAt === 'string'
      && typeof item.read === 'boolean')).slice(-MAX_NOTIFICATIONS);
  } catch { return []; }
}

export const NotificationsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { addons } = useAddons();
  const enabled = addons.find((addon) => addon.id === 'system-notifications')?.enabled ?? false;
  const [scope, setScope] = useState('');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadedKey, setLoadedKey] = useState('');
  const key = scope ? `${STORAGE_PREFIX}${encodeURIComponent(scope)}` : '';

  useEffect(() => {
    let active = true;
    void getAccount().then((account) => {
      if (active) setScope(account.username || account.email || 'panel-user');
    }).catch(() => {
      if (active && !window.__SEPRATOR_ASSET_BASE__) setScope('local');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!key) return;
    setNotifications((current) => {
      const stored = readNotifications(key);
      const storedIds = new Set(stored.map((item) => item.id));
      return [...stored, ...current.filter((item) => !storedIds.has(item.id))].slice(-MAX_NOTIFICATIONS);
    });
    setLoadedKey(key);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) setNotifications(readNotifications(key));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  useEffect(() => {
    if (key && loadedKey === key) {
      try { localStorage.setItem(key, JSON.stringify(notifications)); } catch { /* in-memory notifications remain usable */ }
    }
  }, [key, loadedKey, notifications]);

  const notify = useCallback((input: NotificationInput) => {
    if (!enabled) return;
    const id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setNotifications((current) => [...current, { ...input, id, createdAt: new Date().toISOString(), read: false }].slice(-MAX_NOTIFICATIONS));
  }, [enabled]);

  const markRead = useCallback((id: string) => setNotifications((current) => current.map((item) => item.id === id ? { ...item, read: true } : item)), []);
  const markAllRead = useCallback(() => setNotifications((current) => current.map((item) => ({ ...item, read: true }))), []);
  const clearNotifications = useCallback(() => setNotifications([]), []);
  const value = useMemo(() => ({ notifications, unreadCount: notifications.filter((item) => !item.read).length, notify, markRead, markAllRead, clearNotifications }), [notifications, notify, markRead, markAllRead, clearNotifications]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
};

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error('useNotifications must be used inside NotificationsProvider');
  return value;
}
