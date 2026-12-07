import React, { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { SAMPLE_SERVERS } from '../data/servers';
import { ServerItem, ServerStatus } from '../types/seprator';
import { PteroResources, getClientOverview, getServerResources, getSessionCache, setSessionCache } from '../api/pterodactyl';
import { SepratorSelect } from '../components/SepratorSelect';
import {
  BarHeightOption,
  BarRadiusOption,
  BarStyleOption,
  CardBorderStyle,
  CardBorderWidth,
  CardRadiusOption,
  GridColumnsOption,
  GridGapOption,
  MetricDisplayFormat,
  OpenBehaviorOption,
  PowerButtonSize,
  PowerButtonStyle,
  ServerCard,
  ServerCardConfig,
  ServerCardLayout,
} from '../components/ServerCard';
import { useServerCardConfig } from '../context/ServerCardContext';

type SortField = 'name' | 'cpu' | 'memory' | 'status';
type EditorTab = 'presets' | 'layout' | 'buttons' | 'borders-bars' | 'fields';

const GRID_COL_CLASSES: Record<GridColumnsOption, string> = {
  auto: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3',
  '1': 'grid-cols-1',
  '2': 'grid-cols-1 md:grid-cols-2',
  '3': 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
  '4': 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
};

const GRID_GAP_CLASSES: Record<GridGapOption, string> = {
  tight: 'gap-2.5',
  normal: 'gap-4',
  relaxed: 'gap-6',
};

export const DashboardPage: React.FC = () => {
  const isDeployedPanel = typeof window !== 'undefined' && Boolean(window.__SEPRATOR_ASSET_BASE__);
  const initialCachedServers = isDeployedPanel
    ? getSessionCache<ServerItem[]>('seprator:cache:servers')
    : null;
  const [servers, setServers] = useState<ServerItem[]>(
    isDeployedPanel ? (initialCachedServers ?? []) : SAMPLE_SERVERS
  );
  const [loading, setLoading] = useState(isDeployedPanel && !initialCachedServers);
  const [isLivePanel, setIsLivePanel] = useState(isDeployedPanel);

  useEffect(() => {
    let mounted = true;
    let pollId: number | undefined;

    const mapEntry = (
      entry: Record<string, unknown>,
      idx: number,
      liveResources?: Record<string, PteroResources>
    ): ServerItem => {
      const attr = (entry.attributes ?? {}) as Record<string, unknown>;
      const limits = (attr.limits ?? {}) as Record<string, number>;
      const rel = (attr.relationships ?? {}) as Record<string, unknown>;
      const allocData = ((rel.allocations as Record<string, unknown> | undefined)?.data ?? []) as Array<{
        attributes?: { ip?: string; ip_alias?: string; port?: number; is_default?: boolean };
      }>;
      const primaryAlloc = allocData.find((a) => a.attributes?.is_default) ?? allocData[0];
      const ip = primaryAlloc?.attributes?.ip_alias || primaryAlloc?.attributes?.ip || '0.0.0.0';
      const port = primaryAlloc?.attributes?.port ?? 25565;
      const statusRaw = String(attr.status ?? '');
      const baseStatus: ServerStatus =
        statusRaw === 'installing'
          ? 'installing'
          : attr.is_suspended
            ? 'offline'
            : 'running';

      const id = String(attr.identifier ?? `srv-${idx}`);
      const res = liveResources?.[id] ?? getSessionCache<PteroResources>(`seprator:cache:res:${id}`);
      const resolvedStatus: ServerStatus = res
        ? res.current_state === 'running'
          ? 'running'
          : res.current_state === 'starting'
            ? 'starting'
            : baseStatus === 'installing'
              ? 'installing'
              : 'offline'
        : baseStatus;

      return {
        id,
        uuid: String(attr.uuid ?? ''),
        name: String(attr.name ?? 'Server'),
        node: String(attr.node ?? 'node-01'),
        allocation: `${ip}:${port}`,
        egg: String((attr.invocation as string | undefined)?.split(' ')[0] || 'Container'),
        nest: 'Pterodactyl',
        bannerGradient: 'from-indigo-500/25 via-cyan-500/10 to-transparent',
        status: resolvedStatus,
        cpuPercent: res ? Math.round(res.resources.cpu_absolute * 10) / 10 : 0,
        cpuLimit: limits.cpu ?? 0,
        memoryMb: res ? Math.round(res.resources.memory_bytes / 1048576) : 0,
        memoryLimitMb: limits.memory ?? 0,
        diskMb: res ? Math.round(res.resources.disk_bytes / 1048576) : 0,
        diskLimitMb: limits.disk ?? 0,
      };
    };

    const applyResourceMap = (byId: Map<string, PteroResources>) => {
      if (byId.size === 0 || !mounted) return;
      setServers((prev) => {
        const next = prev.map((srv) => {
          const r = byId.get(srv.id);
          if (!r) return srv;
          const stRaw = r.current_state;
          const nextStatus: ServerStatus =
            stRaw === 'running'
              ? 'running'
              : stRaw === 'starting'
                ? 'starting'
                : srv.status === 'installing'
                  ? 'installing'
                  : 'offline';
          return {
            ...srv,
            status: nextStatus,
            cpuPercent: Math.round(r.resources.cpu_absolute * 10) / 10,
            memoryMb: Math.round(r.resources.memory_bytes / 1048576),
            diskMb: Math.round(r.resources.disk_bytes / 1048576),
          };
        });
        setSessionCache('seprator:cache:servers', next);
        return next;
      });
    };

    const loadInitial = async () => {
      try {
        const overview = await getClientOverview();
        if (!mounted) return;
        let mapped: ServerItem[] | null = null;
        let usedOverview = false;

        if (overview) {
          usedOverview = true;
          mapped = overview.entries.map((entry, idx) => mapEntry(entry, idx, overview.resourcesById));
        } else {
          const r = await fetch('/api/client', {
            credentials: 'include',
            headers: { Accept: 'application/json' },
          });
          const json = r.ok ? await r.json() : null;
          if (!mounted || !json || !Array.isArray(json.data)) {
            if (mounted) setLoading(false);
            return;
          }
          mapped = json.data.map((entry: Record<string, unknown>, idx: number) => mapEntry(entry, idx));
        }

        if (!mounted || !mapped) return;
        setServers(mapped);
        setSessionCache('seprator:cache:servers', mapped);
        setIsLivePanel(true);
        setLoading(false);

        const refreshResources = async () => {
          if (usedOverview) {
            const ov = await getClientOverview();
            if (ov && mounted) {
              applyResourceMap(new Map(Object.entries(ov.resourcesById)));
              return;
            }
          }
          const results = await Promise.allSettled(
            mapped!.map(async (srv) => ({ id: srv.id, res: await getServerResources(srv.id) }))
          );
          const byId = new Map<string, PteroResources>();
          for (const res of results) {
            if (res.status === 'fulfilled') byId.set(res.value.id, res.value.res);
          }
          applyResourceMap(byId);
        };

        if (!usedOverview) {
          void refreshResources();
        }
        pollId = window.setInterval(refreshResources, 3000);
      } catch {
        if (mounted) setLoading(false);
      }
    };

    void loadInitial();
    return () => {
      mounted = false;
      if (pollId !== undefined) window.clearInterval(pollId);
    };
  }, []);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ServerStatus | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortField>('name');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editMode, setEditMode] = useState(false);
  const [activeTab, setActiveTab] = useState<EditorTab>('layout');
  const [savedNotice, setSavedNotice] = useState(false);

  const {
    cardConfig: config,
    setCardConfig: setConfig,
    resetCardConfig,
    saveCardConfig,
    allCardPresets,
    applyCardPreset,
    saveCustomCardPreset,
    deleteCustomCardPreset,
  } = useServerCardConfig();
  const [newPresetName, setNewPresetName] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = servers.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.node.toLowerCase().includes(q) ||
        s.allocation.toLowerCase().includes(q) ||
        (s.alias && s.alias.toLowerCase().includes(q)) ||
        s.egg.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'cpu') return b.cpuPercent - a.cpuPercent;
      if (sortBy === 'memory') return b.memoryMb - a.memoryMb;
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      return a.name.localeCompare(b.name);
    });
  }, [servers, query, statusFilter, sortBy]);

  const copyAddress = (id: string, addr: string) => {
    navigator.clipboard?.writeText(addr);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  const sendPower = (id: string, action: 'start' | 'restart' | 'stop' | 'kill') => {
    if (isLivePanel) {
      const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
      const xsrf = match ? decodeURIComponent(match[1]) : '';
      fetch(`/api/client/servers/${encodeURIComponent(id)}/power`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
        },
        body: JSON.stringify({ signal: action }),
      }).catch(() => {});
    }
    setServers((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (action === 'stop' || action === 'kill') {
          return { ...s, status: 'offline', cpuPercent: 0, memoryMb: 0 };
        }
        if (action === 'restart') {
          return { ...s, status: 'starting', cpuPercent: Math.max(18, s.cpuPercent) };
        }
        return {
          ...s,
          status: 'running',
          cpuPercent: s.cpuPercent || 24,
          memoryMb: s.memoryMb || Math.round(s.memoryLimitMb * 0.35),
        };
      })
    );
  };

  const handleSave = () => {
    saveCardConfig();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const gridClass =
    config.cardLayout === 'compact-row'
      ? `grid grid-cols-1 ${GRID_GAP_CLASSES[config.gridGap]}`
      : `grid ${GRID_COL_CLASSES[config.gridColumns]} ${GRID_GAP_CLASSES[config.gridGap]}`;

  return (
    <div className="space-y-5">
      {/* Header & Fleet Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-seprator-text">Dashboard</h1>
          <p className="font-mono text-xs tabular-nums text-seprator-muted">
            {filtered.length} of {servers.length} servers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="seprator-input flex w-full items-center gap-2 sm:w-56">
            <Search className="h-3.5 w-3.5 shrink-0 text-seprator-subtle" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter name, IP, node, egg..."
              className="min-w-0 flex-1 bg-transparent text-inherit placeholder:text-seprator-subtle focus:outline-none"
            />
          </div>

          <SepratorSelect
            ariaLabel="Card Style"
            value={config.cardLayout}
            onChange={(v) => setConfig((c) => ({ ...c, cardLayout: v as ServerCardLayout }))}
            className="w-full sm:w-40"
            options={[
              { value: 'banner-split', label: 'Banner Split' },
              { value: 'telemetry-pro', label: 'Telemetry Pro' },
              { value: 'compact-row', label: 'Compact Row' },
              { value: 'console-tail', label: 'Console Tail' },
              { value: 'minimal-glass', label: 'Minimal Glass' },
              { value: 'side-rail', label: 'Side Rail' },
            ]}
          />

          <SepratorSelect
            ariaLabel="Filter Status"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as ServerStatus | 'all')}
            className="min-w-0 flex-1 sm:w-32 sm:flex-initial"
            options={[
              { value: 'all', label: 'All Status' },
              { value: 'running', label: 'Online', swatchColor: '#34d399' },
              { value: 'starting', label: 'Starting', swatchColor: '#fbbf24' },
              { value: 'offline', label: 'Offline', swatchColor: '#fb7185' },
            ]}
          />

          <SepratorSelect
            ariaLabel="Sort Servers"
            value={sortBy}
            onChange={(v) => setSortBy(v as SortField)}
            className="min-w-0 flex-1 sm:w-32 sm:flex-initial"
            options={[
              { value: 'name', label: 'Sort: Name' },
              { value: 'cpu', label: 'Sort: CPU' },
              { value: 'memory', label: 'Sort: RAM' },
              { value: 'status', label: 'Sort: Status' },
            ]}
          />

          <button
            type="button"
            onClick={() => setEditMode((e) => !e)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              editMode
                ? 'bg-seprator-primary text-white shadow-[0_0_14px_var(--seprator-primary)]'
                : 'border border-seprator-border bg-seprator-surface text-seprator-text hover:border-seprator-primary'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{editMode ? 'Exit Edit Mode' : 'Edit Mode'}</span>
          </button>
        </div>
      </div>

      {/* Live Docked Tabbed Editor Panel (non-blocking above cards) */}
      {editMode && (
        <section
          aria-label="Live Server Card Editor"
          className="seprator-glass space-y-4 border-seprator-primary/40 p-4"
        >
          <div className="flex flex-col gap-3 border-b border-seprator-border pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['presets', 'Presets'],
                  ['layout', 'Layout'],
                  ['buttons', 'Buttons'],
                  ['borders-bars', 'Borders & Bars'],
                  ['fields', 'Fields'],
                ] as [EditorTab, string][]
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === tab
                      ? 'bg-seprator-primary text-white'
                      : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetCardConfig}
                className="flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs text-seprator-text hover:border-seprator-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
              >
                {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                {savedNotice ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>

          {activeTab === 'presets' && (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {allCardPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => applyCardPreset(preset.id)}
                      className="min-w-0 flex-1 text-left font-medium text-seprator-text hover:text-seprator-primary-hover"
                    >
                      <div className="truncate">{preset.name}</div>
                      <div className="truncate font-mono text-[10px] text-seprator-muted">
                        {preset.config.cardLayout} • {preset.config.powerStyle}
                      </div>
                    </button>
                    {preset.isCustom && (
                      <button
                        type="button"
                        aria-label={`Delete ${preset.name}`}
                        onClick={() => deleteCustomCardPreset(preset.id)}
                        className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-seprator-border pt-3">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Custom preset name..."
                  className="seprator-input w-56 text-xs"
                />
                <button
                  type="button"
                  disabled={!newPresetName.trim()}
                  onClick={() => {
                    saveCustomCardPreset(newPresetName);
                    setNewPresetName('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" /> Save Custom Preset
                </button>
              </div>
            </div>
          )}

          {activeTab === 'layout' && (
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <div className="mb-2 text-xs font-semibold text-seprator-text">Card Layout</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['banner-split', 'Banner Split'],
                      ['telemetry-pro', 'Telemetry Pro'],
                      ['compact-row', 'Compact Row'],
                      ['console-tail', 'Console Tail'],
                      ['minimal-glass', 'Minimal Glass'],
                      ['side-rail', 'Side Rail'],
                    ] as [ServerCardLayout, string][]
                  ).map(([id, label]) => (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        config.cardLayout === id
                          ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                          : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-card-layout"
                        className="seprator-radio"
                        checked={config.cardLayout === id}
                        onChange={() => setConfig((c) => ({ ...c, cardLayout: id }))}
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-seprator-text">Grid Columns</div>
                  <SepratorSelect
                    ariaLabel="Grid Columns"
                    value={config.gridColumns}
                    onChange={(v) => setConfig((c) => ({ ...c, gridColumns: v as GridColumnsOption }))}
                    className="w-full"
                    options={[
                      { value: 'auto', label: 'Auto' },
                      { value: '1', label: '1 Column' },
                      { value: '2', label: '2 Columns' },
                      { value: '3', label: '3 Columns' },
                      { value: '4', label: '4 Columns' },
                    ]}
                  />
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-seprator-text">Grid Spacing</div>
                  <SepratorSelect
                    ariaLabel="Grid Spacing"
                    value={config.gridGap}
                    onChange={(v) => setConfig((c) => ({ ...c, gridGap: v as GridGapOption }))}
                    className="w-full"
                    options={[
                      { value: 'tight', label: 'Tight' },
                      { value: 'normal', label: 'Normal' },
                      { value: 'relaxed', label: 'Relaxed' },
                    ]}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-seprator-text">Metric Display Format</div>
                <div className="space-y-1.5">
                  {(
                    [
                      ['bars', 'Progress Bars'],
                      ['pills', 'Numeric Pills'],
                      ['rings', 'Ring / Arc Gauges'],
                    ] as [MetricDisplayFormat, string][]
                  ).map(([id, label]) => (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        config.metricFormat === id
                          ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                          : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-metric-format"
                        className="seprator-radio"
                        checked={config.metricFormat === id}
                        onChange={() => setConfig((c) => ({ ...c, metricFormat: id }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'buttons' && (
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <div className="mb-2 text-xs font-semibold text-seprator-text">Button Style</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['icon-only', 'Icon Only'],
                      ['icon-label', 'Icon + Label'],
                      ['segmented', 'Segmented Bar'],
                      ['soft-pills', 'Soft Pills'],
                      ['solid-glow', 'Solid Glow'],
                      ['outline-neon', 'Outline Neon'],
                      ['split-manage', 'Split + Manage'],
                      ['minimal-ghost', 'Minimal Ghost'],
                    ] as [PowerButtonStyle, string][]
                  ).map(([id, label]) => (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        config.powerStyle === id
                          ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                          : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-power-style"
                        className="seprator-radio"
                        checked={config.powerStyle === id}
                        onChange={() => setConfig((c) => ({ ...c, powerStyle: id }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-seprator-text">Button Size</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['compact', 'Compact'],
                      ['standard', 'Standard'],
                    ] as [PowerButtonSize, string][]
                  ).map(([id, label]) => (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        config.powerSize === id
                          ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                          : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-power-size"
                        className="seprator-radio"
                        checked={config.powerSize === id}
                        onChange={() => setConfig((c) => ({ ...c, powerSize: id }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-seprator-text">Power Actions</div>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2 text-xs text-seprator-text">
                  <span>Show Inline Power Controls</span>
                  <input
                    type="checkbox"
                    className="seprator-checkbox"
                    checked={config.showPower}
                    onChange={(e) => setConfig((c) => ({ ...c, showPower: e.target.checked }))}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2 text-xs text-seprator-text">
                  <span>Show Kill Button (Danger)</span>
                  <input
                    type="checkbox"
                    className="seprator-checkbox"
                    checked={config.showKill}
                    onChange={(e) => setConfig((c) => ({ ...c, showKill: e.target.checked }))}
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'borders-bars' && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-seprator-text">Card Borders & Radius</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="mb-1 text-[11px] text-seprator-muted">Border Style</div>
                    <SepratorSelect
                      ariaLabel="Card Border Style"
                      value={config.cardBorderStyle}
                      onChange={(v) => setConfig((c) => ({ ...c, cardBorderStyle: v as CardBorderStyle }))}
                      className="w-full"
                      options={[
                        { value: 'solid', label: 'Solid' },
                        { value: 'dashed', label: 'Dashed' },
                        { value: 'accent-rim', label: 'Accent Rim' },
                        { value: 'glow', label: 'Glow' },
                        { value: 'none', label: 'None' },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-seprator-muted">Border Width</div>
                    <SepratorSelect
                      ariaLabel="Card Border Width"
                      value={String(config.cardBorderWidth)}
                      onChange={(v) => setConfig((c) => ({ ...c, cardBorderWidth: Number(v) as CardBorderWidth }))}
                      className="w-full"
                      options={[
                        { value: '1', label: '1px' },
                        { value: '2', label: '2px' },
                      ]}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {([4, 10, 16, 22] as CardRadiusOption[]).map((r) => (
                    <label
                      key={r}
                      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border py-1.5 font-mono text-xs ${
                        config.cardRadius === r
                          ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                          : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-card-radius"
                        className="seprator-radio"
                        checked={config.cardRadius === r}
                        onChange={() => setConfig((c) => ({ ...c, cardRadius: r }))}
                      />
                      <span>{r}px</span>
                    </label>
                  ))}
                </div>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2 text-xs text-seprator-text">
                  <span>Hover Elevation</span>
                  <input
                    type="checkbox"
                    className="seprator-checkbox"
                    checked={config.hoverElevation}
                    onChange={(e) => setConfig((c) => ({ ...c, hoverElevation: e.target.checked }))}
                  />
                </label>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-seprator-text">Resource Bars</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="mb-1 text-[11px] text-seprator-muted">Bar Height</div>
                    <SepratorSelect
                      ariaLabel="Bar Height"
                      value={config.barHeight}
                      onChange={(v) => setConfig((c) => ({ ...c, barHeight: v as BarHeightOption }))}
                      className="w-full"
                      options={[
                        { value: 'thin', label: 'Thin (4px)' },
                        { value: 'standard', label: 'Standard (8px)' },
                        { value: 'thick', label: 'Thick (12px)' },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-seprator-muted">Bar Style</div>
                    <SepratorSelect
                      ariaLabel="Bar Style"
                      value={config.barStyle}
                      onChange={(v) => setConfig((c) => ({ ...c, barStyle: v as BarStyleOption }))}
                      className="w-full"
                      options={[
                        { value: 'smooth', label: 'Smooth' },
                        { value: 'segmented', label: 'Segmented' },
                        { value: 'glow', label: 'Glow' },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] text-seprator-muted">Bar Radius</div>
                    <SepratorSelect
                      ariaLabel="Bar Radius"
                      value={config.barRadius}
                      onChange={(v) => setConfig((c) => ({ ...c, barRadius: v as BarRadiusOption }))}
                      className="w-full"
                      options={[
                        { value: 'rounded', label: 'Rounded' },
                        { value: 'square', label: 'Square' },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'fields' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-xs font-semibold text-seprator-text">Server Card Open Mode</div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      ['both', 'Both (Card + Button)'],
                      ['card', 'Click Card Only'],
                      ['button', 'Manage Button Only'],
                    ] as [OpenBehaviorOption, string][]
                  ).map(([id, label]) => (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                        config.openBehavior === id
                          ? 'border-seprator-primary bg-seprator-primary/15 text-seprator-text'
                          : 'border-seprator-border bg-seprator-surface/60 text-seprator-muted'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-open-behavior"
                        className="seprator-radio"
                        checked={config.openBehavior === id}
                        onChange={() => setConfig((c) => ({ ...c, openBehavior: id }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {(
                  [
                    ['showBanner', 'Banner Gradient'],
                    ['showStatusBadge', 'Status Badge'],
                    ['showEgg', 'Egg / Runtime'],
                    ['showNode', 'Node Name'],
                    ['showUuid', 'Short ID (8 chars)'],
                    ['showAddress', 'Copyable IP:Port'],
                    ['showMetrics', 'Metrics Section'],
                    ['showCpu', 'CPU Usage'],
                    ['showMemory', 'Memory Usage'],
                    ['showDisk', 'Disk Usage'],
                    ['showLimits', 'Show / Limit'],
                    ['showPlayersUptime', 'Status / Players'],
                    ['showPower', 'Inline Power Controls'],
                    ['showManageButton', 'Manage Button'],
                  ] as [keyof ServerCardConfig, string][]
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2 text-xs text-seprator-text"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      className="seprator-checkbox"
                      checked={Boolean(config[key])}
                      onChange={(e) => setConfig((c) => ({ ...c, [key]: e.target.checked }))}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Server Grid */}
      {loading ? (
        <div className={gridClass}>
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="seprator-glass h-48 animate-pulse p-4">
              <div className="h-4 w-1/2 rounded bg-seprator-surface" />
              <div className="mt-4 h-8 w-full rounded bg-seprator-surface/70" />
              <div className="mt-4 space-y-2">
                <div className="h-2 w-full rounded bg-seprator-surface" />
                <div className="h-2 w-4/5 rounded bg-seprator-surface" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="seprator-glass py-12 text-center text-sm text-seprator-muted">
          {servers.length === 0
            ? 'No servers assigned to your account.'
            : 'No servers match your current filter.'}
        </div>
      ) : (
        <div className={gridClass}>
          {filtered.map((s, idx) => (
            <div
              key={s.id}
              className="seprator-fade-up"
              style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
            >
              <ServerCard
                server={s}
                config={config}
                copied={copiedId === s.id}
                isLive={isLivePanel}
                onCopyAddress={(addr) => copyAddress(s.id, addr)}
                onPower={(action) => sendPower(s.id, action)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
