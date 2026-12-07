import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { Pencil, RefreshCw, ShieldCheck, ShieldOff, Trash2, UserPlus, Users, X } from 'lucide-react';
import {
  PteroSubuser,
  createUser,
  deleteSubuser,
  listSubusers,
  updateUser,
} from '../../api/pterodactyl';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ServerShell } from '../../components/ServerShell';

const PERMISSION_GROUPS: Array<{ group: string; perms: string[] }> = [
  { group: 'Control', perms: ['control.console', 'control.start', 'control.stop', 'control.restart'] },
  { group: 'Files', perms: ['file.create', 'file.read', 'file.read-content', 'file.update', 'file.delete', 'file.archive', 'file.sftp'] },
  { group: 'Backups & DB', perms: ['backup.create', 'backup.read', 'backup.delete', 'backup.download', 'backup.restore', 'database.create', 'database.read', 'database.update', 'database.delete', 'database.view_password'] },
  { group: 'Schedules & Network', perms: ['schedule.create', 'schedule.read', 'schedule.update', 'schedule.delete', 'allocation.read', 'allocation.create', 'allocation.update', 'allocation.delete'] },
  { group: 'Startup, Users & Settings', perms: ['startup.read', 'startup.update', 'startup.docker-image', 'user.create', 'user.read', 'user.update', 'user.delete', 'settings.rename', 'settings.reinstall', 'activity.read'] },
];

const ALL_PERMS = PERMISSION_GROUPS.flatMap((g) => g.perms);

export const UsersPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [subusers, setSubusers] = useState<PteroSubuser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PteroSubuser | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Add / Edit modal
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingUser, setEditingUser] = useState<PteroSubuser | null>(null);
  const [email, setEmail] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setSubusers(await listSubusers(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load subusers');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreateModal = () => {
    setModalMode('create');
    setEditingUser(null);
    setEmail('');
    setSelectedPerms(new Set(['control.console']));
  };

  const openEditModal = (u: PteroSubuser) => {
    setModalMode('edit');
    setEditingUser(u);
    setEmail(u.email);
    setSelectedPerms(new Set(u.permissions));
  };

  const togglePerm = (perm: string) => {
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(perm)) next.delete(perm);
      else next.add(perm);
      return next;
    });
  };

  const toggleGroup = (perms: string[]) => {
    const allChecked = perms.every((p) => selectedPerms.has(p));
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      perms.forEach((p) => (allChecked ? next.delete(p) : next.add(p)));
      return next;
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const perms = Array.from(selectedPerms);
      if (modalMode === 'create') {
        await createUser(id, email.trim(), perms);
      } else if (modalMode === 'edit' && editingUser) {
        await updateUser(id, editingUser.uuid, perms);
      }
      setModalMode(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save subuser');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteSubuser(id, deleteTarget.uuid);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove subuser');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ServerShell sectionTitle="Users">
      {() => (
        <div className="space-y-4 seprator-fade-up">
          <div className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h1 className="font-display text-base font-bold text-seprator-text">Subusers</h1>
              <p className="text-xs text-seprator-muted">Users with delegated access and permissions on this server</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={load}
                className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Subuser</span>
              </button>
            </div>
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
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-seprator-surface" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-28 rounded bg-seprator-surface" />
                      <div className="h-2.5 w-40 rounded bg-seprator-surface" />
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <div className="h-5 w-16 rounded bg-seprator-surface" />
                    <div className="h-5 w-20 rounded bg-seprator-surface" />
                    <div className="h-5 w-14 rounded bg-seprator-surface" />
                  </div>
                </div>
              ))}
            </div>
          ) : subusers.length === 0 ? (
            <div className="seprator-glass flex flex-col items-center gap-2 p-10 text-center text-xs text-seprator-muted">
              <Users className="h-6 w-6 text-seprator-subtle" />
              <span>No subusers added to this server.</span>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {subusers.map((u) => (
                <div key={u.uuid} className="seprator-glass space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={u.image}
                        alt={u.username}
                        className="h-9 w-9 rounded-full border border-seprator-border object-cover"
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-seprator-text">{u.username}</h3>
                        <p className="text-xs text-seprator-muted">{u.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          u['2fa_enabled']
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {u['2fa_enabled'] ? <ShieldCheck className="h-3 w-3" /> : <ShieldOff className="h-3 w-3" />}
                        2FA
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        title="Edit permissions"
                        className="seprator-btn rounded-md border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-seprator-primary hover:text-seprator-text"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        title="Remove subuser"
                        className="seprator-btn rounded-md border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-red-500/50 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-seprator-muted">
                      <span>Permissions ({u.permissions.length})</span>
                      <span>Added {new Date(u.created_at).toLocaleDateString()}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {u.permissions.slice(0, 8).map((perm) => (
                        <span
                          key={perm}
                          className="rounded border border-seprator-border bg-seprator-surface px-1.5 py-0.5 font-mono text-[10px] text-seprator-muted"
                        >
                          {perm}
                        </span>
                      ))}
                      {u.permissions.length > 8 && (
                        <span className="rounded bg-seprator-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-seprator-primary">
                          +{u.permissions.length - 8} more
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {modalMode &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleSaveUser}
                  className="seprator-glass flex max-h-[88vh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-seprator-border px-5 py-3.5">
                    <h2 className="font-display text-sm font-bold text-seprator-text">
                      {modalMode === 'create' ? 'Invite Subuser' : `Edit Permissions — ${editingUser?.username}`}
                    </h2>
                    <button type="button" onClick={() => setModalMode(null)} className="text-seprator-muted hover:text-seprator-text">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="seprator-terminal-scroll flex-1 space-y-4 overflow-y-auto p-5">
                    {modalMode === 'create' && (
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-seprator-muted">User Email</label>
                        <input
                          type="email"
                          required
                          autoFocus
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="teammate@example.com"
                          className="seprator-input w-full"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-seprator-text">
                        Permissions ({selectedPerms.size} / {ALL_PERMS.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPerms(
                            selectedPerms.size === ALL_PERMS.length ? new Set() : new Set(ALL_PERMS)
                          )
                        }
                        className="text-seprator-cyan hover:underline"
                      >
                        {selectedPerms.size === ALL_PERMS.length ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    <div className="space-y-3">
                      {PERMISSION_GROUPS.map((g) => (
                        <div key={g.group} className="rounded-lg border border-seprator-border bg-seprator-surface/40 p-3 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-seprator-text">{g.group}</span>
                            <button
                              type="button"
                              onClick={() => toggleGroup(g.perms)}
                              className="text-[11px] text-seprator-muted hover:text-seprator-text"
                            >
                              Toggle group
                            </button>
                          </div>
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {g.perms.map((p) => (
                              <label key={p} className="inline-flex items-center gap-2 text-[11px] text-seprator-muted cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selectedPerms.has(p)}
                                  onChange={() => togglePerm(p)}
                                  className="seprator-checkbox"
                                />
                                <span className="font-mono">{p}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-seprator-border px-5 py-3">
                    <button
                      type="button"
                      onClick={() => setModalMode(null)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="seprator-btn rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : modalMode === 'create' ? 'Invite User' : 'Save Permissions'}
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          <ConfirmModal
            open={Boolean(deleteTarget)}
            title="Remove Subuser"
            description={`Remove subuser "${deleteTarget?.username ?? ''}" from this server?`}
            confirmLabel="Remove User"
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

export default UsersPage;
