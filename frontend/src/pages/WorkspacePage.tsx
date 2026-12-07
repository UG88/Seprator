import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, RotateCcw, Sliders } from 'lucide-react';
import { WorkspaceWidget } from '../types/seprator';
import { useSepratorTheme } from '../context/ThemeContext';
import { translate } from '../data/i18n';

const DEFAULT_WIDGETS: WorkspaceWidget[] = [
  { id: 'w-console', title: 'Live Console', kind: 'console', span: 2, visible: true },
  { id: 'w-cpu', title: 'CPU Telemetry', kind: 'cpu', span: 1, visible: true },
  { id: 'w-memory', title: 'Memory Usage', kind: 'memory', span: 1, visible: true },
  { id: 'w-conn', title: 'Connection & SFTP', kind: 'connection', span: 1, visible: true },
  { id: 'w-sched', title: 'Active Schedules', kind: 'schedules', span: 1, visible: true },
  { id: 'w-backup', title: 'Recent Backups', kind: 'backups', span: 1, visible: true },
  { id: 'w-activity', title: 'Audit Activity', kind: 'activity', span: 1, visible: true },
];

export const WorkspacePage: React.FC = () => {
  const { locale } = useSepratorTheme();
  const [editMode, setEditMode] = useState(false);
  const [widgets, setWidgets] = useState<WorkspaceWidget[]>(DEFAULT_WIDGETS);

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= widgets.length) return;
    setWidgets((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const toggleVisible = (id: string) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)));
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(widgets, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'seprator-workspace-preset.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-seprator-text">
            {translate(locale, 'workspace.title')}
          </h1>
          <p className="text-sm text-seprator-muted">{translate(locale, 'workspace.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditMode((e) => !e)}
            className={`flex items-center gap-1.5 rounded-seprator px-3 py-2 text-xs font-semibold ${
              editMode
                ? 'bg-seprator-primary text-white'
                : 'border border-seprator-border bg-seprator-surface text-seprator-text'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            {editMode ? 'Done Editing' : 'Customize Grid'}
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="flex items-center gap-1.5 rounded-seprator border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-text hover:border-seprator-primary"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => setWidgets(DEFAULT_WIDGETS)}
            className="flex items-center gap-1.5 rounded-seprator border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted hover:text-seprator-text"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {widgets
          .filter((w) => editMode || w.visible)
          .map((w, idx) => (
            <div
              key={w.id}
              className={`seprator-glass p-4 ${w.span === 2 ? 'md:col-span-2' : ''} ${
                !w.visible ? 'opacity-50' : ''
              }`}
            >
              <div className="mb-3 flex items-center justify-between border-b border-seprator-border pb-2">
                <span className="text-sm font-semibold text-seprator-text">{w.title}</span>
                {editMode && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, -1)}
                      className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveWidget(idx, 1)}
                      className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleVisible(w.id)}
                      className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                    >
                      {w.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                )}
              </div>

              {w.kind === 'console' && (
                <div className="rounded-lg bg-black/70 p-3 font-mono text-xs text-zinc-300">
                  <div>[21:42:01 INFO]: Starting Seprator container runtime v1.0.0</div>
                  <div>[21:42:02 INFO]: Loaded Paper 1.21.4 (eu-fra-01)</div>
                  <div className="text-seprator-cyan">[21:42:03 INFO]: Server listening on 185.220.101.14:25565</div>
                </div>
              )}
              {w.kind === 'cpu' && (
                <div className="font-mono text-xs text-seprator-muted">
                  Current Load: <span className="text-lg font-bold text-seprator-primary">42%</span> / 400%
                </div>
              )}
              {w.kind === 'memory' && (
                <div className="font-mono text-xs text-seprator-muted">
                  Allocated: <span className="text-lg font-bold text-seprator-cyan">6.0 GiB</span> / 12.0 GiB
                </div>
              )}
              {w.kind === 'connection' && (
                <div className="space-y-1 font-mono text-xs text-seprator-muted">
                  <div>Endpoint: play.seprator.net (185.220.101.14:25565)</div>
                  <div>SFTP: sftp://eu-fra-01.seprator.net:2022</div>
                </div>
              )}
              {w.kind === 'schedules' && (
                <div className="text-xs text-seprator-muted">Daily Backup • Every day at 04:00 UTC</div>
              )}
              {w.kind === 'backups' && (
                <div className="text-xs text-seprator-muted">backup-2026-12-05.tar.gz (1.84 GB • Locked)</div>
              )}
              {w.kind === 'activity' && (
                <div className="text-xs text-seprator-muted">UNTILGAMER (UG88) updated theme tokens 2m ago</div>
              )}
            </div>
          ))}
      </div>
    </div>
  );
};
