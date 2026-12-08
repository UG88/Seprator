import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Check, Copy, Play, RotateCw, Skull, Square, Terminal, Users } from 'lucide-react';
import { ServerItem, ServerStatus } from '../types/seprator';
import { ConfirmModal } from './ConfirmModal';

export type ServerCardLayout =
  | 'banner-split'
  | 'telemetry-pro'
  | 'compact-row'
  | 'console-tail'
  | 'minimal-glass'
  | 'side-rail';

export type MetricDisplayFormat = 'bars' | 'pills' | 'rings';
export type GridColumnsOption = 'auto' | '1' | '2' | '3' | '4';
export type GridGapOption = 'tight' | 'normal' | 'relaxed';

export type PowerButtonStyle =
  | 'icon-only'
  | 'icon-label'
  | 'segmented'
  | 'soft-pills'
  | 'solid-glow'
  | 'outline-neon'
  | 'split-manage'
  | 'minimal-ghost';
export type PowerButtonSize = 'compact' | 'standard';

export type CardBorderStyle = 'solid' | 'dashed' | 'accent-rim' | 'glow' | 'none';
export type CardBorderWidth = 1 | 2;
export type CardRadiusOption = 4 | 10 | 16 | 22;

export type BarHeightOption = 'thin' | 'standard' | 'thick';
export type BarStyleOption = 'smooth' | 'segmented' | 'glow';
export type BarRadiusOption = 'square' | 'rounded';
export type OpenBehaviorOption = 'both' | 'card' | 'button';

export interface ServerCardConfig {
  cardLayout: ServerCardLayout;
  gridColumns: GridColumnsOption;
  gridGap: GridGapOption;
  metricFormat: MetricDisplayFormat;
  showEggNode: boolean;
  showStatusBadge: boolean;
  showEgg: boolean;
  showNode: boolean;
  showUuid: boolean;
  showAddress: boolean;
  showMetrics: boolean;
  showCpu: boolean;
  showMemory: boolean;
  showDisk: boolean;
  showLimits: boolean;
  showPlayersUptime: boolean;
  showPower: boolean;
  showManageButton: boolean;
  showBanner: boolean;
  // Power buttons
  powerStyle: PowerButtonStyle;
  powerSize: PowerButtonSize;
  showKill: boolean;
  // Card borders
  cardBorderStyle: CardBorderStyle;
  cardBorderWidth: CardBorderWidth;
  cardRadius: CardRadiusOption;
  hoverElevation: boolean;
  // Resource bars
  barHeight: BarHeightOption;
  barStyle: BarStyleOption;
  barRadius: BarRadiusOption;
  openBehavior: OpenBehaviorOption;
}

export const DEFAULT_SERVER_CARD_CONFIG: ServerCardConfig = {
  cardLayout: 'banner-split',
  gridColumns: 'auto',
  gridGap: 'normal',
  metricFormat: 'bars',
  showEggNode: true,
  showStatusBadge: true,
  showEgg: true,
  showNode: true,
  showUuid: false,
  showAddress: true,
  showMetrics: true,
  showCpu: true,
  showMemory: true,
  showDisk: true,
  showLimits: true,
  showPlayersUptime: true,
  showPower: true,
  showManageButton: true,
  showBanner: true,
  powerStyle: 'icon-only',
  powerSize: 'compact',
  showKill: true,
  cardBorderStyle: 'solid',
  cardBorderWidth: 1,
  cardRadius: 10,
  hoverElevation: true,
  barHeight: 'standard',
  barStyle: 'smooth',
  barRadius: 'rounded',
  openBehavior: 'both',
};

const STATUS_STYLE: Record<ServerStatus, { dot: string; badge: string; label: string }> = {
  running: {
    dot: 'bg-emerald-400',
    badge: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
    label: 'Online',
  },
  starting: {
    dot: 'bg-amber-400 animate-pulse',
    badge: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
    label: 'Starting',
  },
  installing: {
    dot: 'bg-sky-400 animate-pulse',
    badge: 'text-sky-300 bg-sky-500/15 border-sky-500/30',
    label: 'Installing',
  },
  stopping: { dot: 'bg-amber-400', badge: 'text-amber-300 border-amber-500/30', label: 'Stopping' },
  unknown: { dot: 'bg-zinc-400', badge: 'text-zinc-300 border-zinc-500/30', label: 'Status unavailable' },
  offline: {
    dot: 'bg-rose-400',
    badge: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
    label: 'Offline',
  },
};

const RingGauge: React.FC<{ label: string; percent: number; sub: string; color: string }> = ({
  label,
  percent,
  sub,
  color,
}) => {
  const clamped = Math.min(100, Math.max(0, percent));
  const r = 16;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="flex flex-col items-center rounded-lg border border-seprator-border bg-seprator-surface/50 p-2">
      <div className="relative h-10 w-10">
        <svg className="h-10 w-10 -rotate-90" viewBox="0 0 40 40">
          <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.5" />
          <circle
            cx="20"
            cy="20"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="3.5"
            strokeDasharray={c}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-semibold tabular-nums text-seprator-text">
          {clamped}%
        </span>
      </div>
      <div className="mt-1 text-[10px] font-medium text-seprator-muted">{label}</div>
      <div className="font-mono text-[9px] tabular-nums text-seprator-subtle">{sub}</div>
    </div>
  );
};

const SparklineSvg: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  if (values.length < 2) return <span className="text-xs text-seprator-muted">Waiting for samples</span>;
  const peak = Math.max(1, ...values);
  const pts = values.map((value, index) => `${index * 90 / (values.length - 1)},${26 - 23 * value / peak}`);
  return (
    <svg width="90" height="28" viewBox="0 0 90 28" className="overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
};

interface ServerCardProps {
  server: ServerItem;
  config: ServerCardConfig;
  copied: boolean;
  isLive?: boolean;
  onCopyAddress: (addr: string) => void;
  onPower: (action: 'start' | 'restart' | 'stop' | 'kill') => void;
}

export const ServerCard: React.FC<ServerCardProps> = ({
  server: s,
  config,
  copied,
  isLive = false,
  onCopyAddress,
  onPower,
}) => {
  const navigate = useNavigate();
  const [confirmKillOpen, setConfirmKillOpen] = useState(false);
  const st = STATUS_STYLE[s.status];
  const cpuPct = s.cpuLimit > 0 ? Math.round((s.cpuPercent / s.cpuLimit) * 100) : Math.min(100, Math.round(s.cpuPercent));
  const memPct = s.memoryLimitMb > 0 ? Math.round((s.memoryMb / s.memoryLimitMb) * 100) : 0;
  const diskPct = s.diskLimitMb > 0 ? Math.round((s.diskMb / s.diskLimitMb) * 100) : 0;
  const cpuLimitLabel = s.cpuLimit > 0 ? `${s.cpuLimit}%` : '∞';
  const memLimitLabel = s.memoryLimitMb > 0 ? `${(s.memoryLimitMb / 1024).toFixed(0)} GiB` : '∞';
  const memLimitShort = s.memoryLimitMb > 0 ? `${(s.memoryLimitMb / 1024).toFixed(0)}G` : '∞';
  const diskLimitLabel = s.diskLimitMb > 0 ? `${(s.diskLimitMb / 1024).toFixed(0)} GiB` : '∞';
  const addr = s.alias ?? s.allocation;
  const canClickCard = isLive && (config.openBehavior === 'both' || config.openBehavior === 'card');
  const showManageBtn =
    isLive && config.showManageButton !== false && (config.openBehavior === 'both' || config.openBehavior === 'button');
  const showEggFlag = config.showEggNode !== false && config.showEgg !== false;
  const showNodeFlag = config.showEggNode !== false && config.showNode !== false;
  const metaParts = [
    showEggFlag ? s.egg : null,
    showNodeFlag ? s.node : null,
    config.showUuid ? s.id.slice(0, 8) : null,
  ].filter(Boolean) as string[];
  const metaLine = metaParts.join(' • ');
  const showStatusBadge = config.showStatusBadge !== false;

  // Dynamic Card Border & Elevation Styling
  const cardBorderStyle: React.CSSProperties = {
    borderRadius: `${config.cardRadius}px`,
    borderWidth: config.cardBorderStyle === 'none' ? '0px' : `${config.cardBorderWidth}px`,
    borderStyle: config.cardBorderStyle === 'dashed' ? 'dashed' : 'solid',
    borderColor:
      config.cardBorderStyle === 'accent-rim' || config.cardBorderStyle === 'glow'
        ? 'color-mix(in srgb, var(--seprator-primary) 55%, var(--seprator-border-default))'
        : undefined,
    boxShadow:
      config.cardBorderStyle === 'glow'
        ? '0 0 22px color-mix(in srgb, var(--seprator-primary) 26%, transparent)'
        : config.cardBorderStyle === 'accent-rim'
          ? 'inset 0 2px 0 var(--seprator-primary)'
          : undefined,
  };

  const hoverCls = `${canClickCard ? 'group cursor-pointer ' : ''}${
    config.hoverElevation
      ? 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:border-seprator-primary/60'
      : 'transition-colors'
  }`;

  const barHeightPx = config.barHeight === 'thin' ? '4px' : config.barHeight === 'thick' ? '12px' : '8px';
  const barRadiusCls = config.barRadius === 'square' ? 'rounded-none' : 'rounded-full';

  const renderAddress = () =>
    config.showAddress ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onCopyAddress(addr);
        }}
        className="flex w-full items-center justify-between rounded-lg border border-seprator-border bg-seprator-surface/60 px-3 py-1.5 text-left transition-colors hover:border-seprator-primary/60"
      >
        <span className="seprator-private truncate font-mono text-xs tabular-nums text-seprator-text">{addr}</span>
        <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-seprator-cyan">
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" /> Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" /> Copy
            </>
          )}
        </span>
      </button>
    ) : null;

  const renderMetrics = () => {
    if (!config.showMetrics) return null;
    if (s.metricsAvailable === false) return <span className="text-xs text-seprator-muted">Metrics unavailable</span>;
    const includeCpu = config.showCpu !== false;
    const includeMem = config.showMemory !== false;
    const includeDisk = config.showDisk !== false;
    const withLimits = config.showLimits !== false;
    if (!includeCpu && !includeMem && !includeDisk) return null;

    if (config.metricFormat === 'rings') {
      return (
        <div className="grid grid-cols-3 gap-2">
          {includeCpu && (
            <RingGauge label="CPU" percent={cpuPct} sub={`${s.cpuPercent}%`} color="var(--seprator-primary)" />
          )}
          {includeMem && (
            <RingGauge
              label="RAM"
              percent={memPct}
              sub={`${(s.memoryMb / 1024).toFixed(1)}G`}
              color="var(--seprator-accent-cyan)"
            />
          )}
          {includeDisk && (
            <RingGauge label="Disk" percent={diskPct} sub={`${(s.diskMb / 1024).toFixed(0)}G`} color="#9ca3af" />
          )}
        </div>
      );
    }

    if (config.metricFormat === 'pills') {
      return (
        <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
          {includeCpu && (
            <div className="rounded-lg border border-seprator-border bg-seprator-surface/60 px-2 py-2">
              <div className="text-[10px] text-seprator-muted">CPU</div>
              <div className="mt-0.5 font-semibold tabular-nums text-seprator-text">{s.cpuPercent}%</div>
            </div>
          )}
          {includeMem && (
            <div className="rounded-lg border border-seprator-border bg-seprator-surface/60 px-2 py-2">
              <div className="text-[10px] text-seprator-muted">RAM</div>
              <div className="mt-0.5 font-semibold tabular-nums text-seprator-cyan">
                {(s.memoryMb / 1024).toFixed(1)}G
              </div>
            </div>
          )}
          {includeDisk && (
            <div className="rounded-lg border border-seprator-border bg-seprator-surface/60 px-2 py-2">
              <div className="text-[10px] text-seprator-muted">DISK</div>
              <div className="mt-0.5 font-semibold tabular-nums text-seprator-text">
                {s.diskLimitMb > 0 ? `${diskPct}%` : `${(s.diskMb / 1024).toFixed(1)}G`}
              </div>
            </div>
          )}
        </div>
      );
    }

    const barItems = [
      includeCpu
        ? {
            label: 'CPU',
            text: withLimits ? `${s.cpuPercent}% / ${cpuLimitLabel}` : `${s.cpuPercent}%`,
            pct: cpuPct,
            color: 'var(--seprator-primary)',
          }
        : null,
      includeMem
        ? {
            label: 'Memory',
            text: withLimits
              ? `${(s.memoryMb / 1024).toFixed(1)} / ${memLimitLabel}`
              : `${(s.memoryMb / 1024).toFixed(1)} GiB`,
            pct: memPct,
            color: 'var(--seprator-accent-cyan)',
          }
        : null,
      includeDisk
        ? {
            label: 'Disk',
            text: withLimits
              ? `${(s.diskMb / 1024).toFixed(1)} / ${diskLimitLabel}`
              : `${(s.diskMb / 1024).toFixed(1)} GiB`,
            pct: diskPct,
            color: '#9ca3af',
          }
        : null,
    ].filter(Boolean) as Array<{ label: string; text: string; pct: number; color: string }>;

    // Progress Bars (Smooth / Segmented / Glow)
    return (
      <div className="space-y-2">
        {barItems.map((m) => {
          const clamped = Math.min(100, Math.max(0, m.pct));
          if (config.barStyle === 'segmented') {
            const segments = 10;
            const activeSegs = Math.round((clamped / 100) * segments);
            return (
              <div key={m.label}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-seprator-muted">{m.label}</span>
                  <span className="font-mono tabular-nums text-seprator-text">{m.text}</span>
                </div>
                <div className="grid grid-cols-10 gap-1" style={{ height: barHeightPx }}>
                  {Array.from({ length: segments }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-full ${barRadiusCls} transition-colors`}
                      style={{
                        backgroundColor: i < activeSegs ? m.color : 'rgba(255,255,255,0.08)',
                      }}
                    />
                  ))}
                </div>
              </div>
            );
          }

          return (
            <div key={m.label}>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-seprator-muted">{m.label}</span>
                <span className="font-mono tabular-nums text-seprator-text">{m.text}</span>
              </div>
              <div
                className={`w-full overflow-hidden bg-seprator-surface ${barRadiusCls}`}
                style={{ height: barHeightPx }}
              >
                <div
                  className={`h-full transition-all duration-300 ${barRadiusCls}`}
                  style={{
                    width: `${clamped}%`,
                    backgroundColor: m.color,
                    boxShadow: config.barStyle === 'glow' ? `0 0 10px ${m.color}` : undefined,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const triggerPower = (actId: 'start' | 'restart' | 'stop' | 'kill') => {
    if (actId === 'kill') {
      setConfirmKillOpen(true);
      return;
    }
    onPower(actId);
  };

  const renderPowerButtons = (vertical = false) => {
    if (!config.showPower) return null;

    const actions = [
      {
        id: 'start' as const,
        label: 'Start',
        icon: Play,
        disabled: s.status === 'running',
        cls: 'text-emerald-300 border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25',
        solidCls: 'text-white border-emerald-400 bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.45)] hover:bg-emerald-400',
        neonCls: 'text-emerald-300 border-emerald-400/80 bg-transparent shadow-[0_0_10px_rgba(52,211,153,0.28)] hover:bg-emerald-500/15',
      },
      {
        id: 'restart' as const,
        label: 'Restart',
        icon: RotateCw,
        disabled: false,
        cls: 'text-amber-300 border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25',
        solidCls: 'text-zinc-950 border-amber-400 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.4)] hover:bg-amber-300',
        neonCls: 'text-amber-300 border-amber-400/80 bg-transparent shadow-[0_0_10px_rgba(251,191,36,0.25)] hover:bg-amber-500/15',
      },
      {
        id: 'stop' as const,
        label: 'Stop',
        icon: Square,
        disabled: s.status === 'offline',
        cls: 'text-rose-300 border-rose-500/35 bg-rose-500/15 hover:bg-rose-500/25',
        solidCls: 'text-white border-rose-400 bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.45)] hover:bg-rose-400',
        neonCls: 'text-rose-300 border-rose-400/80 bg-transparent shadow-[0_0_10px_rgba(244,63,94,0.28)] hover:bg-rose-500/15',
      },
      ...(config.showKill
        ? [
            {
              id: 'kill' as const,
              label: 'Kill',
              icon: Skull,
              disabled: s.status === 'offline',
              cls: 'text-red-200 border-red-500/60 bg-red-600/30 hover:bg-red-600/45',
              solidCls: 'text-white border-red-500 bg-red-600 shadow-[0_0_12px_rgba(220,38,38,0.5)] hover:bg-red-500',
              neonCls: 'text-red-300 border-red-500/80 bg-transparent shadow-[0_0_10px_rgba(239,68,68,0.3)] hover:bg-red-600/20',
            },
          ]
        : []),
    ];

    const padCls =
      config.powerSize === 'compact'
        ? config.powerStyle === 'icon-label' && !vertical
          ? 'px-2 py-1 text-[10px]'
          : 'p-1.5 text-[10px]'
        : config.powerStyle === 'icon-label' && !vertical
          ? 'px-2.5 py-1.5 text-[11px]'
          : 'p-2 text-[11px]';

    const iconSize = config.powerSize === 'compact' ? 'h-3 w-3' : 'h-3.5 w-3.5';

    if (config.powerStyle === 'segmented' && !vertical) {
      return (
        <div
          onClick={(e) => e.stopPropagation()}
          className="inline-flex flex-wrap overflow-hidden rounded-lg border border-seprator-border bg-seprator-surface"
        >
          {actions.map((act, idx) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                title={act.label}
                disabled={act.disabled}
                onClick={() => triggerPower(act.id)}
                className={`flex items-center gap-1 font-medium transition-colors disabled:opacity-35 ${padCls} ${
                  idx > 0 ? 'border-l border-seprator-border' : ''
                } ${act.id === 'kill' ? 'text-red-300 hover:bg-red-600/25' : 'text-seprator-text hover:bg-white/10'}`}
              >
                <Icon className={iconSize} />
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex ${vertical ? 'flex-col' : 'flex-row flex-wrap'} items-center gap-1`}
      >
        {actions.map((act) => {
          const Icon = act.icon;
          const shape = config.powerStyle === 'soft-pills' ? 'rounded-full' : 'rounded-md';
          const styleCls =
            config.powerStyle === 'solid-glow'
              ? act.solidCls
              : config.powerStyle === 'outline-neon'
                ? act.neonCls
                : config.powerStyle === 'minimal-ghost'
                  ? 'border-transparent bg-transparent text-seprator-muted hover:bg-white/10 hover:text-seprator-text'
                  : act.cls;
          return (
            <button
              key={act.id}
              type="button"
              title={act.label}
              disabled={act.disabled}
              onClick={() => triggerPower(act.id)}
              className={`inline-flex items-center gap-1 border font-medium transition-colors disabled:opacity-35 ${shape} ${padCls} ${styleCls}`}
            >
              <Icon className={iconSize} />
              {config.powerStyle === 'icon-label' && !vertical && <span>{act.label}</span>}
            </button>
          );
        })}
        {config.powerStyle === 'split-manage' && !vertical && showManageBtn && (
          <button
            type="button"
            onClick={openServer}
            className="ml-1 inline-flex items-center gap-1 rounded-md bg-seprator-primary px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm hover:bg-seprator-primary-hover"
          >
            <span>Manage</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  const openServer = () => {
    if (isLive) {
      navigate(`/server/${s.id}`);
    }
  };

  const cardClickProps = canClickCard
    ? {
        onClick: openServer,
        role: 'button' as const,
        tabIndex: 0,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openServer();
          }
        },
      }
    : {};

  const renderTitle = (extraCls = '') => (
    <h2
      className={`truncate font-display font-bold text-seprator-text ${
        canClickCard ? 'transition-colors group-hover:text-seprator-primary-hover' : ''
      } ${extraCls}`}
    >
      {s.name}
    </h2>
  );

  const renderPlayersFooter = () => (
    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-seprator-muted">
      {config.showPlayersUptime &&
        (s.players ? (
          <span className="flex items-center gap-1 text-seprator-cyan">
            <Users className="h-3.5 w-3.5" />
            {s.players.online}/{s.players.max}
          </span>
        ) : (
          <span>
            {st.label}
          </span>
        ))}
      {showManageBtn && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openServer();
          }}
          className="inline-flex items-center gap-1 rounded border border-seprator-border bg-seprator-surface px-2 py-0.5 text-[10px] font-medium text-seprator-text transition-colors hover:border-seprator-primary hover:text-seprator-primary-hover"
        >
          <span>Manage</span>
          <ArrowUpRight className="h-3 w-3" />
        </button>
      )}
    </div>
  );

  const killModal = (
    <ConfirmModal
      open={confirmKillOpen}
      title={`Kill ${s.name}?`}
      description="Force-killing a server terminates the process immediately and may cause data corruption."
      confirmLabel="Kill Server"
      variant="danger"
      onConfirm={() => {
        setConfirmKillOpen(false);
        onPower('kill');
      }}
      onCancel={() => setConfirmKillOpen(false)}
    />
  );

  // 1. Compact Row
  if (config.cardLayout === 'compact-row') {
    return (
      <>
      {killModal}
      <div
        {...cardClickProps}
        style={cardBorderStyle}
        className={`seprator-glass flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between ${hoverCls}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {renderTitle('text-sm')}
              {metaLine && (
                <span className="rounded bg-seprator-surface px-1.5 py-0.5 font-mono text-[10px] text-seprator-muted">
                  {metaLine}
                </span>
              )}
              {showStatusBadge && (
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.badge}`}>{st.label}</span>
              )}
            </div>
            {config.showAddress && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyAddress(addr);
                }}
                className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-seprator-muted hover:text-seprator-cyan"
              >
                <span className="seprator-private">{addr}</span>
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-seprator-muted">
          {config.showMetrics && s.metricsAvailable === false && <span>Metrics unavailable</span>}
          {config.showMetrics && s.metricsAvailable !== false &&
            (config.metricFormat === 'rings' ? (
              <div className="flex items-center gap-2">
                {config.showCpu !== false && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-2 py-1 text-[11px] text-seprator-text">
                    <span className="h-2 w-2 rounded-full bg-seprator-primary" />
                    CPU {s.cpuPercent}%
                  </span>
                )}
                {config.showMemory !== false && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-2 py-1 text-[11px] text-seprator-cyan">
                    <span className="h-2 w-2 rounded-full bg-seprator-cyan" />
                    RAM {(s.memoryMb / 1024).toFixed(1)}G
                  </span>
                )}
                {config.showDisk !== false && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface/60 px-2 py-1 text-[11px] text-seprator-muted">
                    <span className="h-2 w-2 rounded-full bg-zinc-400" />
                    Disk {s.diskLimitMb > 0 ? `${diskPct}%` : `${(s.diskMb / 1024).toFixed(1)}G`}
                  </span>
                )}
              </div>
            ) : config.metricFormat === 'pills' ? (
              <div className="flex items-center gap-1.5">
                {config.showCpu !== false && (
                  <span className="rounded-full border border-seprator-border bg-seprator-surface/70 px-2.5 py-0.5 text-[11px] text-seprator-text">
                    CPU {s.cpuPercent}%
                  </span>
                )}
                {config.showMemory !== false && (
                  <span className="rounded-full border border-seprator-border bg-seprator-surface/70 px-2.5 py-0.5 text-[11px] text-seprator-cyan">
                    RAM {(s.memoryMb / 1024).toFixed(1)}G
                  </span>
                )}
                {config.showDisk !== false && (
                  <span className="rounded-full border border-seprator-border bg-seprator-surface/70 px-2.5 py-0.5 text-[11px] text-seprator-muted">
                    Disk {s.diskLimitMb > 0 ? `${diskPct}%` : `${(s.diskMb / 1024).toFixed(1)}G`}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3">
                {config.showCpu !== false && (
                  <div className="w-20">
                    <div className="flex justify-between text-[10px]">
                      <span>CPU</span>
                      <span className="text-seprator-text">{s.cpuPercent}%</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-seprator-surface">
                      <div className="h-full bg-seprator-primary" style={{ width: `${Math.min(100, cpuPct)}%` }} />
                    </div>
                  </div>
                )}
                {config.showMemory !== false && (
                  <div className="w-24">
                    <div className="flex justify-between text-[10px]">
                      <span>RAM</span>
                      <span className="text-seprator-cyan">
                        {(s.memoryMb / 1024).toFixed(1)}{config.showLimits !== false ? `/${memLimitShort}` : 'G'}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-seprator-surface">
                      <div className="h-full bg-seprator-cyan" style={{ width: `${Math.min(100, memPct)}%` }} />
                    </div>
                  </div>
                )}
                {config.showDisk !== false && (
                  <div className="w-20">
                    <div className="flex justify-between text-[10px]">
                      <span>Disk</span>
                      <span>{s.diskLimitMb > 0 ? `${diskPct}%` : `${(s.diskMb / 1024).toFixed(1)}G`}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-seprator-surface">
                      <div className="h-full bg-zinc-400" style={{ width: `${Math.min(100, diskPct)}%` }} />
                    </div>
                  </div>
                )}
              </div>
            ))}
          {renderPlayersFooter()}
          {renderPowerButtons()}
        </div>
      </div>
      </>
    );
  }

  // 2. Side Rail
  if (config.cardLayout === 'side-rail') {
    return (
      <>
      {killModal}
      <div {...cardClickProps} style={cardBorderStyle} className={`seprator-glass flex overflow-hidden ${hoverCls}`}>
        <div className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-seprator-border bg-seprator-surface/70 py-3">
          <span className={`h-3 w-3 rounded-full ${st.dot}`} title={st.label} />
          {renderPowerButtons(true)}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {renderTitle('text-sm')}
              {config.showEggNode && (
                <div className="mt-0.5 font-mono text-[11px] text-seprator-muted">
                  {s.egg} • {s.node}
                </div>
              )}
            </div>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.badge}`}>{st.label}</span>
          </div>
          {renderAddress()}
          {renderMetrics()}
          {config.showPlayersUptime && <div className="pt-1">{renderPlayersFooter()}</div>}
        </div>
      </div>
      </>
    );
  }

  // 3. Minimal Glass
  if (config.cardLayout === 'minimal-glass') {
    return (
      <>
      {killModal}
      <div {...cardClickProps} style={cardBorderStyle} className={`seprator-glass flex flex-col justify-between space-y-3 p-4 ${hoverCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`} />
            <h2 className="truncate font-display text-sm font-bold text-seprator-text">{s.name}</h2>
          </div>
          {renderPowerButtons()}
        </div>
        {renderAddress()}
        <div className="flex items-center justify-between font-mono text-xs tabular-nums text-seprator-muted">
          {config.showEggNode ? <span>{s.egg}</span> : <span />}
          {config.showMetrics && s.metricsAvailable === false && <span>Metrics unavailable</span>}
          {config.showMetrics && s.metricsAvailable !== false && (
            <span>
              {s.cpuPercent}% CPU • {(s.memoryMb / 1024).toFixed(1)}G RAM
            </span>
          )}
        </div>
      </div>
      </>
    );
  }

  // 4. Telemetry Pro
  if (config.cardLayout === 'telemetry-pro') {
    return (
      <>
      {killModal}
      <div {...cardClickProps} style={cardBorderStyle} className={`seprator-glass space-y-3.5 p-4 ${hoverCls}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${st.dot}`} />
              {renderTitle('text-sm')}
            </div>
            {config.showEggNode && (
              <div className="mt-1 font-mono text-[11px] text-seprator-muted">
                {s.egg} • {s.node}
              </div>
            )}
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.badge}`}>{st.label}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-lg border border-seprator-border bg-seprator-surface/50 p-2.5">
          <div>
            <div className="text-[10px] text-seprator-muted">CPU Trend</div>
            <SparklineSvg values={(s.history ?? []).map((point) => point.cpu)} color="var(--seprator-primary)" />
          </div>
          <div>
            <div className="text-[10px] text-seprator-muted">Memory Trend</div>
            <SparklineSvg values={(s.history ?? []).map((point) => point.memory)} color="var(--seprator-accent-cyan)" />
          </div>
        </div>

        {renderAddress()}
        {renderMetrics()}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-seprator-border pt-2.5">
          {renderPlayersFooter()}
          {renderPowerButtons()}
        </div>
      </div>
      </>
    );
  }

  // 5. Console Tail
  if (config.cardLayout === 'console-tail') {
    return (
      <>
      {killModal}
      <div {...cardClickProps} style={cardBorderStyle} className={`seprator-glass space-y-3 p-4 ${hoverCls}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${st.dot}`} />
              {renderTitle('text-sm')}
            </div>
            {config.showEggNode && (
              <div className="mt-0.5 font-mono text-[11px] text-seprator-muted">
                {s.egg} • {s.node}
              </div>
            )}
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.badge}`}>{st.label}</span>
        </div>

        <div className="rounded-lg border border-seprator-border bg-black/60 p-2.5 font-mono text-[10px] leading-relaxed text-zinc-300">
          <div className="mb-1 flex items-center gap-1.5 text-seprator-subtle">
            <Terminal className="h-3 w-3 text-seprator-cyan" /> Panel details
          </div>
          <div className="truncate">Egg {s.egg} · Node {s.node}</div>
          <div className="truncate text-seprator-cyan">Allocation <span className="seprator-private" tabIndex={0}>{addr}</span></div>
          <div className="truncate">
            Status {st.label}
          </div>
        </div>

        {renderAddress()}
        {renderMetrics()}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-seprator-border pt-2.5">
          {renderPlayersFooter()}
          {renderPowerButtons()}
        </div>
      </div>
      </>
    );
  }

  // 6. Banner Split
  return (
    <>
    {killModal}
    <div {...cardClickProps} style={cardBorderStyle} className={`seprator-glass overflow-hidden ${hoverCls}`}>
      <div
        className={`border-b border-seprator-border px-4 py-3.5 ${
          config.showBanner ? `bg-gradient-to-r ${s.bannerGradient}` : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
              {renderTitle('text-sm')}
            </div>
            {config.showEggNode && (
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-seprator-text">
                  {s.egg}
                </span>
                <span className="font-mono text-[11px] text-seprator-muted">{s.node}</span>
              </div>
            )}
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.badge}`}>
            {st.label}
          </span>
        </div>
      </div>

      <div className="space-y-3.5 p-4">
        {renderAddress()}
        {renderMetrics()}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-seprator-border pt-3">
          {renderPlayersFooter()}
          {renderPowerButtons()}
        </div>
      </div>
    </div>
    </>
  );
};
