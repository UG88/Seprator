import { useState } from 'react';
import { Link } from 'react-router-dom';
import { pteroFetch } from '../api/pterodactyl';
import { ConfirmModal } from './ConfirmModal';

interface Pin { configured: string; editable: boolean }

export function BedrockVersion({ serverId, serverName }: { serverId: string; serverName: string }) {
  const url = `/api/seprator/servers/${encodeURIComponent(serverId)}/addons/bedrock/version`;
  const [pin, setPin] = useState<Pin | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function run(action: 'load' | 'save' | 'install') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'install' && pin) {
        await pteroFetch(`${url}/install`, {
          method: 'POST', body: JSON.stringify({ expected: pin.configured, confirm_server: serverId }),
        });
        setSubmitted(true);
        setNotice('The panel accepted the reinstall. Check server activity and the startup console to verify the installed version.');
      } else {
        const options = action === 'save' && pin ? {
          method: 'PUT', body: JSON.stringify({ version: draft.trim(), expected: pin.configured }),
        } : {};
        const current = await pteroFetch<Pin>(url, options);
        setPin(current);
        setDraft(current.configured);
        setSubmitted(false);
        if (action === 'save') setNotice('Version pin saved for the next egg installation.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The panel could not complete the version operation.');
    } finally {
      setConfirm(false);
      setBusy(false);
    }
  }

  return <section className="mt-3 space-y-2 border-t border-seprator-border pt-3 text-xs">
    <button type="button" disabled={busy} onClick={() => void run('load')} className="rounded border border-seprator-border px-2.5 py-1.5">
      {pin ? 'Reload saved version' : 'Load version settings'}
    </button>
    {pin && <>
      <label className="block">Bedrock installer version
        <input value={draft} onChange={(e) => setDraft(e.target.value)} disabled={busy || !pin.editable} className="seprator-input mt-1 w-full" />
      </label>
      <p className="text-seprator-muted">{pin.editable ? 'Enter latest or a numeric release supported by this egg.' : 'This egg exposes its version pin as read-only.'}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !pin.editable || !draft.trim() || draft.trim() === pin.configured}
          onClick={() => void run('save')} className="rounded border border-seprator-border px-2.5 py-1.5 disabled:opacity-50">Save version pin</button>
        <button type="button" disabled={busy || submitted || !pin.configured || draft.trim() !== pin.configured}
          onClick={() => setConfirm(true)} className="rounded border border-amber-500/50 px-2.5 py-1.5 text-amber-300 disabled:opacity-50">Run egg installer</button>
      </div>
    </>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="text-rose-400">{error}</p>}
    <ConfirmModal open={confirm} title={`Reinstall ${serverName}?`}
      description={`The panel will run this egg’s installation script with BEDROCK_VERSION set to ${pin?.configured}. The installer can replace server files. Stop the server and check your backup before continuing.`}
      loading={busy} confirmLabel="Reinstall server" onCancel={() => setConfirm(false)} onConfirm={() => void run('install')}>
      <Link className="mt-3 inline-block text-xs text-seprator-primary underline" to={`/server/${encodeURIComponent(serverId)}/backups`}>Review server backups</Link>
    </ConfirmModal>
  </section>;
}
