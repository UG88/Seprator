import { NativeAddonOptions } from '../components/NativeAddonOptions';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Search, Settings2, ShieldAlert, X } from 'lucide-react';
import { ADDON_CATEGORIES } from '../data/addons';
import { AddonCategory, AddonEntry, ServerItem } from '../types/seprator';
import { RECOMMENDED_STACKS, useAddons } from '../context/AddonsContext';
import { getClientOverview, mapPanelServer } from '../api/pterodactyl';
import { detectGameFamily } from '../data/gameFamily';
import { SepratorSelect } from '../components/SepratorSelect';

export const AddonsPage: React.FC = () => {
  const { addons, toggleAddon, saveAddonConfig, error, clearError, applyStack } = useAddons();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<AddonCategory | 'All'>('All');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eggIds, setEggIds] = useState('');
  const [nestIds, setNestIds] = useState('');
  const [configText, setConfigText] = useState('{}');
  const [savingConfig, setSavingConfig] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [configError, setConfigError] = useState('');
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [serverId, setServerId] = useState('');
  const [serverAddons, setServerAddons] = useState<AddonEntry[]>([]);
  const [pageError, setPageError] = useState('');
  const [adminStatus, setAdminStatus] = useState<'checking' | 'allowed' | 'denied'>(() =>
    typeof window !== 'undefined' && window.__SEPRATOR_ASSET_BASE__ ? 'checking' : 'allowed'
  );
  const addonsRef = useRef(addons);
  addonsRef.current = addons;
  const selectedServer = servers.find((server) => server.id === serverId);
  const selectedFamily = selectedServer ? detectGameFamily(selectedServer.nest, selectedServer.egg) : null;
  const activeAddons = serverId ? serverAddons : addons;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.__SEPRATOR_ASSET_BASE__) return;
    let active = true;
    fetch('/api/client/account', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        const isAdmin = Boolean(json?.attributes?.admin);
        setAdminStatus(isAdmin ? 'allowed' : 'denied');
      })
      .catch(() => {
        if (active) setAdminStatus('denied');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!editingId) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [editingId]);

  useEffect(() => {
    let active = true;
    setPageError('');
    if (!serverId) {
      setServerAddons([]);
      return;
    }
    fetch(`/api/seprator/servers/${encodeURIComponent(serverId)}/addons`, { credentials: 'include', headers: { Accept: 'application/json' } })
      .then(async (response) => { if (!response.ok) throw new Error(`Could not load server addon settings (HTTP ${response.status})`); return response.json(); })
      .then((items: Array<Record<string, unknown>>) => {
        if (!active) return;
        const baseById = new Map(addonsRef.current.map((addon) => [addon.id, addon]));
        setServerAddons(items.map((item) => {
          const base = baseById.get(String(item.id));
          return { ...base, id: String(item.id), name: String(item.name ?? base?.name ?? item.id), category: (base?.category ?? 'Management') as AddonCategory, description: String(item.description ?? base?.description ?? ''), enabled: Boolean(item.enabled), config: (item.config && typeof item.config === 'object' ? item.config : {}) as Record<string, unknown>, game_targets: Array.isArray(item.game_targets) ? item.game_targets as string[] : base?.game_targets ?? [], egg_targets: Array.isArray(item.egg_targets) ? item.egg_targets as string[] : base?.egg_targets ?? [], v1Compat: base?.v1Compat ?? true, v2Compat: base?.v2Compat ?? true };
        }));
      }).catch((cause: unknown) => { if (active) setPageError(cause instanceof Error ? cause.message : 'Could not load server addon settings.'); });
    return () => { active = false; };
  }, [serverId]);

  useEffect(() => {
    let active = true;
    void getClientOverview(false).then((overview) => {
      if (!active || !overview) return;
      const mapped = overview.entries.map((entry) => mapPanelServer(entry, overview.resourcesById));
      setServers(mapped);
      setServerId((current) => mapped.some((server) => server.id === current) ? current : '');
    });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeAddons.filter((a) => {
      if (selectedCategory !== 'All' && a.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [activeAddons, search, selectedCategory]);

  const enabledCount = useMemo(() => activeAddons.filter((a) => a.enabled).length, [activeAddons]);

  const toggleCurrent = async (addonId: string) => {
    if (!serverId) { toggleAddon(addonId); return; }
    const current = serverAddons.find((addon) => addon.id === addonId);
    if (!current) return;
    setPageError('');
    try {
      const response = await fetch(`/api/seprator/servers/${encodeURIComponent(serverId)}/addons/${encodeURIComponent(addonId)}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !current.enabled, config: current.config ?? {} }) });
      if (!response.ok) throw new Error(`Addon update failed (HTTP ${response.status})`);
      const result = await response.json();
      setServerAddons((prev) => prev.map((addon) => addon.id === addonId ? { ...addon, enabled: Boolean(result.enabled), config: result.config ?? addon.config } : addon));
    } catch (cause) { setPageError(cause instanceof Error ? cause.message : 'Could not update addon.'); }
  };

  const saveCurrentOptions = async (addonId: string, config: Record<string, unknown>) => {
    if (!serverId) return saveAddonConfig(addonId, config);
    const current = serverAddons.find((addon) => addon.id === addonId);
    if (!current) return false;
    try {
      const response = await fetch(`/api/seprator/servers/${encodeURIComponent(serverId)}/addons/${encodeURIComponent(addonId)}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: current.enabled, config }) });
      if (!response.ok) throw new Error(`Addon settings failed (HTTP ${response.status})`);
      const result = await response.json();
      setServerAddons((prev) => prev.map((addon) => addon.id === addonId ? { ...addon, config: result.config ?? config } : addon));
      setPageError(''); return true;
    } catch (cause) { setPageError(cause instanceof Error ? cause.message : 'Could not save addon settings.'); return false; }
  };

  const applyCurrentStack = async (stackId: string) => {
    if (!serverId) { applyStack(stackId); return; }
    const stack = RECOMMENDED_STACKS.find((item) => item.id === stackId);
    if (!stack) return;
    const ids = stack.addonIds.filter((id) => serverAddons.some((addon) => addon.id === id && !addon.enabled));
    setPageError('');
    const results = await Promise.allSettled(ids.map(async (id) => {
      const addon = serverAddons.find((item) => item.id === id)!;
      const response = await fetch(`/api/seprator/servers/${encodeURIComponent(serverId)}/addons/${encodeURIComponent(id)}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true, config: addon.config ?? {} }) });
      if (!response.ok) throw new Error(`Could not enable ${addon.name}`);
      return await response.json();
    }));
    const saved = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
    if (saved.length) setServerAddons((prev) => prev.map((addon) => { const result = saved.find((item) => item.id === addon.id); return result ? { ...addon, enabled: true, config: result.config ?? addon.config } : addon; }));
    if (results.some((result) => result.status === 'rejected')) setPageError('Some addons in this setup could not be enabled.');
  };

  const openOptions = (addon: AddonEntry) => {
    const config = { ...(addon.config ?? {}) };
    const scope = config.server_compatibility as { egg_ids?: unknown[]; nest_ids?: unknown[] } | undefined;
    setEggIds(Array.isArray(scope?.egg_ids) ? scope.egg_ids.join(', ') : '');
    setNestIds(Array.isArray(scope?.nest_ids) ? scope.nest_ids.join(', ') : '');
    if (!serverId) delete config.server_compatibility;
    setConfigText(JSON.stringify(config, null, 2));
    setEditingId(addon.id);
    setConfigError('');
    setSavedNotice(false);
    setPageError('');
    clearError();
  };

  const saveOptions = async () => {
    if (!editingId) return;
    setConfigError('');
    try {
      const config = JSON.parse(configText);
      if (!config || Array.isArray(config) || typeof config !== 'object') throw new Error('Configuration must be a JSON object.');
      if (!serverId) {
        if ('server_compatibility' in config) throw new Error('Enter compatibility restrictions in the egg and nest fields.');
        const eggs = eggIds.split(/[\s,]+/).filter(Boolean);
        const nests = nestIds.split(/[\s,]+/).filter(Boolean);
        if (eggs.length || nests.length) config.server_compatibility = { egg_ids: eggs, nest_ids: nests };
      }
      setSavingConfig(true);
      const saved = await saveCurrentOptions(editingId, config);
      setSavedNotice(saved);
    } catch (cause) {
      setConfigError(cause instanceof Error ? cause.message : 'Invalid addon configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  if (adminStatus === 'checking') {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="seprator-glass h-20 p-5" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="seprator-glass h-36 p-4" />
          ))}
        </div>
      </div>
    );
  }

  if (adminStatus === 'denied') {
    return (
      <div className="seprator-glass mx-auto max-w-lg space-y-3 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="font-display text-lg font-bold text-seprator-text">Admin Access Required</h1>
        <p className="text-xs text-seprator-muted">
          Only panel administrators can manage and customize Modules &amp; Addons settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-seprator-text">
            Modules & Addons
          </h1>
          <p className="font-mono text-xs tabular-nums text-seprator-muted">
            {enabledCount} / {activeAddons.length} enabled{serverId ? ' on this server' : ' globally'} · settings are stored by the Seprator API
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

      {(pageError || error) && <div role="alert" className="flex items-center justify-between rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"><span>{pageError || error}</span><button type="button" onClick={() => { setPageError(''); clearError(); }} aria-label="Dismiss error"><X className="h-4 w-4" /></button></div>}

      <section className="seprator-glass flex flex-wrap items-center gap-3 p-3">
        <div className="min-w-48 flex-1"><h2 className="text-sm font-semibold text-seprator-text">Game compatibility</h2><p className="text-xs text-seprator-muted">Select a server to filter out game addons for other eggs and nests.</p></div>
        <SepratorSelect
          ariaLabel="Filter addons by server egg"
          value={serverId}
          onChange={setServerId}
          className="min-w-56"
          options={[
            { value: '', label: 'All servers and generic addons' },
            ...servers.map((server) => ({
              value: server.id,
              label: `${server.name} · ${server.nest} / ${server.egg}`,
            })),
          ]}
        />
        {serverId && <span className="rounded-full border border-seprator-border px-2.5 py-1 text-[10px] text-seprator-muted">{selectedFamily ? `${selectedFamily} egg` : 'Egg identity unknown'}</span>}
      </section>

      <section className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-3">
        <div><h2 className="text-sm font-semibold text-seprator-text">Recommended setups</h2><p className="text-xs text-seprator-muted">{serverId ? 'Enable compatible addons for this server only.' : 'Enable a group of related addons globally.'}</p></div>
        <div className="flex flex-wrap gap-2">{RECOMMENDED_STACKS.map((stack) => <button key={stack.id} type="button" title={stack.tagline} onClick={() => void applyCurrentStack(stack.id)} className="rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs font-medium text-seprator-text hover:border-seprator-primary">{stack.name}</button>)}</div>
      </section>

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
          All ({activeAddons.length})
        </button>
        {ADDON_CATEGORIES.map((cat) => {
          const count = activeAddons.filter((a) => a.category === cat).length;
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
                  onClick={() => void toggleCurrent(addon.id)}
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
              <p className="mt-2 text-[10px] text-seprator-subtle">{addon.egg_targets?.length ? `Egg support: ${addon.egg_targets.join(', ')}` : addon.game_targets?.length ? `Game support: ${addon.game_targets.join(', ')}` : 'Panel wide · all eggs'}</p>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
              <span className="font-mono text-[10px] text-seprator-subtle">{addon.id}</span>
              <button type="button" onClick={() => openOptions(addon)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"><Settings2 className="h-3.5 w-3.5" />Options</button>
            </div>
          </div>
        ))}
      </div>

      {editingId &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditingId(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="addon-options-title" className="seprator-glass seprator-scroll-contain max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl space-y-4 overflow-y-auto p-5">
              <header className="flex items-start justify-between gap-3"><div><h2 id="addon-options-title" className="text-lg font-semibold text-seprator-text">{activeAddons.find((a) => a.id === editingId)?.name ?? addons.find((a) => a.id === editingId)?.name} options</h2><p className="mt-1 text-xs text-seprator-muted">{serverId ? 'Settings apply to this server.' : 'Settings apply across eligible servers.'}</p></div><button type="button" onClick={() => setEditingId(null)} aria-label="Close options"><X className="h-5 w-5 text-seprator-muted" /></button></header>
              {!serverId && <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-seprator-text">Server compatibility</legend>
                <p className="text-xs text-seprator-muted">Enter comma-separated panel IDs or UUIDs. Leave a field empty to allow any ID. A server must match each configured list.</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-xs">Allowed egg IDs<input className="seprator-input mt-1 w-full" value={eggIds} onChange={(e) => { setEggIds(e.target.value); setSavedNotice(false); }} /></label>
                  <label className="text-xs">Allowed nest IDs<input className="seprator-input mt-1 w-full" value={nestIds} onChange={(e) => { setNestIds(e.target.value); setSavedNotice(false); }} /></label>
                </div>
              </fieldset>}
              {!serverId && <NativeAddonOptions key={editingId} addon={editingId} draft={configText} change={text => { setConfigText(text); setSavedNotice(false); }} />}
              <details open={serverId !== '' || !['subdomain-manager', 'minecraft-mod-installer', 'minecraft-plugin-installer', 'console-log-upload', 'server-splitter'].includes(editingId)}><summary className="mb-2 cursor-pointer text-xs text-seprator-muted">Configuration JSON</summary>
              <textarea aria-label="Addon configuration JSON" value={configText} onChange={(e) => { setConfigText(e.target.value); setSavedNotice(false); }} spellCheck={false} className="seprator-input min-h-64 w-full resize-y font-mono text-xs" /></details>
              {(configError || pageError || error) && <p role="alert" className="text-xs text-rose-300">{configError || pageError || error}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-muted">Close</button><button type="button" disabled={savingConfig} onClick={saveOptions} className="inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{savedNotice && <Check className="h-3.5 w-3.5" />}{savingConfig ? 'Saving…' : savedNotice ? 'Saved' : 'Save options'}</button></div>
            </section>
          </div>,
          document.body
        )}
    </div>
  );
};
