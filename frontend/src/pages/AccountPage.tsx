import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Mail,
  Plus,
  Shield,
  Terminal,
  Trash2,
  User,
} from 'lucide-react';
import {
  PteroAccount,
  PteroApiKey,
  PteroSshKey,
  createApiKey,
  createSshKey,
  deleteApiKey,
  deleteSshKey,
  getAccount,
  listApiKeys,
  listSshKeys,
  updateAccountEmail,
  updateAccountPassword,
} from '../api/pterodactyl';
import { ConfirmModal } from '../components/ConfirmModal';
import { useAddons } from '../context/AddonsContext';

export const AccountPage: React.FC = () => {
  const { addons } = useAddons();
  const emailUpdateEnabled = addons.some((addon) => addon.id === 'account-info-update' && addon.enabled);
  const [account, setAccount] = useState<PteroAccount | null>(null);
  const [apiKeys, setApiKeys] = useState<PteroApiKey[]>([]);
  const [sshKeys, setSshKeys] = useState<PteroSshKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Email form
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // API key form
  const [apiDesc, setApiDesc] = useState('');
  const [apiIps, setApiIps] = useState('');
  const [creatingApiKey, setCreatingApiKey] = useState(false);
  const [newSecretToken, setNewSecretToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // SSH key form
  const [sshName, setSshName] = useState('');
  const [sshPubKey, setSshPubKey] = useState('');
  const [creatingSshKey, setCreatingSshKey] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'api'; id: string; label: string }
    | { kind: 'ssh'; id: string; label: string }
    | null
  >(null);
  const [deletingKey, setDeletingKey] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [acc, keys, ssh] = await Promise.all([getAccount(), listApiKeys(), listSshKeys()]);
      setAccount(acc);
      setNewEmail(acc.email);
      setApiKeys(keys);
      setSshKeys(ssh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load account details');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    setError(null);
    setNotice(null);
    try {
      await updateAccountEmail(newEmail.trim(), emailPassword);
      setEmailPassword('');
      setNotice('Email address updated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update email');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setError(null);
    setNotice(null);
    try {
      await updateAccountPassword(currentPassword, newPassword, confirmPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiDesc.trim()) return;
    setCreatingApiKey(true);
    setError(null);
    try {
      const ips = apiIps
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await createApiKey(apiDesc.trim(), ips);
      setNewSecretToken(created.secret_token ?? null);
      setApiDesc('');
      setApiIps('');
      setApiKeys(await listApiKeys());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create API key');
    } finally {
      setCreatingApiKey(false);
    }
  };

  const handleConfirmDeleteKey = async () => {
    if (!pendingDelete) return;
    setDeletingKey(true);
    setError(null);
    try {
      if (pendingDelete.kind === 'api') {
        await deleteApiKey(pendingDelete.id);
        setApiKeys(await listApiKeys());
      } else {
        await deleteSshKey(pendingDelete.id);
        setSshKeys(await listSshKeys());
      }
      setPendingDelete(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pendingDelete.kind === 'api'
            ? 'Failed to delete API key'
            : 'Failed to remove SSH key'
      );
    } finally {
      setDeletingKey(false);
    }
  };

  const handleCreateSshKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sshName.trim() || !sshPubKey.trim()) return;
    setCreatingSshKey(true);
    setError(null);
    try {
      await createSshKey(sshName.trim(), sshPubKey.trim());
      setSshName('');
      setSshPubKey('');
      setSshKeys(await listSshKeys());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add SSH key');
    } finally {
      setCreatingSshKey(false);
    }
  };

  // SSH key delete handled via ConfirmModal in handleConfirmDeleteKey

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="seprator-glass h-20 p-5" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="seprator-glass h-56 p-5" />
          <div className="seprator-glass h-56 p-5" />
        </div>
        <div className="seprator-glass h-44 p-5" />
        <div className="seprator-glass h-44 p-5" />
      </div>
    );
  }

  return (
    <div className="space-y-6 seprator-fade-up">
      {/* Profile Header */}
      <div className="seprator-glass flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-seprator-primary/20 text-seprator-primary">
            <User className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-bold text-seprator-text">
                {account?.username ?? 'Account'}
              </h1>
              {account?.admin && (
                <span className="rounded-full bg-seprator-primary/20 px-2 py-0.5 text-[10px] font-semibold text-seprator-primary">
                  Admin
                </span>
              )}
            </div>
            <p className="text-xs text-seprator-muted">
              {account?.first_name} {account?.last_name} · {account?.email}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-seprator-border bg-seprator-surface px-3 py-1 font-mono text-[11px] text-seprator-muted">
          Locale: {account?.language ?? 'en'}
        </span>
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

      {/* Email & Password */}
      <div className="grid gap-4 lg:grid-cols-2">
        {emailUpdateEnabled ? <form onSubmit={handleUpdateEmail} className="seprator-glass space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-seprator-cyan" />
            <h2 className="font-display text-sm font-bold text-seprator-text">Update Email</h2>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-seprator-muted">New Email Address</label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="seprator-input w-full"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-seprator-muted">Current Password</label>
            <input
              type="password"
              required
              value={emailPassword}
              onChange={(e) => setEmailPassword(e.target.value)}
              className="seprator-input w-full"
            />
          </div>
          <button
            type="submit"
            disabled={savingEmail}
            className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
          >
            <span>{savingEmail ? 'Updating...' : 'Update Email'}</span>
          </button>
        </form> : <section className="seprator-glass p-5"><h2 className="font-display text-sm font-bold text-seprator-text">Email changes are disabled</h2><p className="mt-1 text-xs text-seprator-muted">A panel administrator has disabled the Account Info Update addon.</p></section>}

        <form onSubmit={handleUpdatePassword} className="seprator-glass space-y-3 p-5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-seprator-primary" />
            <h2 className="font-display text-sm font-bold text-seprator-text">Update Password</h2>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-seprator-muted">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="seprator-input w-full"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-seprator-muted">New Password</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="seprator-input w-full"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-seprator-muted">Confirm Password</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="seprator-input w-full"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingPassword}
            className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
          >
            <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
          </button>
        </form>
      </div>

      {/* API Keys */}
      <div className="seprator-glass space-y-4 p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-seprator-cyan" />
          <h2 className="font-display text-sm font-bold text-seprator-text">API Keys</h2>
        </div>

        {newSecretToken && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-emerald-300">Copy your new API key now — it will not be shown again:</p>
              <p className="truncate font-mono text-seprator-text">{newSecretToken}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(newSecretToken);
                setCopiedToken(true);
                setTimeout(() => setCopiedToken(false), 1800);
              }}
              className="seprator-btn inline-flex items-center gap-1 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs text-seprator-text"
            >
              {copiedToken ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>Copy</span>
            </button>
          </div>
        )}

        <form onSubmit={handleCreateApiKey} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <input
            type="text"
            required
            value={apiDesc}
            onChange={(e) => setApiDesc(e.target.value)}
            placeholder="Description (e.g. CI/CD Deploy)"
            className="seprator-input"
          />
          <input
            type="text"
            value={apiIps}
            onChange={(e) => setApiIps(e.target.value)}
            placeholder="Allowed IPs (comma-separated, optional)"
            className="seprator-input font-mono"
          />
          <button
            type="submit"
            disabled={creatingApiKey || !apiDesc.trim()}
            className="seprator-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{creatingApiKey ? 'Creating...' : 'Create Key'}</span>
          </button>
        </form>

        {apiKeys.length === 0 ? (
          <p className="text-xs text-seprator-muted">No API keys created.</p>
        ) : (
          <div className="divide-y divide-seprator-border rounded-lg border border-seprator-border">
            {apiKeys.map((k) => (
              <div key={k.identifier} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <div>
                  <p className="font-semibold text-seprator-text">{k.description}</p>
                  <p className="font-mono text-[11px] text-seprator-muted">
                    {k.identifier} · Created {new Date(k.created_at).toLocaleDateString()}
                    {k.last_used_at ? ` · Last used ${new Date(k.last_used_at).toLocaleDateString()}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPendingDelete({
                      kind: 'api',
                      id: k.identifier,
                      label: k.description || k.identifier,
                    })
                  }
                  className="seprator-btn rounded-md p-1.5 text-seprator-muted hover:bg-red-500/15 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SSH Keys */}
      <div className="seprator-glass space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-seprator-primary" />
          <h2 className="font-display text-sm font-bold text-seprator-text">SSH Keys</h2>
        </div>

        <form onSubmit={handleCreateSshKey} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[240px_1fr]">
            <input
              type="text"
              required
              value={sshName}
              onChange={(e) => setSshName(e.target.value)}
              placeholder="Key Name (e.g. Laptop)"
              className="seprator-input"
            />
            <input
              type="text"
              required
              value={sshPubKey}
              onChange={(e) => setSshPubKey(e.target.value)}
              placeholder="ssh-ed25519 AAAA..."
              className="seprator-input font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={creatingSshKey || !sshName.trim() || !sshPubKey.trim()}
            className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{creatingSshKey ? 'Adding...' : 'Add SSH Key'}</span>
          </button>
        </form>

        {sshKeys.length === 0 ? (
          <p className="text-xs text-seprator-muted">No SSH keys added.</p>
        ) : (
          <div className="divide-y divide-seprator-border rounded-lg border border-seprator-border">
            {sshKeys.map((s) => (
              <div key={s.fingerprint} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-seprator-text">{s.name}</p>
                  <p className="truncate font-mono text-[11px] text-seprator-muted">
                    {s.fingerprint} · Added {new Date(s.created_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPendingDelete({
                      kind: 'ssh',
                      id: s.fingerprint,
                      label: s.name,
                    })
                  }
                  className="seprator-btn rounded-md p-1.5 text-seprator-muted hover:bg-red-500/15 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.kind === 'api' ? 'Revoke API Key' : 'Remove SSH Key'}
        description={
          pendingDelete?.kind === 'api'
            ? `Revoke API key "${pendingDelete.label}"? Any integrations using this token will stop working.`
            : `Remove SSH key "${pendingDelete?.label ?? ''}" from your account?`
        }
        confirmLabel={pendingDelete?.kind === 'api' ? 'Revoke Key' : 'Remove Key'}
        variant="danger"
        loading={deletingKey}
        onConfirm={handleConfirmDeleteKey}
        onCancel={() => !deletingKey && setPendingDelete(null)}
      />
    </div>
  );
};

export default AccountPage;
