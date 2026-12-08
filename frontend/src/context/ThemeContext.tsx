import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  BUILTIN_THEME_PRESETS,
  DEFAULT_TOKENS,
  hexWithOpacity,
  isLightBackground,
} from '../data/themes';
import { LocaleCode, ThemePreset, ThemeTokens } from '../types/seprator';
import { SUPPORTED_LOCALES } from '../data/i18n';
import { getSessionCache, setSessionCache } from '../api/pterodactyl';

export type PanelTarget = 'pterodactyl_v1' | 'pterodactyl_v2' | 'standalone';

interface ThemeContextValue {
  tokens: ThemeTokens;
  setTokens: React.Dispatch<React.SetStateAction<ThemeTokens>>;
  activePresetId: string;
  allPresets: ThemePreset[];
  customPresets: ThemePreset[];
  applyPreset: (presetId: string) => void;
  saveActiveTheme: () => void;
  saveCustomTheme: (name: string) => void;
  duplicateActiveTheme: (name: string) => void;
  renameCustomTheme: (id: string, name: string) => void;
  deleteCustomTheme: (id: string) => void;
  importThemeJson: (raw: string) => { ok: boolean; error?: string };
  resetTheme: () => void;
  privacyBlur: boolean;
  setPrivacyBlur: (v: boolean) => void;
  noBlur: boolean;
  setNoBlur: (v: boolean) => void;
  animationsOff: boolean;
  setAnimationsOff: (v: boolean) => void;
  locale: LocaleCode;
  setLocale: (loc: LocaleCode) => void;
  panelTarget: PanelTarget;
  siteName: string;
  setSiteName: (name: string) => void;
  logoUrl: string;
  setLogoUrl: (url: string) => void;
  showStudioShortcut: boolean;
  setShowStudioShortcut: (v: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'seprator:theme:v3';
const PRESET_KEY = 'seprator:preset:v3';
const OVERRIDES_KEY = 'seprator:preset-overrides:v1';
const CUSTOM_PRESETS_KEY = 'seprator:custom-presets:v1';
const LOCALE_KEY = 'seprator:locale:v1';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tokens, setTokens] = useState<ThemeTokens>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_TOKENS, ...JSON.parse(saved) } : DEFAULT_TOKENS;
    } catch {
      return DEFAULT_TOKENS;
    }
  });

  const [builtinOverrides, setBuiltinOverrides] = useState<Record<string, ThemeTokens>>(() => {
    try {
      const saved = localStorage.getItem(OVERRIDES_KEY);
      return saved ? (JSON.parse(saved) as Record<string, ThemeTokens>) : {};
    } catch {
      return {};
    }
  });

  const [customPresets, setCustomPresets] = useState<ThemePreset[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_PRESETS_KEY);
      return saved ? (JSON.parse(saved) as ThemePreset[]) : [];
    } catch {
      return [];
    }
  });

  const [activePresetId, setActivePresetId] = useState<string>(
    () => localStorage.getItem(PRESET_KEY) || 'seprator-obsidian'
  );
  const [privacyBlur, setPrivacyBlur] = useState(() => localStorage.getItem('seprator:privacy-blur') === 'true');
  useEffect(() => {
    localStorage.setItem('seprator:privacy-blur', String(privacyBlur));
    document.documentElement.classList.toggle('seprator-privacy-blur', privacyBlur);
  }, [privacyBlur]);
  const [noBlur, setNoBlur] = useState<boolean>(() => localStorage.getItem('seprator:no-blur') === 'true');
  const [animationsOff, setAnimationsOff] = useState<boolean>(
    () => localStorage.getItem('seprator:animations-off') === 'true'
  );
  const [locale, setLocale] = useState<LocaleCode>(
    () => {
      const storedLocale = localStorage.getItem(LOCALE_KEY);
      return SUPPORTED_LOCALES.some((item) => item.code === storedLocale) ? storedLocale as LocaleCode : 'en';
    }
  );
  const [panelTarget, setPanelTarget] = useState<PanelTarget>(
    () => getSessionCache<PanelTarget>('seprator:cache:panel-target') ?? 'standalone'
  );
  const [siteName, setSiteName] = useState<string>(() => localStorage.getItem('seprator:site-name') || 'Seprator');
  const [logoUrl, setLogoUrl] = useState<string>(() => localStorage.getItem('seprator:logo-url') || '');
  const [showStudioShortcut, setShowStudioShortcut] = useState<boolean>(
    () => localStorage.getItem('seprator:show-studio-shortcut') === 'true'
  );

  const allPresets = useMemo(() => {
    const builtins = BUILTIN_THEME_PRESETS.map((p) =>
      builtinOverrides[p.id] ? { ...p, tokens: { ...DEFAULT_TOKENS, ...builtinOverrides[p.id] } } : p
    );
    return [...builtins, ...customPresets];
  }, [builtinOverrides, customPresets]);

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      fetch('/api/seprator/compat/detect').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/seprator/theme').then((r) => (r.ok ? r.json() : null)),
    ]).then(([detectRes, themeRes]) => {
      if (!mounted) return;
      if (detectRes.status === 'fulfilled' && detectRes.value?.target) {
        const t = detectRes.value.target;
        if (t === 'pterodactyl_v1' || t === 'pterodactyl_v2') {
          setPanelTarget(t);
          setSessionCache('seprator:cache:panel-target', t);
        }
      }
      if (themeRes.status === 'fulfilled' && themeRes.value) {
        const data = themeRes.value;
        const loadedName = data.site?.title || data.site?.name;
        if (loadedName && typeof loadedName === 'string') {
          setSiteName(loadedName);
          try { localStorage.setItem('seprator:site-name', loadedName); } catch {}
        }
        if (data.site?.logo_url && typeof data.site.logo_url === 'string') {
          setLogoUrl(data.site.logo_url);
          try { localStorage.setItem('seprator:logo-url', data.site.logo_url); } catch {}
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; tokens?: Partial<ThemeTokens> } | null;
      if (data?.type === 'seprator:apply-tokens' && data.tokens) {
        setTokens((prev) => ({ ...prev, ...data.tokens }));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const isLight = isLightBackground(tokens.background);
    const border = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.09)';

    root.setAttribute('data-card-style', tokens.cardStyle);
    root.setAttribute('data-density', tokens.controlDensity);
    root.style.setProperty('--seprator-primary', tokens.primary);
    root.style.setProperty('--seprator-primary-hover', tokens.primaryHover);
    root.style.setProperty('--seprator-accent-cyan', tokens.accentCyan);
    root.style.setProperty('--seprator-background', tokens.background);
    root.style.setProperty('--seprator-sidebar', hexWithOpacity(tokens.sidebar, tokens.navbarOpacity));
    root.style.setProperty('--seprator-navbar-bg', hexWithOpacity(tokens.card, tokens.navbarOpacity));
    root.style.setProperty('--seprator-navbar-blur', `${tokens.navbarBlurPx}px`);
    root.style.setProperty('--seprator-card', hexWithOpacity(tokens.card, tokens.glassOpacity));
    root.style.setProperty('--seprator-card-solid', tokens.card);
    root.style.setProperty('--seprator-surface', hexWithOpacity(tokens.surface, Math.min(96, tokens.glassOpacity + 8)));
    root.style.setProperty('--seprator-border-default', border);
    root.style.setProperty('--seprator-text-primary', tokens.textPrimary);
    root.style.setProperty('--seprator-text-muted', tokens.textMuted);
    root.style.setProperty('--seprator-text-subtle', tokens.textSubtle);
    root.style.setProperty('--seprator-radius', `${tokens.radiusPx}px`);
    root.style.setProperty('--seprator-blur', `${tokens.blurPx}px`);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
    } catch {
      // ignore storage quota errors
    }

    fetch('/api/seprator/theme', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        primary: tokens.primary,
        background: tokens.background,
        card: tokens.card,
        surface: tokens.surface,
        text_primary: tokens.textPrimary,
        text_muted: tokens.textMuted,
        radius_px: tokens.radiusPx,
        blur_px: tokens.blurPx,
      }),
    }).catch(() => {});
  }, [tokens]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      // ignore
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(OVERRIDES_KEY, JSON.stringify(builtinOverrides));
    } catch {
      // ignore
    }
  }, [builtinOverrides]);

  useEffect(() => {
    document.documentElement.classList.toggle('seprator-no-blur', noBlur);
    localStorage.setItem('seprator:no-blur', String(noBlur));
  }, [noBlur]);

  useEffect(() => {
    document.documentElement.classList.toggle('seprator-animations-off', animationsOff);
    localStorage.setItem('seprator:animations-off', String(animationsOff));
  }, [animationsOff]);

  useEffect(() => {
    localStorage.setItem(LOCALE_KEY, locale);
    const meta = SUPPORTED_LOCALES.find((l) => l.code === locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = meta?.rtl ? 'rtl' : 'ltr';
  }, [locale]);

  useEffect(() => {
    localStorage.setItem('seprator:site-name', siteName);
    document.title = `${siteName} — Server Panel`;
  }, [siteName]);

  useEffect(() => {
    localStorage.setItem('seprator:logo-url', logoUrl);
  }, [logoUrl]);

  useEffect(() => {
    localStorage.setItem('seprator:show-studio-shortcut', String(showStudioShortcut));
  }, [showStudioShortcut]);

  const applyPreset = (presetId: string) => {
    const found = allPresets.find((p) => p.id === presetId);
    if (found) {
      setTokens({ ...DEFAULT_TOKENS, ...found.tokens });
      setActivePresetId(found.id);
      localStorage.setItem(PRESET_KEY, found.id);
      if (found.recommendedServerCardLayout) {
        window.dispatchEvent(
          new CustomEvent('seprator:apply-card-layout', { detail: found.recommendedServerCardLayout })
        );
      }
    }
  };

  const saveActiveTheme = () => {
    const isCustom = customPresets.some((p) => p.id === activePresetId);
    if (isCustom) {
      setCustomPresets((prev) =>
        prev.map((p) => (p.id === activePresetId ? { ...p, tokens: { ...tokens } } : p))
      );
    } else {
      setBuiltinOverrides((prev) => ({ ...prev, [activePresetId]: { ...tokens } }));
    }
    fetch('/api/seprator/theme', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        primary: tokens.primary,
        background: tokens.background,
        card: tokens.card,
        surface: tokens.surface,
        text_primary: tokens.textPrimary,
        text_muted: tokens.textMuted,
        radius_px: tokens.radiusPx,
        blur_px: tokens.blurPx,
        site: {
          title: siteName.trim() || 'Seprator',
          name: siteName.trim() || 'Seprator',
          logo_url: logoUrl.trim() || null,
        },
      }),
    }).catch(() => {});
  };

  const saveCustomTheme = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = `custom-${Date.now()}`;
    const next: ThemePreset = { id, name: trimmed, isCustom: true, tokens: { ...tokens } };
    setCustomPresets((prev) => [...prev, next]);
    setActivePresetId(id);
    localStorage.setItem(PRESET_KEY, id);
  };

  const duplicateActiveTheme = (name: string) => {
    const base = allPresets.find((p) => p.id === activePresetId);
    saveCustomTheme(name.trim() || `${base?.name ?? 'Custom'} Copy`);
  };

  const renameCustomTheme = (id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCustomPresets((prev) => prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p)));
  };

  const deleteCustomTheme = (id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
    if (activePresetId === id) {
      applyPreset('seprator-obsidian');
    }
  };

  const importThemeJson = (raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw);
      const importedTokens: ThemeTokens = parsed.tokens
        ? { ...DEFAULT_TOKENS, ...parsed.tokens }
        : { ...DEFAULT_TOKENS, ...parsed };
      setTokens(importedTokens);
      if (parsed.name && typeof parsed.name === 'string') {
        const id = `custom-${Date.now()}`;
        setCustomPresets((prev) => [...prev, { id, name: `${parsed.name} (Imported)`, isCustom: true, tokens: importedTokens }]);
        setActivePresetId(id);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Invalid JSON format' };
    }
  };

  const resetTheme = () => {
    setBuiltinOverrides((prev) => {
      const copy = { ...prev };
      delete copy[activePresetId];
      return copy;
    });
    const base = BUILTIN_THEME_PRESETS.find((p) => p.id === activePresetId);
    if (base) {
      setTokens(base.tokens);
    } else {
      setTokens(DEFAULT_TOKENS);
      setActivePresetId('seprator-obsidian');
      localStorage.setItem(PRESET_KEY, 'seprator-obsidian');
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        tokens,
        setTokens,
        activePresetId,
        allPresets,
        customPresets,
        applyPreset,
        saveActiveTheme,
        saveCustomTheme,
        duplicateActiveTheme,
        renameCustomTheme,
        deleteCustomTheme,
        importThemeJson,
        resetTheme,
        privacyBlur, setPrivacyBlur,
        noBlur,
        setNoBlur,
        animationsOff,
        setAnimationsOff,
        locale,
        setLocale,
        panelTarget,
        siteName,
        setSiteName,
        logoUrl,
        setLogoUrl,
        showStudioShortcut,
        setShowStudioShortcut,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useSepratorTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useSepratorTheme must be used inside ThemeProvider');
  return ctx;
}
