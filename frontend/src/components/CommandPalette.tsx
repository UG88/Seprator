import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CornerDownLeft,
  LayoutGrid,
  Palette,
  Puzzle,
  Search,
  Server,
  Sparkles,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { useSepratorTheme } from '../context/ThemeContext';
import { useAddons } from '../context/AddonsContext';

interface PaletteAction {
  id: string;
  group: 'Navigation' | 'Themes' | 'Modules';
  label: string;
  subtitle: string;
  badge?: string;
  enabled?: boolean;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const { allPresets, applyPreset, activePresetId } = useSepratorTheme();
  const { addons, toggleAddon } = useAddons();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Lock background scroll while Command Palette is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setQuery('');
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const nav: PaletteAction[] = [
      { id: 'nav-servers', group: 'Navigation', label: 'Dashboard', subtitle: '/', run: () => navigate('/') },
      { id: 'nav-workspace', group: 'Navigation', label: 'Workspace', subtitle: '/workspace', run: () => navigate('/workspace') },
      { id: 'nav-theme', group: 'Navigation', label: 'Theme Studio', subtitle: '/theme', run: () => navigate('/theme') },
      { id: 'nav-editor', group: 'Navigation', label: 'Seprator Studio', subtitle: '/editor', run: () => navigate('/editor') },
      { id: 'nav-addons', group: 'Navigation', label: 'Modules & Addons', subtitle: '/addons', run: () => navigate('/addons') },
    ];
    const styles: PaletteAction[] = allPresets.map((p) => ({
      id: `style-${p.id}`,
      group: 'Themes',
      label: p.name,
      subtitle: `${p.tokens.layoutMode} • ${p.tokens.cardStyle}`,
      badge: activePresetId === p.id ? 'Active' : undefined,
      run: () => applyPreset(p.id),
    }));
    const addonActions: PaletteAction[] = addons.map((a) => ({
      id: `addon-${a.id}`,
      group: 'Modules',
      label: a.name,
      subtitle: `${a.category} • ${a.description}`,
      enabled: a.enabled,
      run: () => toggleAddon(a.id),
    }));
    return [...nav, ...styles, ...addonActions];
  }, [addons, allPresets, activePresetId, applyPreset, navigate, toggleAddon]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 12);
    return actions
      .filter((a) => a.label.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q) || a.group.toLowerCase().includes(q))
      .slice(0, 20);
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].run();
      if (filtered[activeIndex].group !== 'Modules') onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-hidden bg-black/70 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="seprator-glass w-full max-w-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-seprator-border px-4 py-3.5">
          <Search className="h-4 w-4 text-seprator-primary" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, switch theme, or toggle modules..."
            className="flex-1 bg-transparent text-sm text-seprator-text placeholder:text-seprator-subtle focus:outline-none"
          />
          <kbd className="rounded border border-seprator-border px-1.5 py-0.5 font-mono text-[10px] text-seprator-muted">
            ESC
          </kbd>
        </div>

        <div className="seprator-scroll-contain max-h-96 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-seprator-muted">No matching results.</div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    if (item.group !== 'Modules') onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                    isSelected ? 'bg-seprator-primary/20 text-seprator-text' : 'text-seprator-muted hover:bg-seprator-surface'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {item.group === 'Navigation' &&
                      (item.id.includes('workspace') ? (
                        <LayoutGrid className="h-4 w-4 shrink-0 text-seprator-cyan" />
                      ) : item.id.includes('theme') ? (
                        <Palette className="h-4 w-4 shrink-0 text-seprator-primary" />
                      ) : item.id.includes('addons') ? (
                        <Puzzle className="h-4 w-4 shrink-0 text-seprator-cyan" />
                      ) : (
                        <Server className="h-4 w-4 shrink-0 text-seprator-primary" />
                      ))}
                    {item.group === 'Themes' && <Sparkles className="h-4 w-4 shrink-0 text-seprator-primary" />}
                    {item.group === 'Modules' &&
                      (item.enabled ? (
                        <ToggleRight className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <ToggleLeft className="h-4 w-4 shrink-0 text-seprator-subtle" />
                      ))}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-seprator-text">{item.label}</div>
                      <div className="truncate text-[11px] text-seprator-muted">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.badge && (
                      <span className="rounded bg-seprator-primary/20 px-1.5 py-0.5 font-mono text-[10px] text-seprator-primary-hover">
                        {item.badge}
                      </span>
                    )}
                    {item.group === 'Modules' && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                          item.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-seprator-surface text-seprator-subtle'
                        }`}
                      >
                        {item.enabled ? 'ON' : 'OFF'}
                      </span>
                    )}
                    {isSelected && <CornerDownLeft className="h-3.5 w-3.5 text-seprator-subtle" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
