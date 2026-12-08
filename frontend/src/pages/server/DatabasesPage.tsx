import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { Check, Copy, Database, Eye, EyeOff, KeyRound, Plus, Trash2, X } from 'lucide-react';
import {
  PteroDatabase,
  createDatabase,
  deleteDatabase,
  listDatabases,
  rotateDatabasePassword,
} from '../../api/pterodactyl';
import { ServerShell } from '../../components/ServerShell';
import { ConfirmModal } from '../../components/ConfirmModal';
import { useAddons, useServerAddons } from '../../context/AddonsContext';

export const DatabasesPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const { addons } = useAddons();
  const serverAddons = useServerAddons(id);
  const databaseAddonEnabled = addons.some((addon) => addon.id === 'database-manager' && addon.enabled)
    && serverAddons.enabled('database-manager');
  const [databases, setDatabases] = useState<PteroDatabase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [dbName, setDbName] = useState('');
  const [remote, setRemote] = useState('%');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PteroDatabase | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [rotatingId, setRotatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    if (!databaseAddonEnabled) { setDatabases([]); setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      setDatabases(await listDatabases(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load databases');
    } finally {
      setLoading(false);
    }
  }, [id, databaseAddonEnabled]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dbName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await createDatabase(id, dbName.trim(), remote.trim() || '%');
      setDbName('');
      setRemote('%');
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create database');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteDatabase(id, deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete database');
    } finally {
      setDeleting(false);
    }
  };

  const handleRotatePassword = async (db: PteroDatabase) => {
    setRotatingId(db.id);
    setError(null);
    try {
      await rotateDatabasePassword(id, db.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rotate password');
    } finally {
      setRotatingId(null);
    }
  };

  const copyInfo = async (db: PteroDatabase) => {
    const text = `Host: ${db.host.address}:${db.host.port}\nDatabase: ${db.name}\nUsername: ${db.username}${db.password ? `\nPassword: ${db.password}` : ''}`;
    await navigator.clipboard.writeText(text);
    setCopiedId(db.id);
    setTimeout(() => setCopiedId((prev) => (prev === db.id ? null : prev)), 1800);
  };

  return (
    <ServerShell sectionTitle="Databases">
      {({ server }) => (
        <div className="space-y-4 seprator-fade-up">
          {!databaseAddonEnabled ? <div role="status" className="seprator-glass p-5"><h1 className="text-sm font-semibold text-seprator-text">Database Manager is disabled</h1><p className="mt-1 text-xs text-seprator-muted">Enable the addon globally and for this server to manage databases here.</p></div> : <>
          <div className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h1 className="font-display text-base font-bold text-seprator-text">Databases</h1>
              <p className="text-xs text-seprator-muted">
                {databases.length} / {server?.feature_limits.databases ?? '∞'} databases allocated
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Database</span>
            </button>
          </div>

          {error && (
            <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid gap-3 md:grid-cols-2">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="seprator-glass space-y-3 p-4 animate-pulse">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-lg bg-seprator-surface" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-32 rounded bg-seprator-surface" />
                      <div className="h-2.5 w-24 rounded bg-seprator-surface" />
                    </div>
                  </div>
                  <div className="h-14 rounded-lg bg-seprator-surface/60" />
                </div>
              ))}
            </div>
          ) : databases.length === 0 ? (
            <div className="seprator-glass p-10 text-center text-xs text-seprator-muted">
              No databases created for this server yet.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {databases.map((db) => (
                <div key={db.id} className="seprator-glass space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="rounded-lg bg-seprator-primary/15 p-2 text-seprator-primary">
                        <Database className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="font-mono text-sm font-semibold text-seprator-text">{db.name}</h3>
                        <p tabIndex={0} className="seprator-private font-mono text-[11px] text-seprator-muted">
                          {db.host.address}:{db.host.port}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={rotatingId === db.id}
                        onClick={() => handleRotatePassword(db)}
                        title="Rotate database password"
                        className="seprator-btn rounded-md border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-seprator-primary hover:text-seprator-cyan disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => copyInfo(db)}
                        title="Copy connection info"
                        className="seprator-btn rounded-md border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-seprator-primary hover:text-seprator-text"
                      >
                        {copiedId === db.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(db)}
                        title="Delete database"
                        className="seprator-btn rounded-md border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-red-500/50 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-seprator-border bg-seprator-surface/50 p-3 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-seprator-subtle">Username</span>
                      <p tabIndex={0} className="seprator-private truncate font-mono text-seprator-text">{db.username}</p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-seprator-subtle">Connections From</span>
                      <p className="font-mono text-seprator-text">{db.connections_from}</p>
                    </div>
                    {db.password && (
                      <div className="col-span-2 flex items-center justify-between gap-2 border-t border-seprator-border pt-2">
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase tracking-wider text-seprator-subtle">Password</span>
                          <p className="truncate font-mono text-seprator-text">
                            {revealed[db.id] ? db.password : '••••••••••••••••'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRevealed((r) => ({ ...r, [db.id]: !r[db.id] }))}
                          className="rounded-md p-1 text-seprator-muted hover:text-seprator-text"
                        >
                          {revealed[db.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          </>}

          {databaseAddonEnabled && modalOpen &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form onSubmit={handleCreate} className="seprator-glass w-[calc(100%-2rem)] max-w-md space-y-4 p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">Create Database</h2>
                    <button type="button" onClick={() => setModalOpen(false)} className="text-seprator-muted hover:text-seprator-text">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-seprator-muted">Database Name</label>
                    <input
                      type="text"
                      required
                      value={dbName}
                      onChange={(e) => setDbName(e.target.value)}
                      placeholder="e.g. luckperms"
                      className="seprator-input w-full"
                      autoFocus
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-seprator-muted">Connections From</label>
                    <input
                      type="text"
                      value={remote}
                      onChange={(e) => setRemote(e.target.value)}
                      placeholder="%"
                      className="seprator-input w-full font-mono"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted hover:text-seprator-text"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creating || !dbName.trim()}
                      className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      <span>{creating ? 'Creating...' : 'Create Database'}</span>
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}
          <ConfirmModal
            open={databaseAddonEnabled && Boolean(deleteTarget)}
            title="Delete Database"
            description={`Are you sure you want to delete database "${deleteTarget?.name ?? ''}"? All data stored in it will be permanently lost.`}
            confirmLabel="Delete Database"
            variant="danger"
            loading={deleting}
            onConfirm={handleDelete}
            onCancel={() => !deleting && setDeleteTarget(null)}
          />
        </div>
      )}
    </ServerShell>
  );
};

export default DatabasesPage;
