import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_SERVER_CARD_CONFIG, ServerCardConfig } from '../components/ServerCard';

const CARD_CONFIG_KEY = 'seprator:server-card-config:v2';
const CUSTOM_CARD_PRESETS_KEY = 'seprator:custom-card-presets:v1';

export interface ServerCardPreset {
  id: string;
  name: string;
  isCustom?: boolean;
  config: ServerCardConfig;
}

export const BUILTIN_CARD_PRESETS: ServerCardPreset[] = [
  {
    id: 'seprator-default',
    name: 'Seprator Default',
    config: DEFAULT_SERVER_CARD_CONFIG,
  },
  {
    id: 'dense-matrix',
    name: 'Dense Matrix',
    config: {
      ...DEFAULT_SERVER_CARD_CONFIG,
      cardLayout: 'compact-row',
      gridColumns: '1',
      gridGap: 'tight',
      metricFormat: 'bars',
      powerStyle: 'segmented',
      barHeight: 'thin',
    },
  },
  {
    id: 'telemetry-hud',
    name: 'Telemetry HUD',
    config: {
      ...DEFAULT_SERVER_CARD_CONFIG,
      cardLayout: 'telemetry-pro',
      metricFormat: 'rings',
      powerStyle: 'outline-neon',
      cardBorderStyle: 'glow',
      barStyle: 'glow',
    },
  },
  {
    id: 'minimalist',
    name: 'Minimalist',
    config: {
      ...DEFAULT_SERVER_CARD_CONFIG,
      cardLayout: 'minimal-glass',
      powerStyle: 'minimal-ghost',
      showBanner: false,
      showLimits: false,
      showUuid: false,
    },
  },
  {
    id: 'ops-console',
    name: 'Ops Console',
    config: {
      ...DEFAULT_SERVER_CARD_CONFIG,
      cardLayout: 'console-tail',
      metricFormat: 'pills',
      powerStyle: 'split-manage',
      showUuid: true,
    },
  },
];

interface ServerCardContextValue {
  cardConfig: ServerCardConfig;
  setCardConfig: React.Dispatch<React.SetStateAction<ServerCardConfig>>;
  resetCardConfig: () => void;
  saveCardConfig: () => void;
  allCardPresets: ServerCardPreset[];
  applyCardPreset: (presetId: string) => void;
  saveCustomCardPreset: (name: string) => void;
  deleteCustomCardPreset: (presetId: string) => void;
}

const ServerCardContext = createContext<ServerCardContextValue | null>(null);

export const ServerCardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cardConfig, setCardConfig] = useState<ServerCardConfig>(() => {
    try {
      const saved = localStorage.getItem(CARD_CONFIG_KEY);
      return saved ? { ...DEFAULT_SERVER_CARD_CONFIG, ...JSON.parse(saved) } : DEFAULT_SERVER_CARD_CONFIG;
    } catch {
      return DEFAULT_SERVER_CARD_CONFIG;
    }
  });

  const [customPresets, setCustomPresets] = useState<ServerCardPreset[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_CARD_PRESETS_KEY);
      return saved ? (JSON.parse(saved) as ServerCardPreset[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_CARD_PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      // ignore
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(CARD_CONFIG_KEY, JSON.stringify(cardConfig));
    } catch {
      // ignore
    }
  }, [cardConfig]);

  useEffect(() => {
    const onApplyLayout = (e: Event) => {
      const detail = (e as CustomEvent<ServerCardConfig['cardLayout']>).detail;
      if (detail) {
        setCardConfig((prev) => ({ ...prev, cardLayout: detail }));
      }
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; cardConfig?: Partial<ServerCardConfig> } | null;
      if (data?.type === 'seprator:apply-tokens' && data.cardConfig) {
        setCardConfig((prev) => ({ ...prev, ...data.cardConfig }));
      }
    };
    window.addEventListener('seprator:apply-card-layout', onApplyLayout);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('seprator:apply-card-layout', onApplyLayout);
      window.removeEventListener('message', onMessage);
    };
  }, []);

  const allCardPresets = [...BUILTIN_CARD_PRESETS, ...customPresets];

  const applyCardPreset = (presetId: string) => {
    const found = allCardPresets.find((p) => p.id === presetId);
    if (found) setCardConfig({ ...DEFAULT_SERVER_CARD_CONFIG, ...found.config });
  };

  const saveCustomCardPreset = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = `custom-${Date.now()}`;
    setCustomPresets((prev) => [...prev, { id, name: trimmed, isCustom: true, config: { ...cardConfig } }]);
  };

  const deleteCustomCardPreset = (presetId: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
  };

  const resetCardConfig = () => setCardConfig(DEFAULT_SERVER_CARD_CONFIG);
  const saveCardConfig = () => {
    try {
      localStorage.setItem(CARD_CONFIG_KEY, JSON.stringify(cardConfig));
    } catch {
      // ignore
    }
  };

  return (
    <ServerCardContext.Provider
      value={{
        cardConfig,
        setCardConfig,
        resetCardConfig,
        saveCardConfig,
        allCardPresets,
        applyCardPreset,
        saveCustomCardPreset,
        deleteCustomCardPreset,
      }}
    >
      {children}
    </ServerCardContext.Provider>
  );
};

export function useServerCardConfig(): ServerCardContextValue {
  const ctx = useContext(ServerCardContext);
  if (!ctx) throw new Error('useServerCardConfig must be used inside ServerCardProvider');
  return ctx;
}
