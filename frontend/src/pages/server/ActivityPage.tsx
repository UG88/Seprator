import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Activity, RefreshCw } from 'lucide-react';
import { PteroActivityLog, listServerActivity } from '../../api/pterodactyl';
import { ServerShell } from '../../components/ServerShell';

export const ActivityPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [logs, setLogs] = useState<PteroActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setLogs(await listServerActivity(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load activity log');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ServerShell sectionTitle="Activity">
      {() => (
        <div className="space-y-4 seprator-fade-up">
          <div className="seprator-glass flex items-center justify-between gap-3 p-4">
            <div>
              <h1 className="font-display text-base font-bold text-seprator-text">Server Activity</h1>
              <p className="text-xs text-seprator-muted">Audit trail of power actions, file edits, and configuration changes</p>
            </div>
            <button
              type="button"
              onClick={load}
              className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          {error && (
            <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="seprator-glass divide-y divide-seprator-border overflow-hidden">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-4 py-3 animate-pulse">
                  <div className="space-y-1.5">
                    <div className="h-4 w-44 rounded bg-seprator-surface" />
                    <div className="h-3 w-64 rounded bg-seprator-surface" />
                  </div>
                  <div className="h-3 w-28 rounded bg-seprator-surface" />
                </div>
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="seprator-glass flex flex-col items-center gap-2 p-10 text-center text-xs text-seprator-muted">
              <Activity className="h-6 w-6 text-seprator-subtle" />
              <span>No activity recorded for this server.</span>
            </div>
          ) : (
            <div className="seprator-glass divide-y divide-seprator-border overflow-hidden">
              {logs.map((entry) => {
                const actorName = entry.actor?.username || entry.actor?.email || 'System';
                const propSummary = Object.entries(entry.properties ?? {})
                  .slice(0, 3)
                  .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
                  .join(' · ');

                return (
                  <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-seprator-primary/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-seprator-primary">
                          {entry.event}
                        </span>
                        <span className="font-medium text-seprator-text">{actorName}</span>
                      </div>
                      {propSummary && (
                        <p className="truncate font-mono text-[11px] text-seprator-muted">{propSummary}</p>
                      )}
                    </div>

                    <div className="text-right text-[11px] text-seprator-muted">
                      <div>{new Date(entry.timestamp).toLocaleString()}</div>
                      {entry.ip && <div className="font-mono text-[10px] text-seprator-subtle">{entry.ip}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </ServerShell>
  );
};

export default ActivityPage;
