import React, { createContext, useContext, useEffect, useState } from 'react';
import { INITIAL_ADDONS } from '../data/addons';
import { AddonEntry } from '../types/seprator';

export interface RecommendedStack {
  id: string;
  name: string;
  tagline: string;
  addonIds: string[];
}

export const RECOMMENDED_STACKS: RecommendedStack[] = [
  {
    id: 'core-essentials',
    name: 'Core Essentials',
    tagline: 'Daily operator QoL: PWA, URL upload, folders, quick access & recycle bin',
    addonIds: ['pwa', 'upload-from-url', 'direct-folder-upload', 'quick-file-access', 'recycle-bin', 'simple-schedule'],
  },
  {
    id: 'security-shield',
    name: 'Security Shield',
    tagline: 'Hardened perimeter: Firewall, Radar, Network Stats, Turnstile & DDoS alerts',
    addonIds: ['firewall-manager', 'radar', 'network-statistics', 'cloudflare-turnstile', 'ddos-alert', 'restrict-files'],
  },
  {
    id: 'game-optimization',
    name: 'Game Optimization',
    tagline: 'One-click game tooling for Minecraft, FiveM & Arma Reforger',
    addonIds: [
      'minecraft-player-count',
      'minecraft-configuration',
      'minecraft-version-changer',
      'minecraft-plugin-installer',
      'fivem-utils',
      'arma-reforger-mod-manager',
    ],
  },
  {
    id: 'billing-growth',
    name: 'Billing & Growth',
    tagline: 'Monetization & community: Billing, Subdomains, Discord Bot & Site Alerts',
    addonIds: ['billing', 'subdomain-manager', 'discord-bot', 'site-alerts', 'user-register'],
  },
];

interface AddonsContextValue {
  addons: AddonEntry[];
  toggleAddon: (id: string) => void;
  saveAddonConfig: (id: string, config: Record<string, unknown>) => Promise<boolean>;
  error: string | null;
  clearError: () => void;
  applyStack: (stackId: string, gameFamily?: string) => void;
}

const AddonsContext = createContext<AddonsContextValue | null>(null);
const ADDONS_STORAGE_KEY = 'seprator:addons-enabled:v1';
const ADDONS_CONFIG_STORAGE_KEY = 'seprator:addons-configs:v1';
const isDeployedPanel = () => typeof window !== 'undefined' && Boolean(window.__SEPRATOR_ASSET_BASE__);

export const AddonsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [addons, setAddons] = useState<AddonEntry[]>(() => {
    try {
      const saved = localStorage.getItem(ADDONS_STORAGE_KEY);
      const savedConfigs = localStorage.getItem(ADDONS_CONFIG_STORAGE_KEY);
      const enabledMap = saved ? (JSON.parse(saved) as Record<string, boolean>) : {};
      const configMap = savedConfigs ? (JSON.parse(savedConfigs) as Record<string, Record<string, unknown>>) : {};
      return INITIAL_ADDONS.map((a) => ({
        ...a,
        enabled: a.id in enabledMap ? enabledMap[a.id] : a.enabled,
        config: a.id in configMap ? configMap[a.id] : a.config,
      }));
    } catch {
      return INITIAL_ADDONS;
    }
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/seprator/addons')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted || !data) return;
        const list = Array.isArray(data) ? data : Array.isArray(data.addons) ? data.addons : null;
        if (!list) return;
        const serverMap = new Map<string, boolean>();
        for (const item of list) {
          if (item && typeof item.id === 'string' && typeof item.enabled === 'boolean') {
            serverMap.set(item.id, item.enabled);
          }
        }
        if (serverMap.size > 0) {
          setAddons((prev) =>
            prev.map((a) => {
              const found = list.find((item: { id?: string }) => item.id === a.id);
              return serverMap.has(a.id) ? { ...a, enabled: serverMap.get(a.id)!, config: found?.config ?? a.config, game_targets: found?.game_targets ?? a.game_targets, egg_targets: found?.egg_targets ?? a.egg_targets } : a;
            })
          );
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    try {
      const map: Record<string, boolean> = {};
      const configMap: Record<string, Record<string, unknown>> = {};
      for (const a of addons) {
        map[a.id] = a.enabled;
        if (a.config && Object.keys(a.config).length > 0) configMap[a.id] = a.config;
      }
      localStorage.setItem(ADDONS_STORAGE_KEY, JSON.stringify(map));
      localStorage.setItem(ADDONS_CONFIG_STORAGE_KEY, JSON.stringify(configMap));
    } catch {
      // ignore storage quota errors
    }
  }, [addons]);

  const toggleAddon = (id: string) => {
    const current = addons.find((a) => a.id === id);
    if (!current) return;
    const nextEnabled = !current.enabled;
    setError(null);
    setAddons((prev) => prev.map((a) => a.id === id ? { ...a, enabled: nextEnabled } : a));
    fetch(`/api/seprator/addons/${encodeURIComponent(id)}`, {
      method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ enabled: nextEnabled, config: current.config ?? {} }),
    }).then(async (r) => {
      if (!r.ok) throw new Error(`Addon update failed (HTTP ${r.status})`);
      const saved = await r.json();
      setAddons((prev) => prev.map((a) => a.id === id ? { ...a, enabled: saved.enabled, config: saved.config ?? a.config } : a));
    }).catch((e) => {
      if (!isDeployedPanel()) return;
      setAddons((prev) => prev.map((a) => a.id === id ? { ...a, enabled: current.enabled } : a));
      setError(e instanceof Error ? e.message : 'Could not save addon state.');
    });
  };

  const saveAddonConfig = async (id: string, config: Record<string, unknown>) => {
    const current = addons.find((a) => a.id === id);
    if (!current) return false;
    setError(null);
    try {
      const res = await fetch(`/api/seprator/addons/${encodeURIComponent(id)}`, {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ enabled: current.enabled, config }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        throw new Error(typeof detail?.message === 'string' ? detail.message : `Addon settings failed (HTTP ${res.status})`);
      }
      const saved = await res.json();
      setAddons((prev) => prev.map((a) => a.id === id ? { ...a, enabled: saved.enabled, config: saved.config ?? config } : a));
      return true;
    } catch (e) {
      if (!isDeployedPanel()) {
        setAddons((prev) => prev.map((a) => (a.id === id ? { ...a, config } : a)));
        return true;
      }
      setError(e instanceof Error ? e.message : 'Could not save addon settings.');
      return false;
    }
  };

  const applyStack = (stackId: string, gameFamily?: string) => {
    const stack = RECOMMENDED_STACKS.find((s) => s.id === stackId);
    if (!stack) return;
    const compatibleIds = stack.addonIds.filter((id) => {
      const targets = addons.find((addon) => addon.id === id)?.game_targets ?? [];
      return !gameFamily || targets.length === 0 || targets.includes(gameFamily);
    });
    const setIds = new Set(compatibleIds);
    const changed = addons.filter((a) => setIds.has(a.id) && !a.enabled);
    setAddons((prev) => prev.map((a) => (setIds.has(a.id) ? { ...a, enabled: true } : a)));
    for (const addon of changed) {
      void fetch(`/api/seprator/addons/${encodeURIComponent(addon.id)}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true, config: addon.config ?? {} }) })
        .then((r) => { if (!r.ok) throw new Error(`Could not enable ${addon.name}`); })
        .catch((e) => {
          if (!isDeployedPanel()) return;
          setAddons((prev) => prev.map((a) => a.id === addon.id ? { ...a, enabled: false } : a));
          setError(e instanceof Error ? e.message : 'Could not apply addon stack.');
        });
    }
  };

  return (
    <AddonsContext.Provider value={{ addons, toggleAddon, saveAddonConfig, error, clearError: () => setError(null), applyStack }}>
      {children}
    </AddonsContext.Provider>
  );
};

export function useAddons(): AddonsContextValue {
  const ctx = useContext(AddonsContext);
  if (!ctx) throw new Error('useAddons must be used inside AddonsProvider');
  return ctx;
}

export function useServerAddons(serverId: string): { enabled: (addonId: string) => boolean; config: (addonId: string) => Record<string, unknown>; saveConfig: (addonId: string, config: Record<string, unknown>) => Promise<boolean>; loading: boolean } {
  const [enabledIds, setEnabledIds] = useState<Set<string>>(() => new Set());
  const [configs, setConfigs] = useState<Record<string, Record<string, unknown>>>({});
  const [loading, setLoading] = useState(Boolean(serverId));
  useEffect(() => {
    let active = true;
    if (!serverId) { setEnabledIds(new Set()); setConfigs({}); setLoading(false); return; }
    setLoading(true);
    fetch(`/api/seprator/servers/${encodeURIComponent(serverId)}/addons`, { credentials: 'include', headers: { Accept: 'application/json' } })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`Addon settings unavailable (HTTP ${response.status})`)))
      .then((items: Array<{ id?: string; enabled?: boolean; config?: Record<string, unknown> }>) => {
        if (!active) return;
        setEnabledIds(new Set(items.filter((item) => item.enabled && item.id).map((item) => item.id!)));
        setConfigs(Object.fromEntries(items.filter((item) => item.id && item.config && typeof item.config === 'object').map((item) => [item.id!, item.config!])));
      })
      .catch(() => { if (active) { setEnabledIds(new Set()); setConfigs({}); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [serverId]);
  const saveConfig = async (addonId: string, config: Record<string, unknown>) => {
    if (!serverId || loading) return false;
    try {
      const response = await fetch(`/api/seprator/servers/${encodeURIComponent(serverId)}/addons/${encodeURIComponent(addonId)}`, {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ enabled: enabledIds.has(addonId), config }),
      });
      if (!response.ok) return false;
      const saved = await response.json();
      setConfigs((prev) => ({ ...prev, [addonId]: saved.config ?? config }));
      return true;
    } catch { return false; }
  };
  return { enabled: (addonId: string) => enabledIds.has(addonId), config: (addonId: string) => configs[addonId] ?? {}, saveConfig, loading };
}
