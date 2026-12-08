import { useState } from 'react';
import { pteroFetch } from '../api/pterodactyl';
import { ConfirmModal } from './ConfirmModal';

type Choice = { id: string; name: string };
type Inventory = { loader: string; game_version: string; files: string[] };
export function MinecraftInstaller({ serverId, kind }: { serverId: string; kind: 'mods' | 'plugins' }) {
  const url = '/api/seprator/servers/' + encodeURIComponent(serverId) + '/addons/minecraft/content/' + kind;
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [query, setQuery] = useState('');
  const [projects, setProjects] = useState<Choice[] | null>(null);
  const [versions, setVersions] = useState<Choice[] | null>(null);
  const [project, setProject] = useState('');
  const [version, setVersion] = useState('');
  const [remove, setRemove] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(action: () => Promise<void>) {
    setBusy(true); setMessage('');
    try { await action(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Request failed.'); }
    finally { setBusy(false); setRemove(''); }
  }
  const refresh = async () => setInventory(await pteroFetch<Inventory>(url));
  const button = 'rounded border border-seprator-border px-2 py-1 disabled:opacity-50';
  return <section className="mt-3 space-y-2 border-t border-seprator-border pt-3 text-xs">
    <button type="button" className={button} disabled={busy} onClick={() => void run(refresh)}>{inventory ? 'Refresh installed JARs' : 'Manage ' + kind}</button>
    {inventory && <>
      <p>{inventory.loader} · Minecraft {inventory.game_version} · /{kind}</p>
      {inventory.files.length === 0 && <p>No JARs installed.</p>}
      {inventory.files.map(file => {
        const isManaged = /^seprator-[a-z0-9]+-[a-z0-9]+\.jar(?:\.disabled)?$/i.test(file);
        const disabled = file.endsWith('.disabled');
        return <div key={file} className="flex items-center gap-2">
          <span className="flex-1 break-all">{file}</span>
          {isManaged && <>
            <button type="button" disabled={busy} className={button} onClick={() => void run(async () => {
              await pteroFetch(url + '/' + encodeURIComponent(file), { method: 'PATCH', body: JSON.stringify({ enabled: disabled }) }); await refresh();
            })}>{disabled ? 'Enable' : 'Disable'}</button>
            <button type="button" disabled={busy} className={button} onClick={() => setRemove(file)}>Remove</button>
          </>}
        </div>;
      })}
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void run(async () => {
        setProjects(null); setVersions(null); setProject(''); setVersion('');
        setProjects((await pteroFetch<{ projects: Choice[] }>(url + '?q=' + encodeURIComponent(query))).projects);
      }); }}>
        <input className="seprator-input min-w-0 flex-1" aria-label="Modrinth search" placeholder={'Search Modrinth ' + kind} maxLength={128} value={query} disabled={busy} onChange={e => setQuery(e.target.value)} />
        <button className={button} disabled={busy}>Search</button>
      </form>
      {projects?.length === 0 && <p>No compatible projects found.</p>}
      {!!projects?.length && <select className="seprator-input w-full" aria-label="Modrinth project" disabled={busy} value={project} onChange={e => {
        const id = e.target.value; setProject(id); setVersions(null); setVersion('');
        if (id) void run(async () => { const result = await pteroFetch<{ versions: Choice[] }>(url + '?project=' + encodeURIComponent(id)); setVersions(result.versions); setVersion(result.versions[0]?.id ?? ''); });
      }}><option value="">Choose project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      {versions?.length === 0 && <p>No matching release builds.</p>}
      {!!versions?.length && <div className="flex gap-2"><select className="seprator-input flex-1" aria-label="Modrinth release" value={version} disabled={busy} onChange={e => setVersion(e.target.value)}>{versions.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
        <button className={button} type="button" disabled={busy || !version} onClick={() => void run(async () => {
          await pteroFetch(url, { method: 'POST', body: JSON.stringify({ version }) }); await refresh(); setMessage('Release installed. Start the server to load it.');
        })}>Install release</button></div>}
    </>}
    {message && <p role="status">{message}</p>}
    <ConfirmModal open={!!remove} title="Remove installed JAR?" description={remove} confirmLabel="Remove" loading={busy} onCancel={() => setRemove('')} onConfirm={() => void run(async () => { await pteroFetch(url + '/' + encodeURIComponent(remove), { method: 'DELETE' }); await refresh(); })} />
  </section>;
}
