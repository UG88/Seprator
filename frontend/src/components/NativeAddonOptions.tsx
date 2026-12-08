import { useState } from 'react';
import { INITIAL_ADDONS } from '../data/addons';
import { AddonCategory } from '../types/seprator';
import { SepratorSelect } from './SepratorSelect';

type Row = Record<string, unknown>;
type Props = { addon: string; draft: string; change: (text: string) => void };
const object = (value: unknown): Row =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {};

type FieldSpec =
  | { kind: 'toggle'; key: string; label: string; hint?: string; defaultVal?: boolean }
  | { kind: 'number'; key: string; label: string; min?: number; max?: number; defaultVal?: number }
  | { kind: 'text'; key: string; label: string; placeholder?: string; defaultVal?: string }
  | { kind: 'select'; key: string; label: string; options: Array<{ value: string; label: string }>; defaultVal?: string };

const ADDON_SPECIFIC_FIELDS: Record<string, FieldSpec[]> = {
  'theme-settings': [
    { kind: 'toggle', key: 'allow_user_themes', label: 'Allow users to switch themes', defaultVal: true },
    { kind: 'toggle', key: 'allow_custom_wallpaper', label: 'Allow custom wallpaper URLs', defaultVal: true },
    { kind: 'toggle', key: 'enforce_reduced_motion', label: 'Respect reduced motion preference', defaultVal: true },
  ],
  billing: [
    { kind: 'text', key: 'currency', label: 'Currency code', placeholder: 'USD', defaultVal: 'USD' },
    { kind: 'number', key: 'starting_credits', label: 'Starting credits for new users', min: 0, max: 100000, defaultVal: 0 },
    { kind: 'toggle', key: 'allow_promo_codes', label: 'Enable promo codes', defaultVal: true },
    { kind: 'toggle', key: 'auto_suspend_unpaid', label: 'Auto-suspend overdue servers', defaultVal: true },
  ],
  'database-manager': [
    { kind: 'toggle', key: 'enable_phpmyadmin_sso', label: 'Enable phpMyAdmin SSO button', defaultVal: true },
    { kind: 'text', key: 'phpmyadmin_url', label: 'phpMyAdmin URL', placeholder: 'https://pma.example.com', defaultVal: '' },
    { kind: 'number', key: 'max_databases_per_server', label: 'Default max databases', min: 0, max: 100, defaultVal: 5 },
  ],
  'upload-from-url': [
    { kind: 'number', key: 'max_file_size_mb', label: 'Max remote download size (MB)', min: 1, max: 10240, defaultVal: 512 },
    { kind: 'toggle', key: 'allow_archives', label: 'Allow downloading archive files', defaultVal: true },
  ],
  pwa: [
    { kind: 'text', key: 'app_short_name', label: 'PWA short name', placeholder: 'Seprator', defaultVal: 'Seprator' },
    { kind: 'toggle', key: 'offline_fallback', label: 'Enable offline fallback shell', defaultVal: true },
  ],
  'direct-folder-upload': [
    { kind: 'number', key: 'max_batch_files', label: 'Max files per folder upload', min: 10, max: 5000, defaultVal: 500 },
    { kind: 'toggle', key: 'preserve_paths', label: 'Preserve nested directory structure', defaultVal: true },
  ],
  'ddos-alert': [
    { kind: 'text', key: 'webhook_url', label: 'Alert webhook URL', placeholder: 'https://discord.com/api/webhooks/...', defaultVal: '' },
    { kind: 'number', key: 'threshold_mbps', label: 'Alert threshold (Mbps)', min: 1, max: 100000, defaultVal: 500 },
  ],
  'reverse-proxy': [
    { kind: 'text', key: 'base_domain', label: 'Base proxy domain', placeholder: 'play.example.com', defaultVal: '' },
    { kind: 'toggle', key: 'auto_tls', label: 'Provision automatic TLS certificates', defaultVal: true },
  ],
  'cloudflare-turnstile': [
    { kind: 'text', key: 'site_key', label: 'Turnstile Site Key', placeholder: '0x4AAAAAAA...', defaultVal: '' },
    { kind: 'toggle', key: 'protect_login', label: 'Protect login & password reset', defaultVal: true },
  ],
  'firewall-manager': [
    { kind: 'number', key: 'max_rules_per_server', label: 'Max rules per server', min: 1, max: 200, defaultVal: 25 },
    { kind: 'toggle', key: 'allow_port_ranges', label: 'Allow port range rules', defaultVal: true },
  ],
  'minecraft-player-count': [
    { kind: 'number', key: 'poll_interval_seconds', label: 'Query interval (seconds)', min: 5, max: 300, defaultVal: 15 },
    { kind: 'toggle', key: 'show_player_list', label: 'Show online player names', defaultVal: true },
  ],
  'minecraft-configuration': [
    { kind: 'toggle', key: 'visual_editor', label: 'Enable visual server.properties editor', defaultVal: true },
    { kind: 'toggle', key: 'backup_before_save', label: 'Create .bak before saving', defaultVal: false },
  ],
  'minecraft-motd-changer': [
    { kind: 'toggle', key: 'live_color_preview', label: 'Enable live color & formatting preview', defaultVal: true },
    { kind: 'toggle', key: 'support_hex_colors', label: 'Allow MiniMessage / hex colors', defaultVal: true },
  ],
  'minecraft-version-changer': [
    {
      kind: 'select',
      key: 'default_channel',
      label: 'Default server software',
      defaultVal: 'paper',
      options: [
        { value: 'paper', label: 'PaperMC' },
        { value: 'purpur', label: 'Purpur' },
        { value: 'fabric', label: 'Fabric' },
        { value: 'vanilla', label: 'Vanilla' },
      ],
    },
    { kind: 'toggle', key: 'backup_jar_on_switch', label: 'Keep previous server.jar backup', defaultVal: true },
  ],
  'fivem-utils': [
    { kind: 'toggle', key: 'allow_cache_clear', label: 'Allow 1-click cache clear', defaultVal: true },
    { kind: 'toggle', key: 'allow_artifact_switch', label: 'Allow FiveM artifact switching', defaultVal: true },
    { kind: 'toggle', key: 'show_txadmin_link', label: 'Show TxAdmin quick link', defaultVal: true },
  ],
  'ark-mod-installer': [
    { kind: 'toggle', key: 'auto_update_mods', label: 'Auto-check Steam Workshop updates', defaultVal: true },
    { kind: 'number', key: 'max_mods', label: 'Max installed Workshop mods', min: 1, max: 200, defaultVal: 50 },
  ],
  'arma-reforger-mod-manager': [
    { kind: 'toggle', key: 'validate_dependencies', label: 'Auto-resolve mod dependencies', defaultVal: true },
    { kind: 'toggle', key: 'sync_config_json', label: 'Sync mod list to config.json', defaultVal: true },
  ],
  'arma-reforger-admin-tools': [
    { kind: 'toggle', key: 'enable_ban_manager', label: 'Enable visual ban list editor', defaultVal: true },
    { kind: 'toggle', key: 'enable_rcon_actions', label: 'Enable RCON quick admin actions', defaultVal: true },
  ],
  'hytale-mod-installer': [
    { kind: 'toggle', key: 'verify_signatures', label: 'Verify mod package integrity', defaultVal: true },
    { kind: 'toggle', key: 'auto_restart_prompt', label: 'Prompt server restart after install', defaultVal: true },
  ],
  'hytale-world-manager': [
    { kind: 'toggle', key: 'auto_snapshot_before_reset', label: 'Snapshot world before reset', defaultVal: true },
    { kind: 'number', key: 'max_world_backups', label: 'Max world snapshots', min: 1, max: 50, defaultVal: 10 },
  ],
};

const CATEGORY_DEFAULT_FIELDS: Record<AddonCategory, FieldSpec[]> = {
  Appearance: [
    { kind: 'toggle', key: 'enabled_for_clients', label: 'Allow client-side customization', defaultVal: true },
  ],
  Billing: [
    { kind: 'toggle', key: 'enforce_limits', label: 'Enforce billing resource quotas', defaultVal: true },
  ],
  Database: [
    { kind: 'toggle', key: 'allow_remote_hosts', label: 'Allow remote database connections', defaultVal: true },
  ],
  Essentials: [
    { kind: 'toggle', key: 'show_in_toolbar', label: 'Show quick action in server toolbar', defaultVal: true },
    { kind: 'toggle', key: 'audit_activity', label: 'Record usage in server activity log', defaultVal: true },
  ],
  Management: [
    { kind: 'toggle', key: 'show_in_sidebar', label: 'Show tool in server sidebar', defaultVal: true },
    { kind: 'toggle', key: 'require_confirm', label: 'Require confirmation on destructive actions', defaultVal: true },
    { kind: 'text', key: 'custom_label', label: 'Custom display label (optional)', placeholder: 'Leave empty for default', defaultVal: '' },
  ],
  Network: [
    { kind: 'toggle', key: 'allow_user_manage', label: 'Allow server owners to manage entries', defaultVal: true },
  ],
  Security: [
    { kind: 'toggle', key: 'strict_mode', label: 'Enforce strict security policy', defaultVal: true },
    { kind: 'toggle', key: 'notify_admins', label: 'Notify administrators on alerts', defaultVal: true },
  ],
  Special: [
    { kind: 'toggle', key: 'enable_diagnostics', label: 'Enable live status diagnostics', defaultVal: true },
    { kind: 'number', key: 'rate_limit_per_min', label: 'API requests per minute limit', min: 1, max: 600, defaultVal: 60 },
  ],
  'User Experience': [
    { kind: 'toggle', key: 'show_on_dashboard', label: 'Enable on client dashboard', defaultVal: true },
    { kind: 'toggle', key: 'persist_user_prefs', label: 'Persist user preferences', defaultVal: true },
  ],
  'User Management': [
    { kind: 'toggle', key: 'require_password_confirm', label: 'Require password confirmation', defaultVal: true },
    { kind: 'toggle', key: 'log_security_events', label: 'Log account security events', defaultVal: true },
  ],
  Minecraft: [
    { kind: 'toggle', key: 'show_in_server_sidebar', label: 'Show under Minecraft tools in server sidebar', defaultVal: true },
    { kind: 'toggle', key: 'auto_backup_changes', label: 'Create safety backup before applying changes', defaultVal: true },
  ],
  Ark: [
    { kind: 'toggle', key: 'show_in_server_sidebar', label: 'Show under Ark tools in server sidebar', defaultVal: true },
  ],
  'Arma Reforger': [
    { kind: 'toggle', key: 'show_in_server_sidebar', label: 'Show under Arma Reforger tools in server sidebar', defaultVal: true },
  ],
  FiveM: [
    { kind: 'toggle', key: 'show_in_server_sidebar', label: 'Show under FiveM tools in server sidebar', defaultVal: true },
  ],
  Hytale: [
    { kind: 'toggle', key: 'show_in_server_sidebar', label: 'Show under Hytale tools in server sidebar', defaultVal: true },
  ],
};

function IdList({ label, initial, save }: { label: string; initial: unknown; save: (ids: string[]) => void }) {
  const [editing, setText] = useState<string | null>(null);
  const text = editing ?? (Array.isArray(initial) ? initial.join(', ') : '');
  return (
    <label className="block space-y-1 text-xs">
      <span className="text-seprator-muted">{label}</span>
      <input
        aria-label={label}
        className="seprator-input w-full"
        value={text}
        onBlur={() => setText(null)}
        onChange={(e) => {
          setText(e.target.value);
          save(e.target.value.split(',').map((v) => v.trim()).filter(Boolean));
        }}
      />
    </label>
  );
}

export function NativeAddonOptions({ addon, draft, change }: Props) {
  let config: Row;
  try {
    config = object(JSON.parse(draft));
  } catch {
    return null;
  }

  const write = (key: string, value: unknown) =>
    change(JSON.stringify({ ...config, [key]: value }, null, 2));

  if (addon === 'console-log-upload') {
    return (
      <label className="flex items-start gap-2.5 rounded-lg border border-seprator-border bg-seprator-surface/40 p-3 text-xs cursor-pointer">
        <input
          type="checkbox"
          className="seprator-checkbox mt-0.5"
          checked={config.assistant_enabled === true}
          onChange={(e) => write('assistant_enabled', e.target.checked)}
        />
        <div>
          <span className="font-medium text-seprator-text">Enable local console diagnostics</span>
          <span className="mt-0.5 block text-[11px] text-seprator-muted">
            Uses the model named by SEPRATOR_LOCAL_CONSOLE_MODEL on the sidecar host.
          </span>
        </div>
      </label>
    );
  }

  if (addon === 'server-splitter') {
    return (
      <div className="space-y-3 rounded-lg border border-seprator-border bg-seprator-surface/40 p-3 text-xs">
        <p className="text-seprator-muted">
          Server splitting requires the sidecar’s <code className="text-seprator-cyan">SEPRATOR_SPLITTER_APPLICATION_TOKEN</code>. Administrators manage splits on the parent server.
        </p>
        <label className="block space-y-1">
          <span className="text-seprator-muted">Max child splits per parent server</span>
          <input
            type="number"
            min={1}
            max={20}
            value={Number(config.max_splits ?? 3)}
            onChange={(e) => write('max_splits', Number(e.target.value))}
            className="seprator-input w-full"
          />
        </label>
      </div>
    );
  }

  const dns = addon === 'subdomain-manager';
  if (dns || addon === 'minecraft-mod-installer' || addon === 'minecraft-plugin-installer') {
    const key = dns ? 'domains' : 'profiles';
    const rows: Row[] = Array.isArray(config[key]) ? config[key].map(object) : [];
    const loaders =
      addon === 'minecraft-mod-installer'
        ? ['fabric', 'forge', 'neoforge', 'quilt']
        : ['paper', 'purpur', 'spigot', 'bukkit', 'velocity', 'waterfall', 'bungeecord', 'sponge'];
    const setRow = (index: number, patch: Row) =>
      write(key, rows.map((r, n) => (n === index ? { ...r, ...patch } : r)));

    return (
      <div className="space-y-3 text-xs">
        {dns && (
          <label className="block space-y-1">
            <span className="text-seprator-muted">DNS records per server</span>
            <input
              className="seprator-input w-full"
              type="number"
              min={0}
              max={100}
              value={Number(config.limit ?? 5)}
              onChange={(e) => write('limit', Number(e.target.value))}
            />
          </label>
        )}
        {rows.map((r, index) => {
          const scope = object(r.server_compatibility);
          return (
            <fieldset key={dns ? String(r.id) : index} className="space-y-2.5 rounded-lg border border-seprator-border bg-seprator-surface/35 p-3">
              {dns ? (
                <>
                  <label className="block space-y-1">
                    <span className="text-seprator-muted">Domain</span>
                    <input className="seprator-input w-full" value={String(r.domain ?? '')} onChange={(e) => setRow(index, { domain: e.target.value.toLowerCase() })} />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-seprator-muted">Cloudflare zone ID</span>
                    <input className="seprator-input seprator-private w-full" value={String(r.zone_id ?? '')} onChange={(e) => setRow(index, { zone_id: e.target.value.trim() })} />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-seprator-muted">SRV service (optional)</span>
                    <input className="seprator-input w-full" placeholder="_minecraft._tcp" value={String(r.service ?? '')} onChange={(e) => setRow(index, { service: e.target.value || undefined })} />
                  </label>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-seprator-muted">Loader</span>
                    <SepratorSelect
                      ariaLabel="Loader"
                      value={String(r.loader ?? loaders[0])}
                      onChange={(val) => setRow(index, { loader: val })}
                      options={loaders.map((l) => ({ value: l, label: l }))}
                    />
                  </div>
                  <label className="block space-y-1">
                    <span className="text-seprator-muted">Minecraft version</span>
                    <input className="seprator-input w-full" value={String(r.game_version ?? '')} onChange={(e) => setRow(index, { game_version: e.target.value.trim() })} />
                  </label>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <IdList label="Egg IDs or UUIDs" initial={scope.egg_ids} save={(ids) => setRow(index, { server_compatibility: { ...scope, egg_ids: ids } })} />
                <IdList label="Nest IDs or UUIDs" initial={scope.nest_ids} save={(ids) => setRow(index, { server_compatibility: { ...scope, nest_ids: ids } })} />
              </div>
              <button
                type="button"
                onClick={() => write(key, rows.filter((_, n) => n !== index))}
                className="rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
              >
                Remove {dns ? 'domain' : 'profile'}
              </button>
            </fieldset>
          );
        })}
        <button
          type="button"
          className="rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
          onClick={() =>
            write(key, [
              ...rows,
              dns
                ? { id: Math.max(0, ...rows.map((r) => Number(r.id) || 0)) + 1, domain: '', zone_id: '' }
                : { loader: loaders[0], game_version: '', server_compatibility: { egg_ids: [] } },
            ])
          }
        >
          Add {dns ? 'domain' : 'loader profile'}
        </button>
        <p className="text-[11px] text-seprator-muted">
          {dns
            ? 'Enter the API token on the sidecar as SEPRATOR_CLOUDFLARE_DNS_TOKEN. Keep domains configured while they have active records.'
            : 'Match each server to one loader profile using comma-separated egg or nest IDs.'}
        </p>
      </div>
    );
  }

  const entry = INITIAL_ADDONS.find((a) => a.id === addon);
  const category = entry?.category ?? 'Management';
  const fields = ADDON_SPECIFIC_FIELDS[addon] ?? CATEGORY_DEFAULT_FIELDS[category];

  return (
    <div className="space-y-3 rounded-lg border border-seprator-border bg-seprator-surface/35 p-3.5 text-xs">
      <div className="font-semibold text-seprator-text">
        {entry?.name ?? addon} Settings
      </div>
      <div className="space-y-3">
        {fields.map((field) => {
          if (field.kind === 'toggle') {
            const checked = typeof config[field.key] === 'boolean' ? Boolean(config[field.key]) : Boolean(field.defaultVal);
            return (
              <label key={field.key} className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => write(field.key, e.target.checked)}
                  className="seprator-checkbox mt-0.5"
                />
                <div>
                  <span className="text-seprator-text">{field.label}</span>
                  {field.hint && <span className="block text-[11px] text-seprator-muted">{field.hint}</span>}
                </div>
              </label>
            );
          }

          if (field.kind === 'number') {
            const numVal = typeof config[field.key] === 'number' ? Number(config[field.key]) : (field.defaultVal ?? 0);
            return (
              <label key={field.key} className="block space-y-1">
                <span className="text-seprator-muted">{field.label}</span>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  value={numVal}
                  onChange={(e) => write(field.key, Number(e.target.value))}
                  className="seprator-input w-full"
                />
              </label>
            );
          }

          if (field.kind === 'select') {
            const selVal = typeof config[field.key] === 'string' ? String(config[field.key]) : (field.defaultVal ?? field.options[0]?.value ?? '');
            return (
              <div key={field.key} className="space-y-1">
                <span className="text-seprator-muted">{field.label}</span>
                <SepratorSelect
                  ariaLabel={field.label}
                  value={selVal}
                  onChange={(val) => write(field.key, val)}
                  options={field.options}
                />
              </div>
            );
          }

          const strVal = typeof config[field.key] === 'string' ? String(config[field.key]) : (field.defaultVal ?? '');
          return (
            <label key={field.key} className="block space-y-1">
              <span className="text-seprator-muted">{field.label}</span>
              <input
                type="text"
                value={strVal}
                placeholder={field.placeholder}
                onChange={(e) => write(field.key, e.target.value)}
                className="seprator-input w-full"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
