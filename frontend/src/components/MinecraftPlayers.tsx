import { useState } from 'react';
import { pteroFetch } from '../api/pterodactyl';
import { ConfirmModal } from './ConfirmModal';

type Player = { name: string; uuid: string; operator: boolean; banned: boolean; whitelisted: boolean };
const actions = { kick: 'Kick', ban: 'Ban', pardon: 'Pardon', whitelist_add: 'Add to whitelist', whitelist_remove: 'Remove from whitelist', op: 'Grant operator', deop: 'Remove operator' };
export function MinecraftPlayers({ serverId }: { serverId: string }) {
  const url = '/api/seprator/servers/' + encodeURIComponent(serverId) + '/addons/minecraft/players';
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [name, setName] = useState('');
  const [action, setAction] = useState<keyof typeof actions>('kick');
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const chosen = players?.find(p => p.name.toLowerCase() === name.toLowerCase());
  const run = async (fn: () => Promise<void>) => {
    setMessage(''); setBusy(true);
    try { await fn(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Player request failed.'); }
    finally { setBusy(false); setConfirm(false); }
  };
  return <section className="mt-3 space-y-2 border-t border-seprator-border pt-3 text-xs">
    <button type="button" disabled={busy} onClick={() => void run(async () => { const data = await pteroFetch<{ players: Player[] }>(url); setPlayers(data.players.sort((a, b) => a.name.localeCompare(b.name))); setStats(null); })}>{players ? 'Refresh known players' : 'Manage players'}</button>
    {players && <>
      <p>{players.length} known players from the server’s saved lists</p>
      <label className="block">Player name<input className="seprator-input mt-1 w-full" value={name} disabled={busy} maxLength={16} list="java-player-history" onChange={e => { setName(e.target.value); setStats(null); }} /></label>
      <datalist id="java-player-history">{players.map(p => <option key={p.uuid} value={p.name} />)}</datalist>
      {chosen && <div className="space-y-1"><p>{[chosen.operator && 'Operator', chosen.banned && 'Banned', chosen.whitelisted && 'Whitelisted'].filter(Boolean).join(' · ') || 'Standard player'}</p>
        <button type="button" disabled={busy} onClick={() => void run(async () => setStats(await pteroFetch<Record<string, number>>(url + '/' + chosen.uuid + '/stats')))}>Load saved statistics</button></div>}
      {stats && <dl className="max-h-48 overflow-auto">{Object.entries(stats).map(([key, value]) => <div key={key} className="flex justify-between gap-2"><dt>{key.replace('minecraft:', '').replace(/_/g, ' ')}</dt><dd>{value.toLocaleString()}</dd></div>)}</dl>}
      <div className="flex gap-2"><select className="seprator-input" aria-label="Player action" disabled={busy} value={action} onChange={e => setAction(e.target.value as keyof typeof actions)}>{Object.entries(actions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        <button type="button" disabled={busy || !/^[A-Za-z0-9_]{1,16}$/.test(name)} onClick={() => setConfirm(true)}>Apply action</button></div>
    </>}
    {message && <p role="status">{message}</p>}
    <ConfirmModal open={confirm} title={actions[action] + ' · ' + name} description="Send this moderation command to the running Minecraft server?" confirmLabel="Send command" loading={busy} onCancel={() => setConfirm(false)} onConfirm={() => void run(async () => { await pteroFetch(url, { method: 'POST', body: JSON.stringify({ action, name }) }); setMessage('Command sent. Check the server console for the result.'); })} />
  </section>;
}
