import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, Check, Copy, HardDrive, Save } from 'lucide-react';
import { PteroServer, reinstallServer, renameServer } from '../../api/pterodactyl';
import { ServerShell } from '../../components/ServerShell';
import { ConfirmModal } from '../../components/ConfirmModal';

interface SettingsBodyProps {
  serverId: string;
  server: PteroServer | null;
  loading: boolean;
  reload: () => void;
}

const SettingsBody: React.FC<SettingsBodyProps> = ({ serverId, server, loading, reload }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reinstalling, setReinstalling] = useState(false);
  const [confirmReinstall, setConfirmReinstall] = useState(false);
  const [copiedSftp, setCopiedSftp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (server) {
      setName(server.name);
      setDescription(server.description ?? '');
    }
  }, [server]);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await renameServer(serverId, name.trim(), description);
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename server');
    } finally {
      setSaving(false);
    }
  };

  const handleReinstall = async () => {
    setReinstalling(true);
    setError(null);
    setMessage(null);
    try {
      await reinstallServer(serverId);
      setConfirmReinstall(false);
      setMessage('Server reinstallation has been queued.');
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reinstall server');
    } finally {
      setReinstalling(false);
    }
  };

  const sftpAddress = server ? `sftp://${server.sftp_details.ip}:${server.sftp_details.port}` : '';

  const copySftp = async () => {
    if (!sftpAddress) return;
    await navigator.clipboard.writeText(sftpAddress);
    setCopiedSftp(true);
    setTimeout(() => setCopiedSftp(false), 1800);
  };

  if (loading && !server) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="seprator-glass h-56 p-5" />
          <div className="seprator-glass h-56 p-5" />
        </div>
        <div className="seprator-glass h-24 p-5" />
      </div>
    );
  }

  return (
    <div className="space-y-4 seprator-fade-up">
      {error && (
        <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="seprator-glass border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          {message}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleRename} className="seprator-glass space-y-4 p-5">
          <div>
            <h2 className="font-display text-sm font-bold text-seprator-text">Server Details</h2>
            <p className="text-xs text-seprator-muted">Update the display name and description</p>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-seprator-muted">Server Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="seprator-input w-full"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-seprator-muted">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="seprator-input w-full resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
          >
            {saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? 'Saving...' : saved ? 'Saved' : 'Save Details'}</span>
          </button>
        </form>

        <div className="seprator-glass space-y-4 p-5">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-seprator-cyan" />
            <div>
              <h2 className="font-display text-sm font-bold text-seprator-text">SFTP Details</h2>
              <p className="text-xs text-seprator-muted">Connect with your panel account password</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <span className="text-[11px] text-seprator-muted">Server Address</span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={sftpAddress}
                  className="seprator-private seprator-input flex-1 font-mono"
                />
                <button
                  type="button"
                  onClick={copySftp}
                  className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface p-2 text-seprator-muted hover:border-seprator-primary hover:text-seprator-text"
                >
                  {copiedSftp ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-seprator-border bg-seprator-surface/50 p-3 font-mono text-[11px] text-seprator-muted">
              Server Identifier: <span className="text-seprator-text">{server?.identifier}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="seprator-glass flex flex-wrap items-center justify-between gap-4 border-red-500/30 p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div>
            <h2 className="font-display text-sm font-bold text-seprator-text">Reinstall Server</h2>
            <p className="text-xs text-seprator-muted">
              Re-runs the egg installation script. Some files may be deleted or overwritten.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={reinstalling}
          onClick={() => setConfirmReinstall(true)}
          className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/25 disabled:opacity-50"
        >
          <span>{reinstalling ? 'Reinstalling...' : 'Reinstall Server'}</span>
        </button>
      </div>

      <ConfirmModal
        open={confirmReinstall}
        title="Reinstall Server"
        description="Reinstalling your server will stop it and re-run the installation script. Some files may be deleted or overwritten during this process."
        confirmLabel="Yes, Reinstall"
        variant="danger"
        loading={reinstalling}
        onConfirm={handleReinstall}
        onCancel={() => !reinstalling && setConfirmReinstall(false)}
      />
    </div>
  );
};

export const ServerSettingsPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  return (
    <ServerShell sectionTitle="Settings">
      {({ server, loading, reload }) => (
        <SettingsBody serverId={id} server={server} loading={loading} reload={reload} />
      )}
    </ServerShell>
  );
};

export default ServerSettingsPage;
