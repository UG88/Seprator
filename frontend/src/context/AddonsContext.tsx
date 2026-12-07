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
  applyStack: (stackId: string) => void;
}

const AddonsContext = createContext<AddonsContextValue | null>(null);
const ADDONS_STORAGE_KEY = 'seprator:addons-enabled:v1';

export const AddonsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [addons, setAddons] = useState<AddonEntry[]>(() => {
    try {
      const saved = localStorage.getItem(ADDONS_STORAGE_KEY);
      if (!saved) return INITIAL_ADDONS;
      const enabledMap = JSON.parse(saved) as Record<string, boolean>;
      return INITIAL_ADDONS.map((a) => (a.id in enabledMap ? { ...a, enabled: enabledMap[a.id] } : a));
    } catch {
      return INITIAL_ADDONS;
    }
  });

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
            prev.map((a) => (serverMap.has(a.id) ? { ...a, enabled: serverMap.get(a.id)! } : a))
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
      for (const a of addons) map[a.id] = a.enabled;
      localStorage.setItem(ADDONS_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore storage quota errors
    }
  }, [addons]);

  const toggleAddon = (id: string) => {
    setAddons((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const nextEnabled = !a.enabled;
        fetch(`/api/seprator/addons/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: nextEnabled }),
        }).catch(() => {});
        return { ...a, enabled: nextEnabled };
      })
    );
  };

  const applyStack = (stackId: string) => {
    const stack = RECOMMENDED_STACKS.find((s) => s.id === stackId);
    if (!stack) return;
    const setIds = new Set(stack.addonIds);
    setAddons((prev) => prev.map((a) => (setIds.has(a.id) ? { ...a, enabled: true } : a)));
  };

  return (
    <AddonsContext.Provider value={{ addons, toggleAddon, applyStack }}>
      {children}
    </AddonsContext.Provider>
  );
};

export function useAddons(): AddonsContextValue {
  const ctx = useContext(AddonsContext);
  if (!ctx) throw new Error('useAddons must be used inside AddonsProvider');
  return ctx;
}
