import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_SERVER_CARD_CONFIG, ServerCardConfig } from '../components/ServerCard';

const CARD_CONFIG_KEY = 'seprator:server-card-config:v2';

interface ServerCardContextValue {
  cardConfig: ServerCardConfig;
  setCardConfig: React.Dispatch<React.SetStateAction<ServerCardConfig>>;
  resetCardConfig: () => void;
  saveCardConfig: () => void;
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

  const resetCardConfig = () => setCardConfig(DEFAULT_SERVER_CARD_CONFIG);
  const saveCardConfig = () => {
    try {
      localStorage.setItem(CARD_CONFIG_KEY, JSON.stringify(cardConfig));
    } catch {
      // ignore
    }
  };

  return (
    <ServerCardContext.Provider value={{ cardConfig, setCardConfig, resetCardConfig, saveCardConfig }}>
      {children}
    </ServerCardContext.Provider>
  );
};

export function useServerCardConfig(): ServerCardContextValue {
  const ctx = useContext(ServerCardContext);
  if (!ctx) throw new Error('useServerCardConfig must be used inside ServerCardProvider');
  return ctx;
}
