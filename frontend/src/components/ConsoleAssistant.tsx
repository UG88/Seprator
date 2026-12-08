import { useEffect, useState } from 'react';
import { pteroFetch } from '../api/pterodactyl';
export function ConsoleAssistant({ serverId, lines }: { serverId: string; lines: string[] }) {
  const url = '/api/seprator/servers/' + encodeURIComponent(serverId) + '/addons/console-log';
  const [enabled, setEnabled] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    pteroFetch<{ enabled: boolean }>(url + '/assistant').then(r => { if (active) setEnabled(r.enabled); }).catch(() => {});
    return () => { active = false; };
  }, [url]);
  if (!enabled) return null;
  const request = async (send: boolean) => {
    setBusy(true); setError(''); setAnswer('');
    try {
      if (send) {
        const r = await pteroFetch<{ explanation: string }>(url + '/assistant', { method: 'POST', body: JSON.stringify({ log: draft }) });
        setAnswer(r.explanation); setDraft(null);
      } else {
        const r = await pteroFetch<{ log: string }>(url + '/preview', { method: 'POST', body: JSON.stringify({ log: lines.slice(-80).join('\n').slice(-12000) }) });
        setDraft(r.log);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not analyze the console excerpt.'); }
    finally { setBusy(false); }
  };
  return <div className="mt-2 space-y-2 text-xs">
    <button disabled={busy || !lines.length} onClick={() => void request(false)}>Analyze recent console output</button>
    {draft !== null && <div className="space-y-2">
      <label className="block">Review the excerpt to send to the local model<textarea className="seprator-input mt-1 h-32 w-full font-mono" disabled={busy} value={draft} onChange={e => setDraft(e.target.value)} /></label>
      <button disabled={busy || !draft.trim() || new TextEncoder().encode(draft).length > 16384} onClick={() => void request(true)}>Analyze on this host</button>
      <button className="ml-3" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
    </div>}
    {answer && <p className="whitespace-pre-wrap" role="status">{answer}</p>}
    {error && <p role="alert" className="text-rose-400">{error}</p>}
  </div>;
}
