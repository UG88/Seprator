import { useState } from 'react';
import { pteroFetch } from '../api/pterodactyl';

interface Manifest {
  path: string;
  revision: string;
  mods: Record<string, unknown>[];
}

export function ReforgerMods({ serverId }: { serverId: string }) {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const endpoint = `/api/seprator/servers/${encodeURIComponent(serverId)}/addons/reforger/mods`;
  const dirty = manifest !== null && draft !== JSON.stringify(manifest.mods, null, 2);

  async function request(save: boolean) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      let options: RequestInit = {};
      if (save && manifest) {
        const mods: unknown = JSON.parse(draft);
        if (!Array.isArray(mods)) throw new Error('Enter a JSON array of Workshop mods.');
        options = { method: 'PUT', body: JSON.stringify({ path: manifest.path, revision: manifest.revision, mods }) };
      }
      const result = await pteroFetch<Manifest>(endpoint, options);
      setManifest(result);
      setDraft(JSON.stringify(result.mods, null, 2));
      if (save) setMessage('Saved. Reforger will read this mod list the next time the server starts.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The mod list could not be loaded or saved.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="mt-3 space-y-2 border-t border-seprator-border pt-3 text-xs">
    {manifest && <label className="block text-seprator-text">
      Workshop mods in {manifest.path}
      <span className="my-1 block text-seprator-muted">Paste a Workshop mod list or edit its entries in load order. Include dependencies in the list. Each entry needs a modId and can include a version pin.</span>
      <textarea spellCheck={false} disabled={busy} value={draft} onChange={(event) => setDraft(event.target.value)}
        className="seprator-input mt-1 h-48 w-full font-mono" />
    </label>}
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} className="rounded border border-seprator-border px-2.5 py-1.5"
        onClick={() => { if (!dirty || window.confirm('Discard your mod list edits and load the current server configuration?')) void request(false); }}>
        {manifest ? 'Reload from server' : 'Load Workshop mods'}
      </button>
      {manifest && <button type="button" disabled={busy || !dirty} onClick={() => void request(true)}
        className="rounded bg-seprator-primary px-2.5 py-1.5 text-white disabled:opacity-50">Save mod list</button>}
    </div>
    {busy && <p role="status">Contacting the server…</p>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" className="text-rose-400">{error}</p>}
  </section>;
}
