import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { Check, Network, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import {
  PteroAllocation,
  createAllocation,
  deleteAllocation,
  listAllocations,
  setAllocationNotes,
  setPrimaryAllocation,
} from '../../api/pterodactyl';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ServerShell } from '../../components/ServerShell';

export const NetworkPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [allocations, setAllocations] = useState<PteroAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const [notesTarget, setNotesTarget] = useState<PteroAllocation | null>(null);
  const [notesValue, setNotesValue] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PteroAllocation | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setAllocations(await listAllocations(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load allocations');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      await createAllocation(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create allocation');
    } finally {
      setCreating(false);
    }
  };

  const handleSetPrimary = async (allocationId: number) => {
    setBusyId(allocationId);
    setError(null);
    try {
      await setPrimaryAllocation(id, allocationId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set primary allocation');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesTarget) return;
    setSavingNotes(true);
    setError(null);
    try {
      await setAllocationNotes(id, notesTarget.id, notesValue.trim());
      setNotesTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update allocation notes');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleteTarget.is_default) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteAllocation(id, deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete allocation');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ServerShell sectionTitle="Network">
      {({ server }) => (
        <div className="space-y-4 seprator-fade-up">
          <div className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h1 className="font-display text-base font-bold text-seprator-text">Network Allocations</h1>
              <p className="text-xs text-seprator-muted">
                {allocations.length} / {server?.feature_limits.allocations ?? '∞'} allocations assigned
              </p>
            </div>
            <button
              type="button"
              disabled={creating}
              onClick={handleCreate}
              className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creating ? 'Creating...' : 'Create Allocation'}</span>
            </button>
          </div>

          {error && (
            <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="seprator-glass divide-y divide-seprator-border overflow-hidden">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-4 py-3 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-seprator-surface" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-36 rounded bg-seprator-surface" />
                      <div className="h-2.5 w-24 rounded bg-seprator-surface" />
                    </div>
                  </div>
                  <div className="h-7 w-24 rounded-lg bg-seprator-surface" />
                </div>
              ))}
            </div>
          ) : allocations.length === 0 ? (
            <div className="seprator-glass p-10 text-center text-xs text-seprator-muted">
              No network allocations assigned to this server.
            </div>
          ) : (
            <div className="seprator-glass divide-y divide-seprator-border overflow-hidden">
              {allocations.map((alloc) => (
                <div key={alloc.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-seprator-primary/15 p-2 text-seprator-primary">
                      <Network className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-seprator-text">
                          {alloc.ip_alias || alloc.ip}:{alloc.port}
                        </span>
                        {alloc.is_default && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            <Star className="h-2.5 w-2.5" /> Primary
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-seprator-muted">
                        {alloc.ip_alias ? `Host IP: ${alloc.ip} · ` : ''}
                        {alloc.notes || 'No notes'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNotesTarget(alloc);
                        setNotesValue(alloc.notes ?? '');
                      }}
                      title="Edit notes"
                      className="seprator-btn inline-flex items-center gap-1 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs text-seprator-muted hover:border-seprator-primary hover:text-seprator-text"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Notes</span>
                    </button>
                    {!alloc.is_default && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === alloc.id}
                          onClick={() => handleSetPrimary(alloc.id)}
                          className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5 text-seprator-cyan" />
                          <span>{busyId === alloc.id ? 'Updating...' : 'Make Primary'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(alloc)}
                          title="Delete allocation"
                          className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-red-500/50 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {notesTarget &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleSaveNotes}
                  className="seprator-glass w-[calc(100%-2rem)] max-w-md space-y-4 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">
                      Allocation Notes — {notesTarget.ip_alias || notesTarget.ip}:{notesTarget.port}
                    </h2>
                    <button type="button" onClick={() => setNotesTarget(null)} className="text-seprator-muted hover:text-seprator-text">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    autoFocus
                    value={notesValue}
                    onChange={(e) => setNotesValue(e.target.value)}
                    placeholder="e.g. GeyserMC UDP"
                    className="seprator-input w-full"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setNotesTarget(null)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingNotes}
                      className="seprator-btn rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      {savingNotes ? 'Saving...' : 'Save Notes'}
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          <ConfirmModal
            open={Boolean(deleteTarget)}
            title="Delete Allocation"
            description={`Remove allocation ${deleteTarget ? `${deleteTarget.ip_alias || deleteTarget.ip}:${deleteTarget.port}` : ''} from this server?`}
            confirmLabel="Delete Allocation"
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

export default NetworkPage;
