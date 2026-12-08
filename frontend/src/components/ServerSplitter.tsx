import { useState } from 'react';
import { pteroFetch } from '../api/pterodactyl';
import { ConfirmModal } from './ConfirmModal';

type Budget = { memory: number; disk: number; cpu: number };
type Split = { request_id: string; name: string; allocation: number; budget: Budget; expected: Budget };
type Overview = { budget: Budget; allocations: { id: number; ip: string; port: number }[]; history: { request: Split; started_at: string; child: string | null }[] };
const fields = [['memory', 'RAM (MiB)'], ['disk', 'Disk (MiB)'], ['cpu', 'CPU (%)']] as const;
export function ServerSplitter({ serverId }: { serverId: string }) {
  const url = '/api/seprator/servers/' + encodeURIComponent(serverId) + '/addons/splitter';
  const [view, setView] = useState<Overview | null>(null);
  const [budget, setBudget] = useState<Budget>({ memory: 0, disk: 0, cpu: 0 });
  const [allocation, setAllocation] = useState('');
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState<Split | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reload = async () => {
    const data = await pteroFetch<Overview>(url); setView(data);
    setAllocation(old => data.allocations.some(a => String(a.id) === old) ? old : String(data.allocations[0]?.id ?? ''));
  };
  const run = async (request?: Split) => {
    setBusy(true); setError('');
    try {
      if (request) await pteroFetch(url, { method: 'POST', body: JSON.stringify(request) });
      await reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not complete split request.'); if (request) { try { await reload(); } catch { setView(null); } } }
    finally { setBusy(false); setConfirm(null); }
  };
  const pending = view?.history.find(job => !job.child);
  return <section className="mt-3 space-y-2 border-t border-seprator-border pt-3 text-xs">
    <button type="button" disabled={busy} onClick={() => void run()}>{view ? 'Refresh split status' : 'Manage server splits'}</button>
    {view && <>
      <p>Parent limits · {view.budget.memory} MiB RAM · {view.budget.disk} MiB disk · {view.budget.cpu}% CPU</p>
      {view.history.map(job => <div key={job.request.request_id}><strong>{job.request.name}</strong> · {new Date(job.started_at).toLocaleDateString()} · {job.child ? <span>Child {job.child}</span> : <button type="button" disabled={busy} onClick={() => setConfirm(job.request)}>Resume pending split</button>}</div>)}
      {!pending && <form className="space-y-2" onSubmit={e => { e.preventDefault(); setConfirm({ request_id: crypto.randomUUID(), name: name.trim(), allocation: Number(allocation), budget, expected: view.budget }); }}>
        <label className="block">Child server name<input className="seprator-input w-full" required maxLength={64} value={name} disabled={busy} onChange={e => setName(e.target.value)} /></label>
        <div className="grid grid-cols-3 gap-2">{fields.map(([key,label]) => <label key={key}>{label}<input type="number" className="seprator-input w-full" required min={1} max={view.budget[key] - 1} value={budget[key] || ''} disabled={busy} onChange={e => setBudget(old => ({ ...old, [key]: Number(e.target.value) }))} /></label>)}</div>
        <label className="block">Free node allocation<select className="seprator-input seprator-private w-full" value={allocation} disabled={busy} onChange={e => setAllocation(e.target.value)}>{view.allocations.map(a => <option key={a.id} value={a.id}>{a.ip}:{a.port}</option>)}</select></label>
        <button disabled={busy || !allocation || fields.some(([k]) => view.budget[k] <= 1)}>Review split</button>
      </form>}
    </>}
    {error && <p role="alert">{error}</p>}
    <ConfirmModal open={!!confirm} title="Split parent server resources?" description={confirm ? 'Reserve ' + confirm.budget.memory + ' MiB RAM, ' + confirm.budget.disk + ' MiB disk and ' + confirm.budget.cpu + '% CPU for ' + confirm.name + '. The child uses the same owner and egg with its default variables. Stop the parent before continuing.' : ''} confirmLabel="Provision child" loading={busy} onCancel={() => setConfirm(null)} onConfirm={() => { if (confirm) void run(confirm); }} />
  </section>;
}
