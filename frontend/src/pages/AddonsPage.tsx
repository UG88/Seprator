import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ADDON_CATEGORIES } from '../data/addons';
import { AddonCategory } from '../types/seprator';
import { useAddons } from '../context/AddonsContext';

export const AddonsPage: React.FC = () => {
  const { addons, toggleAddon } = useAddons();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<AddonCategory | 'All'>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return addons.filter((a) => {
      if (selectedCategory !== 'All' && a.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [addons, search, selectedCategory]);

  const enabledCount = useMemo(() => addons.filter((a) => a.enabled).length, [addons]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-seprator-text">
            Modules & Addons
          </h1>
          <p className="font-mono text-xs tabular-nums text-seprator-muted">
            {enabledCount} / {addons.length} enabled
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="seprator-input flex w-full items-center gap-2 sm:w-60">
            <Search className="h-3.5 w-3.5 shrink-0 text-seprator-subtle" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search modules..."
              className="min-w-0 flex-1 bg-transparent text-inherit placeholder:text-seprator-subtle focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedCategory('All')}
          className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
            selectedCategory === 'All'
              ? 'bg-seprator-primary text-white'
              : 'border border-seprator-border bg-seprator-surface text-seprator-muted hover:text-seprator-text'
          }`}
        >
          All ({addons.length})
        </button>
        {ADDON_CATEGORIES.map((cat) => {
          const count = addons.filter((a) => a.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                selectedCategory === cat
                  ? 'bg-seprator-primary text-white'
                  : 'border border-seprator-border bg-seprator-surface text-seprator-muted hover:text-seprator-text'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Dense Practical Module List/Grid */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((addon) => (
          <div
            key={addon.id}
            className={`seprator-glass flex flex-col justify-between p-4 transition-colors ${
              addon.enabled ? 'border-seprator-primary/45' : 'hover:border-white/20'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-seprator-text">{addon.name}</div>
                  <div className="font-mono text-[10px] text-seprator-subtle">{addon.category}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={addon.enabled}
                  aria-label={`Toggle ${addon.name}`}
                  onClick={() => toggleAddon(addon.id)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    addon.enabled ? 'bg-seprator-primary' : 'bg-seprator-surface'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      addon.enabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <p className="mt-2 text-xs text-seprator-muted">{addon.description}</p>
            </div>

            <div className="mt-3 flex items-center justify-end border-t border-white/10 pt-2.5">
              <span className="font-mono text-[10px] text-seprator-subtle">{addon.id}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
