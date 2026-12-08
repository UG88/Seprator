import { useState } from 'react';
import { pteroFetch } from '../api/pterodactyl';
import { ConfirmModal } from './ConfirmModal';

interface DnsRecord {
  id: string;
  subdomain: string;
  domain: string;
  allocation: { id: number; ip: string; ip_alias: string | null; port: number } | null;
}
interface Catalog {
  limit: number;
  can_manage: boolean;
  allocations: { id: number; ip: string; ip_alias: string | null; port: number; is_default: boolean }[];
  domains: { id: number; domain: string }[];
  subdomains: { attributes: DnsRecord }[];
}

export function ServerSubdomains({ serverId }: { serverId: string }) {
  const url = `/api/seprator/servers/${encodeURIComponent(serverId)}/addons/subdomains`;
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const allocations = catalog?.allocations ?? [];
  const [domain, setDomain] = useState('');
  const [allocation, setAllocation] = useState('');
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [label, setLabel] = useState('');
  const [removing, setRemoving] = useState<DnsRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function refresh() {
    const result = await pteroFetch<Catalog>(url);
    setCatalog(result);
    setDomain((old) => result.domains.some((d) => String(d.id) === old) ? old : String(result.domains[0]?.id ?? ''));
    setMoves({});
    const items = result.allocations;
    setAllocation((old) => items.some((item) => String(item.id) === old) ? old : String(items.find((item) => item.is_default)?.id ?? items[0]?.id ?? ''));
  }
  async function run(operation?: () => Promise<void>) {
    setBusy(true); setError('');
    try {
      if (operation) await operation();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete the DNS request.');
      if (operation) { try { await refresh(); } catch { setCatalog(null); } }
      if (!operation) setCatalog(null);
    } finally { setBusy(false); setRemoving(null); }
  }
  const options = allocations.map((a) => <option key={a.id} value={a.id}>{a.ip_alias || a.ip}:{a.port}</option>);
  return <section className="mt-3 space-y-3 border-t border-seprator-border pt-3 text-xs">
    <button type="button" disabled={busy} className="rounded border border-seprator-border px-2.5 py-1.5" onClick={() => void run()}>
      {catalog ? 'Refresh DNS records' : 'Manage subdomains'}
    </button>
    {catalog && <>
      <p className="text-seprator-muted">{catalog.subdomains.length} of {catalog.limit} records in use</p>
      {catalog.subdomains.map(({ attributes: record }) => {
        const selection = moves[record.id] ?? String(record.allocation?.id ?? '');
        return <div key={record.id} className="space-y-1 rounded border border-seprator-border p-2">
          <strong className="seprator-private block break-all" tabIndex={0}>{record.subdomain}.{record.domain}</strong>
          <span className="seprator-private" tabIndex={0}>{record.allocation ? `${record.allocation.ip_alias || record.allocation.ip}:${record.allocation.port}` : 'Allocation unavailable'}</span>
          {catalog.can_manage && <div className="flex flex-wrap items-center gap-2">
            <select className="seprator-input seprator-private" aria-label={`Allocation for ${record.subdomain}`} disabled={busy || !options.length} value={selection} onChange={(e) => setMoves((prev) => ({ ...prev, [record.id]: e.target.value }))}>
              <option value="">Choose allocation</option>{options}
            </select>
            <button type="button" disabled={busy || !selection || Number(selection) === record.allocation?.id} onClick={() => void run(() => pteroFetch<void>(`${url}/${record.id}`, { method: 'PATCH', body: JSON.stringify({ allocation: Number(selection) }) }))}>Move record</button>
            <button type="button" disabled={busy} className="text-rose-400" onClick={() => setRemoving(record)}>Delete</button>
          </div>}
        </div>;
      })}
      {catalog.domains.length === 0 ? <p>No DNS domains are configured for this egg.</p> : catalog.can_manage && catalog.subdomains.length < catalog.limit && <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await pteroFetch(url, { method: 'POST', body: JSON.stringify({ subdomain: label, domain: Number(domain), allocation: Number(allocation) }) });
          setLabel('');
        });
      }}>
        <label className="block">Subdomain label<input className="seprator-input mt-1 w-full" minLength={3} maxLength={32} required pattern="[a-zA-Z0-9][a-zA-Z0-9\-]*[a-zA-Z0-9]" value={label} disabled={busy} onChange={(e) => setLabel(e.target.value)} /></label>
        <label className="block">Domain<select className="seprator-input mt-1 w-full" value={domain} disabled={busy} onChange={(e) => setDomain(e.target.value)}>{catalog.domains.map((d) => <option key={d.id} value={d.id}>{d.domain}</option>)}</select></label>
        <label className="block">Allocation<select className="seprator-input seprator-private mt-1 w-full" value={allocation} disabled={busy || !options.length} onChange={(e) => setAllocation(e.target.value)}>{options}</select></label>
        <button type="submit" disabled={busy || !allocation || !domain} className="rounded bg-seprator-primary px-2.5 py-1.5 text-white disabled:opacity-50">Create subdomain</button>
      </form>}
    </>}
    {catalog?.can_manage && !allocations.length && <p>No eligible server allocations are available.</p>}
    {error && <p role="alert" className="text-rose-400">{error}</p>}
    <ConfirmModal open={!!removing} title="Delete DNS record?" description={`Delete ${removing?.subdomain ?? ''}.${removing?.domain ?? ''} from the configured DNS provider? Clients using this address may lose access.`}
      loading={busy} confirmLabel="Delete record" onCancel={() => setRemoving(null)} onConfirm={() => { if (removing) void run(() => pteroFetch<void>(`${url}/${removing.id}`, { method: 'DELETE' })); }} />
  </section>;
}
