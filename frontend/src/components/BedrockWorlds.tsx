import { useRef, useState } from 'react';
import { pteroFetch } from '../api/pterodactyl';

export function BedrockWorlds({ serverId }: { serverId: string }) {
  const endpoint = `/api/seprator/servers/${encodeURIComponent(serverId)}/addons/bedrock/worlds`;
  const [worlds, setWorlds] = useState<string[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [operation, setOperation] = useState<'load' | 'import' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);

  async function load() {
    setOperation('load');
    setError('');
    try {
      const result = await pteroFetch<{ worlds: string[] }>(endpoint);
      setWorlds(result.worlds);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load server worlds.');
    } finally {
      setOperation(null);
    }
  }

  async function importWorld() {
    if (!file || !name.trim()) return;
    setOperation('import');
    setError('');
    setNotice('');
    try {
      await pteroFetch(`${endpoint}/${encodeURIComponent(name.trim())}`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
      });
      setNotice(`Imported /worlds/${name.trim()}. To use it, set level-name in server.properties and restart the server.`);
      setName('');
      setFile(null);
      if (input.current) input.current.value = '';
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not import this world.');
    } finally {
      setOperation(null);
    }
  }

  return <section className="mt-3 space-y-3 border-t border-seprator-border pt-3 text-xs">
    <button type="button" disabled={!!operation} onClick={load} className="rounded border border-seprator-border px-2.5 py-1.5">
      {operation === 'load' ? 'Loading worlds…' : worlds ? 'Refresh world folders' : 'Manage Bedrock worlds'}
    </button>
    {worlds && <>
      {worlds.length > 0 ? <>
        <p className="text-seprator-muted">Stop the server before exporting a world.</p>
        <ul className="space-y-1">{worlds.map((world) => <li key={world} className="flex items-center justify-between gap-2">
          <span className="break-all">{world}</span>
          <a href={`${endpoint}/${encodeURIComponent(world)}`} target="_blank" rel="noreferrer" className="shrink-0 text-seprator-primary underline">Export .mcworld</a>
        </li>)}</ul>
      </> : <p className="text-seprator-muted">No world folders found in /worlds.</p>}
      <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void importWorld(); }}>
        <label className="block">Import a .mcworld file
          <input ref={input} type="file" accept=".mcworld,.zip" required disabled={!!operation} className="mt-1 block w-full"
            onChange={(event) => { const selected = event.target.files?.[0] ?? null; setFile(selected); setName(selected?.name.replace(/\.(mcworld|zip)$/i, '') ?? ''); }} />
        </label>
        <label className="block">New world folder
          <input className="seprator-input mt-1 w-full" value={name} required disabled={!!operation} onChange={(event) => setName(event.target.value)} />
        </label>
        <p className="text-seprator-muted">Up to 1 GiB of unpacked world data. Choose an unused folder name.</p>
        <button type="submit" disabled={!!operation || !file || !name.trim()} className="rounded bg-seprator-primary px-2.5 py-1.5 text-white disabled:opacity-50">
          {operation === 'import' ? 'Importing world…' : 'Import world'}
        </button>
      </form>
    </>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="text-rose-400">{error}</p>}
  </section>;
}
