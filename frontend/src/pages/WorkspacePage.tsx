import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Activity, ArrowDown, ArrowUp, Eye, EyeOff, Play, RefreshCw, RotateCcw, Sliders, Square, Download } from 'lucide-react';
import { getClientOverview, mapPanelServer, getServerResources, listBackups, listSchedules, sendPowerSignal, PteroBackup, PteroResources, PteroSchedule } from '../api/pterodactyl';
import { ServerItem } from '../types/seprator';
import { WorkspaceWidget } from '../types/seprator';
import { useSepratorTheme } from '../context/ThemeContext';
import { translate } from '../data/i18n';

const DEFAULT_WIDGETS: WorkspaceWidget[] = [
  { id: 'w-cpu', title: 'CPU Telemetry', kind: 'cpu', span: 1, visible: true },
  { id: 'w-memory', title: 'Memory Usage', kind: 'memory', span: 1, visible: true },
  { id: 'w-conn', title: 'Connection', kind: 'connection', span: 1, visible: true },
  { id: 'w-sched', title: 'Schedules', kind: 'schedules', span: 1, visible: true },
  { id: 'w-backup', title: 'Recent Backups', kind: 'backups', span: 1, visible: true },
];
const WIDGETS_KEY = 'seprator:workspace-widgets:v1';

function readWidgets(): WorkspaceWidget[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(WIDGETS_KEY) || 'null');
    return Array.isArray(parsed) ? parsed : DEFAULT_WIDGETS;
  } catch { return DEFAULT_WIDGETS; }
}

export const WorkspacePage: React.FC = () => {
  const { locale, privacyBlur, setPrivacyBlur } = useSepratorTheme();
  const [editMode, setEditMode] = useState(false);
  const [widgets, setWidgets] = useState<WorkspaceWidget[]>(readWidgets);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [serverId, setServerId] = useState('');
  const [resources, setResources] = useState<PteroResources | null>(null);
  const [schedules, setSchedules] = useState<PteroSchedule[]>([]);
  const [backups, setBackups] = useState<PteroBackup[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const activeServer = useRef('');
  const pending = useRef<symbol | null>(null);
  const selected = servers.find((server) => server.id === serverId);

  useEffect(() => { localStorage.setItem(WIDGETS_KEY, JSON.stringify(widgets)); }, [widgets]);

  const loadServers = useCallback(async () => {
    const overview = await getClientOverview(false);
    if (!overview) { setError('Could not load the panel server list.'); return; }
    const mapped = overview.entries.map((entry) => mapPanelServer(entry, overview.resourcesById));
    setServers(mapped);
    setServerId((current) => mapped.some((s) => s.id === current) ? current : mapped[0]?.id ?? '');
  }, []);

  const refresh = useCallback(async (quiet = false) => {
    if (!serverId) { await loadServers(); return; }
    if (activeServer.current !== serverId || pending.current) return;
    const request = Symbol();
    pending.current = request;
    if (!quiet) setLoading(true);
    try {
      const [r, sch, b] = await Promise.allSettled([getServerResources(serverId), listSchedules(serverId), listBackups(serverId)]);
      if (pending.current !== request) return;
      setResources(r.status === 'fulfilled' ? r.value : null);
      setSchedules(sch.status === 'fulfilled' ? sch.value : []);
      setBackups(b.status === 'fulfilled' ? b.value : []);
      const missing = [r, sch, b].flatMap((result, index) => result.status === 'rejected' ? [['resource usage', 'schedules', 'backups'][index]] : []);
      setError(missing.length ? `Could not retrieve ${missing.join(', ')} for this server.` : '');
      setLastUpdated(r.status === 'fulfilled' ? new Date() : null);
    } finally {
      if (pending.current === request) { pending.current = null; setLoading(false); }
    }
  }, [loadServers, serverId]);

  useEffect(() => { void loadServers(); }, [loadServers]);
  useLayoutEffect(() => {
    activeServer.current = serverId;
    pending.current = null;
    setResources(null); setSchedules([]); setBackups([]); setLastUpdated(null); setError('');
    return () => { activeServer.current = ''; pending.current = null; };
  }, [serverId]);
  useEffect(() => {
    if (!serverId) return;
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(true); }, 10000);
    return () => window.clearInterval(timer);
  }, [serverId, refresh]);

  const power = async (signal: 'start' | 'stop' | 'restart') => {
    if (!serverId) return;
    setBusy(true); setError('');
    try { await sendPowerSignal(serverId, signal); await refresh(true); }
    catch (e) { setError(e instanceof Error ? e.message : 'Power action failed.'); }
    finally { setBusy(false); }
  };
  const moveWidget = (idx: number, dir: -1 | 1) => setWidgets((prev) => { const next = [...prev]; const target = idx + dir; if (target < 0 || target >= next.length) return prev; [next[idx], next[target]] = [next[target], next[idx]]; return next; });
  const exportJson = () => { const blob = new Blob([JSON.stringify(widgets, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'seprator-workspace-preset.json'; a.click(); URL.revokeObjectURL(url); };
  const importJson = async (file?: File) => { if (!file) return; try { const parsed: unknown = JSON.parse(await file.text()); if (!Array.isArray(parsed) || parsed.some((w) => !w.id || !w.kind)) throw new Error(); setWidgets(parsed as WorkspaceWidget[]); setError(''); } catch { setError('That workspace preset is not valid.'); } };
  const sensitive = privacyBlur ? 'blur-[6px] select-none transition-[filter] hover:blur-none focus-within:blur-none' : '';

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
      <div><h1 className="text-2xl font-bold tracking-tight text-seprator-text">{translate(locale, 'workspace.title')}</h1><p className="text-sm text-seprator-muted">Live server telemetry, schedules, backups, and controls.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Select server" disabled={busy} value={serverId} onChange={(e) => setServerId(e.target.value)} className="seprator-input min-w-52">{servers.length ? servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>) : <option value="">No panel servers found</option>}</select>
        <button type="button" onClick={() => void refresh()} disabled={loading || !serverId} className="inline-flex items-center gap-2 rounded-seprator border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-text disabled:opacity-50"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
        <button type="button" onClick={() => void power(resources?.current_state === 'running' ? 'stop' : 'start')} disabled={busy || !serverId} className="inline-flex items-center gap-2 rounded-seprator bg-seprator-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{resources?.current_state === 'running' ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{resources?.current_state === 'running' ? 'Stop server' : 'Start server'}</button>
        <button type="button" onClick={() => setEditMode((v) => !v)} className={`inline-flex items-center gap-2 rounded-seprator px-3 py-2 text-xs font-semibold ${editMode ? 'bg-seprator-primary text-white' : 'border border-seprator-border bg-seprator-surface text-seprator-text'}`}><Sliders className="h-3.5 w-3.5" />{editMode ? 'Done editing' : 'Customize'}</button>
      </div>
    </div>
    <section className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-3">
      <div className="flex items-center gap-3"><span className={`h-2.5 w-2.5 rounded-full ${resources?.current_state === 'running' ? 'bg-emerald-400' : resources?.current_state === 'starting' ? 'bg-amber-400' : 'bg-rose-400'}`} /><strong className="text-sm text-seprator-text">{selected?.name ?? 'Select a server'}</strong><span className="rounded-full border border-seprator-border px-2 py-0.5 text-[10px] uppercase tracking-wide text-seprator-muted">{resources?.current_state ?? 'No live state'}</span><span className="text-xs text-seprator-muted">{selected?.node ?? ''}</span></div>
      <div className="flex items-center gap-3 text-xs text-seprator-muted"><span tabIndex={privacyBlur ? 0 : undefined} className={sensitive}>{selected?.allocation ?? '—'}</span><span>{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Waiting for live data'}</span><button type="button" onClick={() => void power('restart')} disabled={busy || !serverId} className="rounded border border-seprator-border px-2 py-1 text-seprator-text disabled:opacity-50">Restart</button></div>
    </section>
    <section className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-3"><div><h2 className="text-sm font-semibold text-seprator-text">Workspace preferences</h2><p className="text-xs text-seprator-muted">Hover or focus a blurred value to reveal it.</p></div><div className="flex flex-wrap items-center gap-2"><button type="button" role="switch" aria-checked={privacyBlur} onClick={() => setPrivacyBlur(!privacyBlur)} className="inline-flex items-center gap-2 rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-text">{privacyBlur ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{privacyBlur ? 'Privacy blur on' : 'Privacy blur off'}</button><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-text"><Download className="h-4 w-4" />Import preset<input type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importJson(e.target.files?.[0])} /></label><button type="button" onClick={exportJson} className="rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-text">Export</button><button type="button" onClick={() => setWidgets(DEFAULT_WIDGETS)} className="rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-muted"><RotateCcw className="mr-1 inline h-3.5 w-3.5" />Reset</button></div></section>
    {error && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div>}
    <div className="grid gap-4 md:grid-cols-2">
      {widgets.filter((w) => editMode || w.visible).map((w, idx) => <section key={w.id} className={`seprator-glass p-4 ${w.span === 2 ? 'md:col-span-2' : ''} ${!w.visible ? 'opacity-50' : ''}`}>
        <header className="mb-3 flex items-center justify-between border-b border-seprator-border pb-2"><div className="flex items-center gap-2 text-sm font-semibold text-seprator-text"><Activity className="h-4 w-4 text-seprator-primary" />{w.title}<span className="text-[10px] font-normal text-seprator-muted">LIVE</span></div>{editMode && <div className="flex gap-1"><button aria-label="Move up" onClick={() => moveWidget(idx, -1)} className="rounded p-1 text-seprator-muted"><ArrowUp className="h-3.5 w-3.5" /></button><button aria-label="Move down" onClick={() => moveWidget(idx, 1)} className="rounded p-1 text-seprator-muted"><ArrowDown className="h-3.5 w-3.5" /></button><button aria-label="Toggle widget" onClick={() => setWidgets((prev) => prev.map((x) => x.id === w.id ? { ...x, visible: !x.visible } : x))} className="rounded p-1 text-seprator-muted">{w.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}</button></div>}</header>
        {w.kind === 'cpu' && <div className="space-y-2"><div className="flex items-baseline justify-between"><span className="text-xs text-seprator-muted">CPU usage</span><strong className={`font-mono text-2xl text-seprator-primary ${sensitive}`}>{resources ? `${resources.resources.cpu_absolute.toFixed(1)}%` : '—'}</strong></div><div className="h-2 overflow-hidden rounded-full bg-seprator-surface"><div className="h-full rounded-full bg-seprator-primary transition-all" style={{ width: `${Math.min(100, resources?.resources.cpu_absolute ?? 0)}%` }} /></div><p className="text-xs text-seprator-muted">Limit: {selected?.cpuLimit || 'Unlimited'}%</p></div>}
        {w.kind === 'memory' && <div className="space-y-2"><div className="flex items-baseline justify-between"><span className="text-xs text-seprator-muted">Memory used</span><strong className={`font-mono text-2xl text-seprator-cyan ${sensitive}`}>{resources ? `${(resources.resources.memory_bytes / 1073741824).toFixed(2)} GiB` : '—'}</strong></div><div className="h-2 overflow-hidden rounded-full bg-seprator-surface"><div className="h-full rounded-full bg-seprator-cyan transition-all" style={{ width: `${Math.min(100, selected?.memoryLimitMb ? (resources?.resources.memory_bytes ?? 0) / (selected.memoryLimitMb * 1048576) * 100 : 0)}%` }} /></div><p className="text-xs text-seprator-muted">Limit: {selected?.memoryLimitMb ? `${(selected.memoryLimitMb / 1024).toFixed(1)} GiB` : 'Unlimited'}</p></div>}
        {w.kind === 'connection' && <div className="space-y-2 text-xs text-seprator-muted"><p>Address <span tabIndex={privacyBlur ? 0 : undefined} className={`ml-2 font-mono text-seprator-text ${sensitive}`}>{selected?.allocation ?? '—'}</span></p><p>Node <span className={`ml-2 text-seprator-text ${sensitive}`}>{selected?.node ?? '—'}</span></p><p>Uptime <span className="ml-2 font-mono text-seprator-text">{resources ? `${Math.floor(resources.resources.uptime / 3600)}h ${Math.floor(resources.resources.uptime % 3600 / 60)}m` : '—'}</span></p></div>}
        {w.kind === 'schedules' && <div className="space-y-2">{schedules.length ? schedules.slice(0, 5).map((s) => <div key={s.id} className="flex justify-between gap-3 text-xs"><span className="truncate text-seprator-text">{s.name}</span><span className={s.is_active ? 'text-emerald-400' : 'text-seprator-muted'}>{s.is_active ? 'Active' : 'Paused'}</span></div>) : <p className="text-xs text-seprator-muted">{error.includes('schedules') ? 'Schedules unavailable.' : loading ? 'Loading schedules…' : 'No schedules found for this server.'}</p>}</div>}
        {w.kind === 'backups' && <div className="space-y-2">{backups.length ? backups.slice(0, 5).map((b) => <div key={b.uuid} className="flex justify-between gap-3 text-xs"><span className={`truncate text-seprator-text ${sensitive}`}>{b.name}</span><span className="shrink-0 text-seprator-muted">{(b.bytes / 1073741824).toFixed(2)} GiB · {b.is_successful ? 'Ready' : 'Pending'}</span></div>) : <p className="text-xs text-seprator-muted">{error.includes('backups') ? 'Backups unavailable.' : loading ? 'Loading backups…' : 'No backups found for this server.'}</p>}</div>}
      </section>)}
    </div>
  </div>;
};
