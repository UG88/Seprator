import { useState } from 'react';

type Row = Record<string, unknown>;
type Props = { addon: string; draft: string; change: (text: string) => void };
const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};

function IdList({ label, initial, save }: { label: string; initial: unknown; save: (ids: string[]) => void }) {
  const [editing, setText] = useState<string | null>(null);
  const text = editing ?? (Array.isArray(initial) ? initial.join(', ') : '');
  return <label>{label}<input aria-label={label} className="seprator-input w-full" value={text} onBlur={() => setText(null)} onChange={e => {
    setText(e.target.value); save(e.target.value.split(',').map(v => v.trim()).filter(Boolean));
  }} /></label>;
}

export function NativeAddonOptions({ addon, draft, change }: Props) {
  let config: Row;
  try { config = object(JSON.parse(draft)); } catch { return null; }
  const write = (key: string, value: unknown) => change(JSON.stringify({ ...config, [key]: value }, null, 2));
  if (addon === 'console-log-upload') return <label className="block text-sm"><input type="checkbox" checked={config.assistant_enabled === true} onChange={e => write('assistant_enabled', e.target.checked)} /> Enable local console diagnostics
    <span className="mt-1 block text-xs text-seprator-muted">Uses the model named by SEPRATOR_LOCAL_CONSOLE_MODEL on the sidecar host.</span></label>;
  if (addon === 'server-splitter') return <p className="text-xs text-seprator-muted">Server splitting requires the sidecar’s SEPRATOR_SPLITTER_APPLICATION_TOKEN. Administrators manage splits on the parent server.</p>;
  const dns = addon === 'subdomain-manager';
  if (!dns && addon !== 'minecraft-mod-installer' && addon !== 'minecraft-plugin-installer') return null;
  const key = dns ? 'domains' : 'profiles';
  const rows: Row[] = Array.isArray(config[key]) ? config[key].map(object) : [];
  const loaders = addon === 'minecraft-mod-installer' ? ['fabric', 'forge', 'neoforge', 'quilt'] : ['paper', 'purpur', 'spigot', 'bukkit', 'velocity', 'waterfall', 'bungeecord', 'sponge'];
  const setRow = (index: number, patch: Row) => write(key, rows.map((r, n) => n === index ? { ...r, ...patch } : r));
  return <div className="space-y-2 text-xs">
    {dns && <label>DNS records per server<input className="seprator-input w-full" type="number" min={0} max={100} value={Number(config.limit ?? 5)} onChange={e => write('limit', Number(e.target.value))} /></label>}
    {rows.map((r,index) => {
      const scope = object(r.server_compatibility);
      return <fieldset key={dns ? String(r.id) : index} className="space-y-2 rounded-md border border-seprator-border p-3">
        {dns ? <>
          <label className="block">Domain<input className="seprator-input w-full" value={String(r.domain ?? '')} onChange={e => setRow(index, { domain: e.target.value.toLowerCase() })} /></label>
          <label className="block">Cloudflare zone ID<input className="seprator-input seprator-private w-full" value={String(r.zone_id ?? '')} onChange={e => setRow(index, { zone_id: e.target.value.trim() })} /></label>
          <label className="block">SRV service (optional)<input className="seprator-input w-full" placeholder="_minecraft._tcp" value={String(r.service ?? '')} onChange={e => setRow(index, { service: e.target.value || undefined })} /></label>
        </> : <div className="grid grid-cols-2 gap-2">
          <label>Loader<select className="seprator-input w-full" value={String(r.loader ?? '')} onChange={e => setRow(index, { loader: e.target.value })}>{loaders.map(l => <option key={l}>{l}</option>)}</select></label>
          <label>Minecraft version<input className="seprator-input w-full" value={String(r.game_version ?? '')} onChange={e => setRow(index, { game_version: e.target.value.trim() })} /></label></div>}
        <div className="grid grid-cols-2 gap-2">
          <IdList label="Egg IDs or UUIDs" initial={scope.egg_ids} save={ids => setRow(index, { server_compatibility: { ...scope, egg_ids: ids } })} />
          <IdList label="Nest IDs or UUIDs" initial={scope.nest_ids} save={ids => setRow(index, { server_compatibility: { ...scope, nest_ids: ids } })} />
        </div>
        <button type="button" onClick={() => write(key, rows.filter((_, n) => n !== index))}>Remove {dns ? 'domain' : 'profile'}</button>
      </fieldset>;
    })}
    <button type="button" className="rounded border border-seprator-border px-2 py-1" onClick={() => write(key, [...rows, dns ? { id: Math.max(0, ...rows.map(r => Number(r.id) || 0)) + 1, domain: '', zone_id: '' } : { loader: loaders[0], game_version: '', server_compatibility: { egg_ids: [] } }])}>Add {dns ? 'domain' : 'loader profile'}</button>
    <p className="text-seprator-muted">{dns ? 'Enter the API token on the sidecar as SEPRATOR_CLOUDFLARE_DNS_TOKEN. Keep domains configured while they have active records.' : 'Match each server to one loader profile using comma-separated egg or nest IDs.'}</p>
  </div>;
}
