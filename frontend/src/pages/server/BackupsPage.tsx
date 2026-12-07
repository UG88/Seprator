import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { Archive, Download, Lock, Plus, RotateCcw, Trash2, Unlock, X } from 'lucide-react';
import {
  PteroBackup,
  createBackup,
  deleteBackup,
  getBackupDownloadUrl,
  listBackups,
  restoreBackup,
  toggleBackupLock,
} from '../../api/pterodactyl';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ServerShell } from '../../components/ServerShell';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export const BackupsPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [backups, setBackups] = useState<PteroBackup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [backupName, setBackupName] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyUuid, setBusyUuid] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PteroBackup | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<PteroBackup | null>(null);
  const [restoring, setRestoring] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setBackups(await listBackups(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load backups');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await createBackup(id, backupName.trim() || undefined);
      setBackupName('');
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create backup');
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = async (uuid: string) => {
    setError(null);
    try {
      const url = await getBackupDownloadUrl(id, uuid);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get download URL');
    }
  };

  const handleToggleLock = async (b: PteroBackup) => {
    setBusyUuid(b.uuid);
    setError(null);
    try {
      await toggleBackupLock(id, b.uuid);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle backup lock');
    } finally {
      setBusyUuid(null);
    }
  };

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    setError(null);
    setNotice(null);
    try {
      await restoreBackup(id, restoreTarget.uuid, false);
      setNotice(`Backup "${restoreTarget.name}" restoration queued.`);
      setRestoreTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore backup');
    } finally {
      setRestoring(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteTarget.is_locked) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteBackup(id, deleteTarget.uuid);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete backup');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ServerShell sectionTitle="Backups">
      {({ server }) => (
        <div className="space-y-4 seprator-fade-up">
          <div className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h1 className="font-display text-base font-bold text-seprator-text">Backups</h1>
              <p className="text-xs text-seprator-muted">
                {backups.length} / {server?.feature_limits.backups ?? '∞'} backups used
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Backup</span>
            </button>
          </div>

          {error && (
            <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="seprator-glass border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              {notice}
            </div>
          )}

          {loading ? (
            <div className="seprator-glass divide-y divide-seprator-border overflow-hidden">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-4 py-3 animate-pulse">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="h-8 w-8 rounded-lg bg-seprator-surface" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-40 rounded bg-seprator-surface" />
                      <div className="h-2.5 w-52 rounded bg-seprator-surface" />
                    </div>
                  </div>
                  <div className="h-7 w-20 rounded-lg bg-seprator-surface" />
                </div>
              ))}
            </div>
          ) : backups.length === 0 ? (
            <div className="seprator-glass p-10 text-center text-xs text-seprator-muted">
              No backups exist for this server yet.
            </div>
          ) : (
            <div className="seprator-glass divide-y divide-seprator-border overflow-hidden">
              {backups.map((b) => (
                <div key={b.uuid} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-lg bg-seprator-primary/15 p-2 text-seprator-primary">
                      <Archive className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold text-seprator-text">{b.name}</span>
                        {b.is_locked && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300">
                            <Lock className="h-2.5 w-2.5" /> Locked
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            !b.completed_at
                              ? 'bg-cyan-500/15 text-cyan-300'
                              : b.is_successful
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-red-500/15 text-red-300'
                          }`}
                        >
                          {!b.completed_at ? 'In Progress' : b.is_successful ? 'Completed' : 'Failed'}
                        </span>
                      </div>
                      <p className="text-[11px] text-seprator-muted">
                        {formatBytes(b.bytes)} · {new Date(b.created_at).toLocaleString()}
                        {b.sha256_hash ? ` · sha256:${b.sha256_hash.slice(0, 12)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {b.is_successful && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDownload(b.uuid)}
                          title="Download backup"
                          className="seprator-btn inline-flex items-center gap-1 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs text-seprator-text hover:border-seprator-primary"
                        >
                          <Download className="h-3.5 w-3.5 text-seprator-cyan" />
                          <span>Download</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRestoreTarget(b)}
                          title="Restore backup"
                          className="seprator-btn inline-flex items-center gap-1 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs text-seprator-text hover:border-seprator-primary"
                        >
                          <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                          <span>Restore</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busyUuid === b.uuid}
                      onClick={() => handleToggleLock(b)}
                      title={b.is_locked ? 'Unlock backup' : 'Lock backup'}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-seprator-primary hover:text-seprator-text disabled:opacity-40"
                    >
                      {b.is_locked ? <Unlock className="h-3.5 w-3.5 text-amber-400" /> : <Lock className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={b.is_locked}
                      onClick={() => setDeleteTarget(b)}
                      title={b.is_locked ? 'Backup is locked' : 'Delete backup'}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-red-500/50 hover:text-red-400 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {modalOpen &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form onSubmit={handleCreate} className="seprator-glass w-[calc(100%-2rem)] max-w-md space-y-4 p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">Create Backup</h2>
                    <button type="button" onClick={() => setModalOpen(false)} className="text-seprator-muted hover:text-seprator-text">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-seprator-muted">Backup Name (optional)</label>
                    <input
                      type="text"
                      value={backupName}
                      onChange={(e) => setBackupName(e.target.value)}
                      placeholder="Pre-update snapshot"
                      className="seprator-input w-full"
                      autoFocus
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
                      disabled={creating}
                      className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      <span>{creating ? 'Starting...' : 'Start Backup'}</span>
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          <ConfirmModal
            open={Boolean(restoreTarget)}
            title="Restore Backup"
            description={`Restore server files from "${restoreTarget?.name ?? ''}"? Existing files may be overwritten.`}
            confirmLabel="Restore Backup"
            variant="warning"
            loading={restoring}
            onConfirm={handleRestore}
            onCancel={() => !restoring && setRestoreTarget(null)}
          />

          <ConfirmModal
            open={Boolean(deleteTarget)}
            title="Delete Backup"
            description={`Are you sure you want to permanently delete backup "${deleteTarget?.name ?? ''}"?`}
            confirmLabel="Delete Backup"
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

export default BackupsPage;
