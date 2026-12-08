import { ConsoleAssistant } from '../components/ConsoleAssistant';
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Minus,
  Play,
  Plus,
  RotateCw,
  Send,
  Skull,
  SlidersHorizontal,
  Square,
  Trash2,
  WrapText,
} from 'lucide-react';
import { ServerShell } from '../components/ServerShell';
import { ConfirmModal } from '../components/ConfirmModal';
import { useSepratorTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationsContext';
import { useAddons, useServerAddons } from '../context/AddonsContext';
import {
  PteroResources,
  PteroServer,
  getServerResources,
  getWebsocketToken,
  pteroFetch,
  sendCommand,
  sendPowerSignal,
} from '../api/pterodactyl';

function stripAnsi(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

function formatUptime(ms: number): string {
  if (!ms || ms <= 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${m}m ${s}s` : `${s}s`;
}

const MetricGraph: React.FC<{ title: string; value: string; history: number[]; color: string }> = ({
  title,
  value,
  history,
  color,
}) => {
  const maxVal = Math.max(10, ...history);
  const pts = (history.length > 1 ? history : [0, 0]).map((v, i, arr) => {
    const x = (i / (arr.length - 1)) * 200;
    const y = 44 - (Math.min(maxVal, Math.max(0, v)) / maxVal) * 38;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <div className="seprator-glass p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-seprator-muted">{title}</span>
        <span className="font-mono font-semibold tabular-nums text-seprator-text">{value}</span>
      </div>
      <svg viewBox="0 0 200 48" className="mt-2 h-12 w-full overflow-visible">
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts.join(' ')}
        />
      </svg>
    </div>
  );
};

const ANSI_16 = [
  '#18181b', '#ef4444', '#22c55e', '#eab308', '#3b82f6', '#d946ef', '#06b6d4', '#e4e4e7',
  '#71717a', '#f87171', '#4ade80', '#facc15', '#60a5fa', '#e879f9', '#22d3ee', '#ffffff',
];

function ansi256ToCss(n: number): string {
  if (n < 16) return ANSI_16[n] ?? '#e4e4e7';
  if (n >= 232) {
    const v = 8 + (n - 232) * 10;
    return `rgb(${v},${v},${v})`;
  }
  const idx = n - 16;
  const r = Math.floor(idx / 36);
  const g = Math.floor((idx % 36) / 6);
  const b = idx % 6;
  const steps = [0, 95, 135, 175, 215, 255];
  return `rgb(${steps[r]},${steps[g]},${steps[b]})`;
}

const MC_COLORS: Record<string, string> = {
  '0': '#000000',
  '1': '#3b82f6',
  '2': '#22c55e',
  '3': '#06b6d4',
  '4': '#ef4444',
  '5': '#d946ef',
  '6': '#f59e0b',
  '7': '#d4d4d8',
  '8': '#71717a',
  '9': '#60a5fa',
  a: '#4ade80',
  b: '#22d3ee',
  c: '#f87171',
  d: '#e879f9',
  e: '#facc15',
  f: '#ffffff',
};

function ansiToSpans(line: string): React.ReactNode {
  // eslint-disable-next-line no-control-regex
  const cleaned = line.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '').replace(/\r/g, '');
  // eslint-disable-next-line no-control-regex
  const hasCodes = /\x1b\[|\u00a7[0-9a-fklmnor]/i.test(cleaned);
  if (!hasCodes) {
    const levelMatch = cleaned.match(/^(\[[^\]]*\b(?:ERROR|FATAL|SEVERE|WARN|WARNING|INFO)\b[^\]]*\])(.*)$/i);
    if (levelMatch) {
      const tag = levelMatch[1];
      const upper = tag.toUpperCase();
      const cls =
        upper.includes('ERROR') || upper.includes('FATAL') || upper.includes('SEVERE')
          ? 'text-rose-400 font-semibold'
          : upper.includes('WARN')
            ? 'text-amber-300 font-semibold'
            : 'text-sky-300';
      return (
        <>
          <span className={cls}>{tag}</span>
          {levelMatch[2]}
        </>
      );
    }
    return cleaned || ' ';
  }

  // eslint-disable-next-line no-control-regex
  const regex = /\x1b\[([0-9;]*)([A-Za-z])|\u00a7([0-9a-fklmnor])/gi;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let fg: string | undefined;
  let bg: string | undefined;
  let bold = false;
  let dim = false;
  let italic = false;
  let underline = false;
  let strike = false;
  let key = 0;

  const pushText = (text: string) => {
    if (!text) return;
    if (!fg && !bg && !bold && !dim && !italic && !underline && !strike) {
      nodes.push(text);
    } else {
      const dec = [underline ? 'underline' : '', strike ? 'line-through' : ''].filter(Boolean).join(' ') || undefined;
      nodes.push(
        <span
          key={key++}
          style={{
            color: fg,
            backgroundColor: bg,
            fontWeight: bold ? 700 : undefined,
            opacity: dim ? 0.65 : undefined,
            fontStyle: italic ? 'italic' : undefined,
            textDecoration: dec,
          }}
        >
          {text}
        </span>
      );
    }
  };

  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    pushText(cleaned.slice(lastIndex, match.index));
    lastIndex = regex.lastIndex;
    if (match[3]) {
      const mc = match[3].toLowerCase();
      if (mc === 'r') {
        fg = undefined;
        bg = undefined;
        bold = false;
        dim = false;
        italic = false;
        underline = false;
        strike = false;
      } else if (mc === 'l') bold = true;
      else if (mc === 'o') italic = true;
      else if (mc === 'n') underline = true;
      else if (mc === 'm') strike = true;
      else if (MC_COLORS[mc]) {
        fg = MC_COLORS[mc];
      }
      continue;
    }
    if (match[2] !== 'm') continue;
    const parts = (match[1] || '0').split(';').map((s) => Number(s || 0));
    for (let i = 0; i < parts.length; i++) {
      const c = parts[i];
      if (c === 0) {
        fg = undefined;
        bg = undefined;
        bold = false;
        dim = false;
        italic = false;
        underline = false;
        strike = false;
      } else if (c === 1) bold = true;
      else if (c === 2) dim = true;
      else if (c === 3) italic = true;
      else if (c === 4) underline = true;
      else if (c === 9) strike = true;
      else if (c === 22) { bold = false; dim = false; }
      else if (c === 23) italic = false;
      else if (c === 24) underline = false;
      else if (c === 29) strike = false;
      else if (c >= 30 && c <= 37) fg = ANSI_16[c - 30];
      else if (c >= 90 && c <= 97) fg = ANSI_16[c - 90 + 8];
      else if (c === 39) fg = undefined;
      else if (c >= 40 && c <= 47) bg = ANSI_16[c - 40];
      else if (c >= 100 && c <= 107) bg = ANSI_16[c - 100 + 8];
      else if (c === 49) bg = undefined;
      else if ((c === 38 || c === 48) && parts[i + 1] === 5 && i + 2 < parts.length) {
        const col = ansi256ToCss(parts[i + 2]);
        if (c === 38) fg = col; else bg = col;
        i += 2;
      } else if ((c === 38 || c === 48) && parts[i + 1] === 2 && i + 4 < parts.length) {
        const col = `rgb(${parts[i + 2]},${parts[i + 3]},${parts[i + 4]})`;
        if (c === 38) fg = col; else bg = col;
        i += 4;
      }
    }
  }
  pushText(cleaned.slice(lastIndex));
  return nodes.length > 0 ? nodes : ' ';
}

const ConsoleView: React.FC<{ server: PteroServer }> = ({ server }) => {
  const { tokens, setTokens } = useSepratorTheme();
  const { notify } = useNotifications();
  const { addons } = useAddons();
  const serverAddons = useServerAddons(server.identifier);
  const [lines, setLines] = useState<string[]>([]);
  const [command, setCommand] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);
  const [shareDraft, setShareDraft] = useState('');
  const [shareConfirmOpen, setShareConfirmOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareExpiry, setShareExpiry] = useState(24);
  const [shareUrl, setShareUrl] = useState('');
  const [shareExpiresAt, setShareExpiresAt] = useState('');
  const [shareError, setShareError] = useState('');
  const [confirmKillOpen, setConfirmKillOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wsState, setWsState] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [resources, setResources] = useState<PteroResources | null>(null);
  const [cpuHist, setCpuHist] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [memHist, setMemHist] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [netHist, setNetHist] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [networkRates, setNetworkRates] = useState({ rx: 0, tx: 0 });

  const wrapLines = tokens.consoleWrap;
  const fontSize = tokens.consoleFontSize;

  const wsRef = useRef<WebSocket | null>(null);
  const previousNetwork = useRef<{ rx: number; tx: number; at: number } | null>(null);
  const previousState = useRef<PteroResources['current_state'] | null>(null);
  const termContainerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const networkStatisticsEnabled = addons.some((addon) => addon.id === 'network-statistics' && addon.enabled)
    && serverAddons.enabled('network-statistics');

  const recordNetworkSample = (rx: number, tx: number) => {
    const at = Date.now();
    const previous = previousNetwork.current;
    let rxRate = 0;
    let txRate = 0;
    if (previous && at > previous.at && rx >= previous.rx && tx >= previous.tx) {
      const elapsedSeconds = (at - previous.at) / 1000;
      rxRate = (rx - previous.rx) / elapsedSeconds;
      txRate = (tx - previous.tx) / elapsedSeconds;
    }
    previousNetwork.current = { rx, tx, at };
    setNetworkRates({ rx: rxRate, tx: txRate });
    setNetHist((history) => [...history.slice(-19), (rxRate + txRate) / 1024]);
  };

  const announceState = (next: PteroResources['current_state']) => {
    const previous = previousState.current;
    previousState.current = next;
    if (!previous || previous === next || (next !== 'running' && next !== 'offline')) return;
    notify({ title: `${server.name} is ${next}`, message: next === 'running' ? 'The panel reports that this server is now running.' : 'The panel reports that this server is offline.', href: `/server/${encodeURIComponent(server.identifier)}` });
  };

  useEffect(() => {
    const el = termContainerRef.current;
    if (autoScroll && el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lines, autoScroll]);

  useEffect(() => {
    let active = true;

    getServerResources(server.identifier)
      .then((r) => {
        if (!active) return;
        previousState.current = r.current_state;
        setResources(r);
        previousNetwork.current = { rx: r.resources.network_rx_bytes, tx: r.resources.network_tx_bytes, at: Date.now() };
        setCpuHist((h) => [...h.slice(-19), r.resources.cpu_absolute]);
        setMemHist((h) => [...h.slice(-19), r.resources.memory_bytes / 1048576]);
      })
      .catch(() => {});

    const connect = async () => {
      try {
        setWsState('connecting');
        const { token, socket } = await getWebsocketToken(server.identifier);
        if (!active) return;
        const ws = new WebSocket(socket);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(JSON.stringify({ event: 'auth', args: [token] }));
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data as string) as { event: string; args?: string[] };
            if (msg.event === 'auth success') {
              setWsState('connected');
              ws.send(JSON.stringify({ event: 'send logs', args: [null] }));
            } else if (msg.event === 'console output' && msg.args?.[0]) {
              setLines((prev) => [...prev.slice(-400), msg.args![0]]);
            } else if (msg.event === 'status' && msg.args?.[0]) {
              const st = msg.args[0] as PteroResources['current_state'];
              announceState(st);
              setResources((prev) => (prev ? { ...prev, current_state: st } : prev));
            } else if (msg.event === 'stats' && msg.args?.[0]) {
              const st = JSON.parse(msg.args[0]) as {
                state: PteroResources['current_state'];
                cpu_absolute: number;
                memory_bytes: number;
                disk_bytes: number;
                network: { rx_bytes: number; tx_bytes: number };
                uptime: number;
              };
              recordNetworkSample(st.network?.rx_bytes ?? 0, st.network?.tx_bytes ?? 0);
              announceState(st.state);
              setResources({
                current_state: st.state,
                is_suspended: false,
                resources: {
                  cpu_absolute: st.cpu_absolute,
                  memory_bytes: st.memory_bytes,
                  disk_bytes: st.disk_bytes,
                  network_rx_bytes: st.network?.rx_bytes ?? 0,
                  network_tx_bytes: st.network?.tx_bytes ?? 0,
                  uptime: st.uptime ?? 0,
                },
              });
              setCpuHist((h) => [...h.slice(-19), st.cpu_absolute]);
              setMemHist((h) => [...h.slice(-19), st.memory_bytes / 1048576]);
            } else if (msg.event === 'token expiring' || msg.event === 'token expired') {
              getWebsocketToken(server.identifier)
                .then((fresh) => ws.send(JSON.stringify({ event: 'auth', args: [fresh.token] })))
                .catch(() => {});
            }
          } catch {
            // ignore malformed frames
          }
        };

        ws.onclose = () => {
          if (active) setWsState('disconnected');
        };
      } catch {
        if (active) setWsState('disconnected');
      }
    };

    connect();
    return () => {
      active = false;
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [server.identifier, notify]);

  const primaryAlloc = server.allocations.find((a) => a.is_default) ?? server.allocations[0];
  const addr = primaryAlloc
    ? `${primaryAlloc.ip_alias || primaryAlloc.ip}:${primaryAlloc.port}`
    : 'Allocation unavailable';
  const state = resources?.current_state ?? 'unknown';

  const handleSendCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event: 'send command', args: [trimmed] }));
    } else {
      sendCommand(server.identifier, trimmed).catch(() => {});
    }
    setCmdHistory((prev) => [trimmed, ...prev.slice(0, 30)]);
    setHistoryIdx(-1);
    setCommand('');
  };

  const handlePower = (sig: 'start' | 'restart' | 'stop' | 'kill') => {
    if (sig === 'kill') {
      setConfirmKillOpen(true);
      return;
    }
    sendPowerSignal(server.identifier, sig).catch(() => {});
  };

  const handleDownloadLog = () => {
    const plain = stripAnsi(lines.join('\n')).replace(/\u00a7[0-9a-fklmnor]/gi, '');
    const blob = new Blob([plain], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${server.identifier}-console.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canShareLog = addons.some((addon) => addon.id === 'console-log-upload' && addon.enabled)
    && serverAddons.enabled('console-log-upload');
  const handlePreviewLogShare = async () => {
    setShareBusy(true);
    setShareError('');
    try {
      const plain = stripAnsi(lines.join('\n')).replace(/\u00a7[0-9a-fklmnor]/gi, '');
      const result = await pteroFetch<{ log: string }>(
        `/api/seprator/servers/${encodeURIComponent(server.identifier)}/addons/console-log/preview`,
        { method: 'POST', body: JSON.stringify({ log: plain }) },
      );
      setShareDraft(result.log);
      setShareConfirmOpen(true);
    } catch (error) {
      setShareError(error instanceof Error ? error.message : 'Could not prepare the log preview.');
    } finally {
      setShareBusy(false);
    }
  };

  const handleCreateLogShare = async () => {
    setShareBusy(true);
    setShareError('');
    try {
      const result = await pteroFetch<{ url: string; expires_at: string }>(
        `/api/seprator/servers/${encodeURIComponent(server.identifier)}/addons/console-log/share`,
        { method: 'POST', body: JSON.stringify({ log: shareDraft, expires_in_hours: shareExpiry }) },
      );
      setShareUrl(new URL(result.url, window.location.origin).toString());
      setShareExpiresAt(result.expires_at);
      setShareConfirmOpen(false);
      setShareDraft('');
    } catch (error) {
      setShareError(error instanceof Error ? error.message : 'Could not create the log share.');
    } finally {
      setShareBusy(false);
    }
  };

  return (
    <div className="seprator-fade-up space-y-4">
      <ConfirmModal
        open={confirmKillOpen}
        title={`Kill ${server.name}?`}
        description="Force-killing a server terminates the container immediately and may cause unsaved data loss."
        confirmLabel="Kill Server"
        variant="danger"
        onConfirm={() => {
          setConfirmKillOpen(false);
          sendPowerSignal(server.identifier, 'kill').catch(() => {});
        }}
        onCancel={() => setConfirmKillOpen(false)}
      />
      <ConfirmModal
        open={shareConfirmOpen}
        title="Share a redacted console log?"
        description={`Anyone with the link can read the text below. Remove any remaining confidential details before sharing. The link expires in ${shareExpiry} hour${shareExpiry === 1 ? '' : 's'}.`}
        confirmLabel="Create share link"
        variant="warning"
        loading={shareBusy}
        confirmDisabled={!shareDraft.trim()}
        onConfirm={handleCreateLogShare}
        onCancel={() => { setShareConfirmOpen(false); setShareDraft(''); setShareError(''); }}
      >
        <label className="mt-4 block text-xs text-seprator-text">
          Log to share
          <textarea value={shareDraft} disabled={shareBusy} onChange={(event) => setShareDraft(event.target.value)}
            spellCheck={false} className="mt-2 block h-48 w-full rounded border border-seprator-border bg-seprator-surface p-2 font-mono text-xs" />
        </label>
        {shareError && <p role="alert" className="mt-2 text-xs text-rose-400">{shareError}</p>}
      </ConfirmModal>
      <div className="seprator-glass flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                state === 'running'
                  ? 'bg-emerald-400'
                  : state === 'starting' || state === 'stopping'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-rose-400'
              }`}
            />
            <h1 className="font-display text-lg font-bold text-seprator-text">{server.name}</h1>
            <span className="rounded-full border border-seprator-border bg-seprator-surface px-2 py-0.5 font-mono text-[10px] uppercase text-seprator-cyan">
              {state}
            </span>
            <span className="font-mono text-[11px] text-seprator-muted">
              Uptime: {resources ? formatUptime(resources.resources.uptime) : 'Unavailable'}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              disabled={!primaryAlloc}
              onClick={() => {
                navigator.clipboard?.writeText(addr);
                setCopiedAddr(true);
                setTimeout(() => setCopiedAddr(false), 1200);
              }}
              className="inline-flex items-center gap-1.5 font-mono text-seprator-muted hover:text-seprator-cyan"
            >
              <span className="seprator-private">{addr}</span>
              {copiedAddr ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            </button>
            <span className="font-mono text-[11px] text-seprator-subtle">WS: {wsState}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={state === 'running'}
            onClick={() => handlePower('start')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" /> Start
          </button>
          <button
            type="button"
            onClick={() => handlePower('restart')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
          >
            <RotateCw className="h-3.5 w-3.5" /> Restart
          </button>
          <button
            type="button"
            disabled={state === 'offline'}
            onClick={() => handlePower('stop')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5" /> Stop
          </button>
          <button
            type="button"
            disabled={state === 'offline'}
            onClick={() => handlePower('kill')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/60 bg-red-600/30 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-600/45 disabled:opacity-40"
          >
            <Skull className="h-3.5 w-3.5" /> Kill
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              settingsOpen
                ? 'border-seprator-primary bg-seprator-primary/20 text-seprator-text'
                : 'border-seprator-border bg-seprator-surface text-seprator-muted hover:text-seprator-text'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Console Settings
          </button>
        </div>
      </div>

      {settingsOpen && (
        <div className="seprator-glass seprator-fade-up grid gap-3 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2">
            <span>Font Size ({fontSize}px)</span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTokens((p) => ({ ...p, consoleFontSize: Math.max(10, p.consoleFontSize - 1) }))}
                className="rounded border border-seprator-border p-1"
              >
                <Minus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setTokens((p) => ({ ...p, consoleFontSize: Math.min(18, p.consoleFontSize + 1) }))}
                className="rounded border border-seprator-border p-1"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2">
            <span>Word Wrap</span>
            <input
              type="checkbox"
              className="seprator-checkbox"
              checked={wrapLines}
              onChange={(e) => setTokens((p) => ({ ...p, consoleWrap: e.target.checked }))}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2">
            <span>Performance Graphs</span>
            <input
              type="checkbox"
              className="seprator-checkbox"
              checked={tokens.showPerfGraphs}
              onChange={(e) => setTokens((p) => ({ ...p, showPerfGraphs: e.target.checked }))}
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2">
            <span>Server Info Card</span>
            <input
              type="checkbox"
              className="seprator-checkbox"
              checked={tokens.showConsoleInfoCard}
              onChange={(e) => setTokens((p) => ({ ...p, showConsoleInfoCard: e.target.checked }))}
            />
          </label>
        </div>
      )}

      {tokens.showConsoleInfoCard && (
        <div className="seprator-glass grid gap-3 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-[10px] text-seprator-muted">Node</div>
            <div className="mt-0.5 font-mono font-semibold text-seprator-text">{server.node}</div>
          </div>
          <div>
            <div className="text-[10px] text-seprator-muted">SFTP Endpoint</div>
            <div className="mt-0.5 truncate font-mono text-seprator-cyan">
              {server.sftp_details.ip}:{server.sftp_details.port}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-seprator-muted">Disk Limit</div>
            <div className="mt-0.5 font-mono tabular-nums text-seprator-text">
              {formatBytes(resources?.resources.disk_bytes ?? 0)} / {server.limits.disk} MiB
            </div>
          </div>
          <div>
            <div className="text-[10px] text-seprator-muted">Docker Image</div>
            <div className="mt-0.5 truncate font-mono text-seprator-muted">{server.docker_image}</div>
          </div>
        </div>
      )}

      {tokens.showPerfGraphs && (
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricGraph
            title="CPU Load"
            value={`${(resources?.resources.cpu_absolute ?? 0).toFixed(1)}% / ${server.limits.cpu}%`}
            history={cpuHist}
            color="var(--seprator-primary)"
          />
          <MetricGraph
            title="Memory"
            value={`${formatBytes(resources?.resources.memory_bytes ?? 0)} / ${server.limits.memory} MiB`}
            history={memHist}
            color="var(--seprator-accent-cyan)"
          />
          {networkStatisticsEnabled && <MetricGraph
            title="Network throughput · live"
            value={`↓${formatBytes(networkRates.rx)}/s ↑${formatBytes(networkRates.tx)}/s`}
            history={netHist}
            color="#34d399"
          />}
        </div>
      )}

      <div className="seprator-glass overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-seprator-border bg-seprator-surface/60 px-3 py-2 text-xs">
          <span className="font-mono text-[11px] text-seprator-muted">Terminal Output</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTokens((p) => ({ ...p, consoleWrap: !p.consoleWrap }))}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                wrapLines
                  ? 'border-seprator-primary bg-seprator-primary/20 text-seprator-text'
                  : 'border-seprator-border text-seprator-muted'
              }`}
            >
              <WrapText className="h-3 w-3" /> Wrap
            </button>
            <div className="inline-flex items-center rounded border border-seprator-border bg-seprator-surface">
              <button
                type="button"
                aria-label="Decrease font size"
                onClick={() => setTokens((p) => ({ ...p, consoleFontSize: Math.max(10, p.consoleFontSize - 1) }))}
                className="p-1 text-seprator-muted hover:text-seprator-text"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="px-1.5 font-mono text-[10px] tabular-nums">{fontSize}px</span>
              <button
                type="button"
                aria-label="Increase font size"
                onClick={() => setTokens((p) => ({ ...p, consoleFontSize: Math.min(18, p.consoleFontSize + 1) }))}
                className="p-1 text-seprator-muted hover:text-seprator-text"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLines([])}
              className="inline-flex items-center gap-1 rounded border border-seprator-border px-2 py-1 text-[11px] text-seprator-muted hover:text-seprator-text"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(stripAnsi(lines.join('\n')).replace(/\u00a7[0-9a-fklmnor]/gi, ''));
                setCopiedLog(true);
                setTimeout(() => setCopiedLog(false), 1200);
              }}
              className="inline-flex items-center gap-1 rounded border border-seprator-border px-2 py-1 text-[11px] text-seprator-muted hover:text-seprator-text"
            >
              {copiedLog ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />} Copy
            </button>
            <button
              type="button"
              onClick={handleDownloadLog}
              className="inline-flex items-center gap-1 rounded border border-seprator-border px-2 py-1 text-[11px] text-seprator-muted hover:text-seprator-text"
            >
              <Download className="h-3 w-3" /> Log
            </button>
            {canShareLog && <>
              <select aria-label="Log share expiry" value={shareExpiry} onChange={(event) => setShareExpiry(Number(event.target.value))}
                className="rounded border border-seprator-border bg-seprator-surface px-2 py-1 text-[11px] text-seprator-text">
                <option value={1}>1 hour</option><option value={24}>24 hours</option><option value={168}>7 days</option>
              </select>
              <button type="button" disabled={lines.length === 0 || shareBusy} onClick={handlePreviewLogShare}
                className="inline-flex items-center gap-1 rounded border border-seprator-border px-2 py-1 text-[11px] text-seprator-muted hover:text-seprator-text disabled:opacity-40">
                {shareBusy ? 'Sharing…' : 'Share redacted log'}
              </button>
            </>}
          </div>
          {canShareLog && <ConsoleAssistant key={server.identifier} serverId={server.identifier} lines={lines} />}
          {shareUrl && <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <a href={shareUrl} target="_blank" rel="noreferrer" className="max-w-full truncate text-sky-400 underline">Expires {shareExpiresAt ? new Date(shareExpiresAt).toLocaleString() : 'according to server policy'} · {shareUrl}</a>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(shareUrl); }} className="rounded border border-seprator-border px-2 py-1 text-seprator-muted hover:text-seprator-text">Copy link</button>
          </div>}
          {!shareConfirmOpen && shareError && <p role="alert" className="mt-2 text-[11px] text-rose-400">{shareError}</p>}
        </div>

        <div className="relative">
          <div
            ref={termContainerRef}
            onScroll={() => {
              const el = termContainerRef.current;
              if (!el) return;
              const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
              setAutoScroll(nearBottom);
            }}
            className={`seprator-scroll-contain seprator-terminal-scroll h-96 overflow-y-auto bg-black/75 p-3 font-mono text-zinc-200 ${
              wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre overflow-x-auto'
            }`}
            style={{ fontSize: `${fontSize}px`, lineHeight: 1.5 }}
          >
            {lines.length === 0 ? (
              <div className="text-seprator-subtle">Waiting for container output...</div>
            ) : (
              lines.map((line, idx) => <div key={idx}>{ansiToSpans(line)}</div>)
            )}
          </div>
          {!autoScroll && (
            <button
              type="button"
              onClick={() => {
                setAutoScroll(true);
                if (termContainerRef.current) {
                  termContainerRef.current.scrollTop = termContainerRef.current.scrollHeight;
                }
              }}
              className="absolute bottom-3 right-4 rounded-full border border-seprator-primary/50 bg-seprator-card/95 px-3 py-1 font-mono text-[11px] font-medium text-seprator-text shadow-lg backdrop-blur hover:bg-seprator-primary hover:text-white"
            >
              ↓ Resume Auto-Scroll
            </button>
          )}
        </div>

        <form onSubmit={handleSendCommand} className="flex items-center gap-2 border-t border-seprator-border bg-seprator-surface/70 p-2.5">
          <span className="font-mono text-xs text-seprator-primary">$</span>
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
                e.preventDefault();
                const next = Math.min(cmdHistory.length - 1, historyIdx + 1);
                setHistoryIdx(next);
                setCommand(cmdHistory[next]);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (historyIdx <= 0) {
                  setHistoryIdx(-1);
                  setCommand('');
                } else {
                  const next = historyIdx - 1;
                  setHistoryIdx(next);
                  setCommand(cmdHistory[next]);
                }
              }
            }}
            placeholder="Type a command..."
            className="min-w-0 flex-1 bg-transparent font-mono text-xs text-seprator-text placeholder:text-seprator-subtle focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-seprator-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
          >
            <Send className="h-3 w-3" /> Send
          </button>
        </form>
      </div>
    </div>
  );
};

export const ServerConsolePage: React.FC = () => (
  <ServerShell sectionTitle="Console">
    {({ server, loading, error }) => {
      if (loading) {
        return (
          <div className="space-y-4">
            <div className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="space-y-2">
                <div className="h-5 w-44 animate-pulse rounded bg-seprator-surface" />
                <div className="h-3 w-64 animate-pulse rounded bg-seprator-surface/70" />
              </div>
              <div className="flex gap-2">
                <div className="h-8 w-20 animate-pulse rounded-lg bg-seprator-surface" />
                <div className="h-8 w-20 animate-pulse rounded-lg bg-seprator-surface" />
                <div className="h-8 w-20 animate-pulse rounded-lg bg-seprator-surface" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="seprator-glass h-24 animate-pulse p-3.5">
                  <div className="h-3 w-20 rounded bg-seprator-surface" />
                  <div className="mt-4 h-10 w-full rounded bg-seprator-surface/70" />
                </div>
              ))}
            </div>
            <div className="seprator-glass h-96 animate-pulse p-4">
              <div className="space-y-2.5">
                <div className="h-3 w-3/4 rounded bg-seprator-surface" />
                <div className="h-3 w-2/3 rounded bg-seprator-surface/80" />
                <div className="h-3 w-4/5 rounded bg-seprator-surface/60" />
                <div className="h-3 w-1/2 rounded bg-seprator-surface/70" />
              </div>
            </div>
          </div>
        );
      }
      if (error || !server) {
        return <div className="seprator-glass p-6 text-sm text-rose-400">{error || 'Server not found.'}</div>;
      }
      return <ConsoleView key={server.identifier} server={server} />;
    }}
  </ServerShell>
);
