import { ServerSplitter } from '../../components/ServerSplitter';
import { MinecraftPlayers } from '../../components/MinecraftPlayers';
import { MinecraftInstaller } from '../../components/MinecraftInstaller';
import { ServerSubdomains } from '../../components/ServerSubdomains';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Puzzle, Settings2 } from 'lucide-react';
import { NativeAddonOptions } from '../../components/NativeAddonOptions';
import { useScrollLock } from '../../utils/useScrollLock';
import { BedrockVersion } from '../../components/BedrockVersion';
import { BedrockWorlds } from '../../components/BedrockWorlds';
import { ReforgerMods } from '../../components/ReforgerMods';
import { ServerShell } from '../../components/ServerShell';
import { useAddons } from '../../context/AddonsContext';
import { AddonEntry } from '../../types/seprator';
import { detectGameFamily } from '../../data/gameFamily';
import { createBackup, getFileContents, getStartup, getUploadUrl, listBackups, listFiles, restoreBackup, updateStartupVariable, writeFileContents } from '../../api/pterodactyl';
import type { PteroBackup, PteroSchedule, PteroStartupVariable } from '../../api/pterodactyl';
import { createSchedule, createScheduleTask, deleteSchedule, deleteScheduleTask, executeSchedule, listSchedules, updateSchedule, updateScheduleActive } from '../../api/pterodactyl';

type MinecraftStatus = { players_online: number; players_max: number; version: string; motd: string; latency_ms: number };

function categoryLabel(category: string): string {
  return category.split('-').map((part) => part ? part[0].toUpperCase() + part.slice(1) : '').join(' ');
}

function validateServerProperties(contents: string): string | null {
  if (new TextEncoder().encode(contents).length > 256 * 1024) return 'server.properties is limited to 256 KiB.';
  const keys = new Set<string>();
  for (const [index, raw] of contents.split(/\r?\n/).entries()) {
    const cleanRaw = index === 0 ? raw.replace(/^\uFEFF/, '') : raw;
    const line = cleanRaw.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const separator = cleanRaw.indexOf('=');
    if (separator < 1) return `Line ${index + 1} must use key=value format.`;
    const key = cleanRaw.slice(0, separator).trim();
    const value = cleanRaw.slice(separator + 1);
    if (!/^[A-Za-z0-9_.-]+$/.test(key)) return `Line ${index + 1} has an invalid property name.`;
    if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) return `Line ${index + 1} contains a control character.`;
    if (keys.has(key)) return `Property “${key}” appears more than once.`;
    keys.add(key);
  }
  return null;
}

const MINECRAFT_COLORS: Record<string, string> = {
  '0': '#000000', '1': '#0000aa', '2': '#00aa00', '3': '#00aaaa', '4': '#aa0000', '5': '#aa00aa', '6': '#ffaa00', '7': '#aaaaaa',
  '8': '#555555', '9': '#5555ff', a: '#55ff55', b: '#55ffff', c: '#ff5555', d: '#ff55ff', e: '#ffff55', f: '#ffffff',
};

function renderMotdPreview(value: string): React.ReactNode[] {
  let color = '#f3f4f6';
  let bold = false;
  let italic = false;
  let decoration: 'underline' | 'line-through' | 'none' = 'none';
  const output: React.ReactNode[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if ((char === '&' || char === '§') && index + 1 < value.length) {
      const code = value[index + 1].toLowerCase();
      if (MINECRAFT_COLORS[code]) { color = MINECRAFT_COLORS[code]; bold = false; italic = false; decoration = 'none'; index += 1; continue; }
      if (code === 'l') { bold = true; index += 1; continue; }
      if (code === 'o') { italic = true; index += 1; continue; }
      if (code === 'n') { decoration = 'underline'; index += 1; continue; }
      if (code === 'm') { decoration = 'line-through'; index += 1; continue; }
      if (code === 'r') { color = '#f3f4f6'; bold = false; italic = false; decoration = 'none'; index += 1; continue; }
    }
    output.push(<span key={index} style={{ color, fontWeight: bold ? 700 : 400, fontStyle: italic ? 'italic' : 'normal', textDecoration: decoration }}>{char}</span>);
  }
  return output;
}

export const ServerAddonsPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  return <ServerAddonsView key={id} id={id} />;
};

const ServerAddonsView: React.FC<{ id: string }> = ({ id }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTool = searchParams.get('tool');
  const { addons: catalog } = useAddons();
  const [addons, setAddons] = useState<AddonEntry[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AddonEntry | null>(null);
  const [configText, setConfigText] = useState('{}');
  const [toolConfigText, setToolConfigText] = useState('{}');
  const [toolSaved, setToolSaved] = useState(false);
  const [saved, setSaved] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [serverProperties, setServerProperties] = useState('');
  const [configLoading, setConfigLoading] = useState(false);
  const [featureBusy, setFeatureBusy] = useState(false);
  const [minecraftStatus, setMinecraftStatus] = useState<MinecraftStatus | null>(null);
  const [startupPresetMessage, setStartupPresetMessage] = useState('');
  const [startupPresetIndex, setStartupPresetIndex] = useState(-1);
  const [motdOpen, setMotdOpen] = useState(false);
  const [motdDraft, setMotdDraft] = useState('');
  const [motdBusy, setMotdBusy] = useState(false);
  const [iconBusy, setIconBusy] = useState(false);
  const [iconMessage, setIconMessage] = useState('');
  const [worldBusy, setWorldBusy] = useState(false);
  const [worldMessage, setWorldMessage] = useState('');
  const [worldBackups, setWorldBackups] = useState<PteroBackup[]>([]);
  const [scheduleTime, setScheduleTime] = useState('04:00');
  const [scheduleAction, setScheduleAction] = useState<'restart' | 'backup' | 'command'>('restart');
  const [scheduleCommand, setScheduleCommand] = useState('say Scheduled task starting');
  const [scheduleOnlineOnly, setScheduleOnlineOnly] = useState(true);
  const [scheduleMessage, setScheduleMessage] = useState('');
  const [schedules, setSchedules] = useState<PteroSchedule[]>([]);
  const [scheduleListLoaded, setScheduleListLoaded] = useState(false);
  const [scheduleBusyId, setScheduleBusyId] = useState<number | null>(null);

  useScrollLock(Boolean(editing || motdOpen || configOpen));

  useEffect(() => {
    const target = activeTool ? addons.find((item) => item.id === activeTool) : null;
    if (target) {
      setToolConfigText(JSON.stringify(target.config ?? {}, null, 2));
      setToolSaved(false);
    }
  }, [activeTool, addons]);

  useEffect(() => {
    let active = true;
    fetch(`/api/seprator/servers/${encodeURIComponent(id)}/addons`, { credentials: 'include', headers: { Accept: 'application/json' } })
      .then(async (response) => { if (!response.ok) throw new Error(`Could not load server addons (HTTP ${response.status})`); return response.json(); })
      .then((items: Array<Record<string, unknown>>) => {
        if (!active) return;
        const baseById = new Map(catalog.map((addon) => [addon.id, addon]));
        setAddons(items.map((item) => {
          const base = baseById.get(String(item.id));
          return { ...base, id: String(item.id), name: String(item.name ?? base?.name ?? item.id), category: (base?.category ?? categoryLabel(String(item.category ?? 'Management'))) as AddonEntry['category'], description: String(item.description ?? base?.description ?? ''), v1Compat: typeof item.v1_supported === 'boolean' ? item.v1_supported : base?.v1Compat ?? true, v2Compat: typeof item.v2_supported === 'boolean' ? item.v2_supported : base?.v2Compat ?? true, enabled: Boolean(item.enabled), config: (item.config && typeof item.config === 'object' ? item.config : {}) as Record<string, unknown>, game_targets: Array.isArray(item.game_targets) ? item.game_targets as string[] : base?.game_targets ?? [], egg_targets: Array.isArray(item.egg_targets) ? item.egg_targets as string[] : base?.egg_targets ?? [] };
        }));
      }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load addon settings.'); });
    return () => { active = false; };
  }, [id, catalog]);

  const persist = async (addon: AddonEntry, enabled: boolean, config: Record<string, unknown>) => {
    const response = await fetch(`/api/seprator/servers/${encodeURIComponent(id)}/addons/${encodeURIComponent(addon.id)}`, {
      method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ enabled, config }),
    });
    if (!response.ok) throw new Error(`Could not save ${addon.name} (HTTP ${response.status})`);
    return response.json();
  };

  const toggle = async (addon: AddonEntry) => {
    const enabled = !addon.enabled;
    setBusyId(addon.id); setError('');
    try {
      const result = await persist(addon, enabled, addon.config ?? {});
      setAddons((prev) => prev.map((item) => item.id === addon.id ? { ...item, enabled: Boolean(result.enabled), config: result.config ?? item.config } : item));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Addon update failed.'); }
    finally { setBusyId(null); }
  };

  const saveConfig = async () => {
    if (!editing) return;
    setError('');
    try {
      const config = JSON.parse(configText);
      if (!config || Array.isArray(config) || typeof config !== 'object') throw new Error('Options must be a JSON object.');
      setBusyId(editing.id);
      const result = await persist(editing, editing.enabled, config as Record<string, unknown>);
      setAddons((prev) => prev.map((item) => item.id === editing.id ? { ...item, config: result.config ?? config } : item));
      setSaved(true); setEditing(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save addon options.'); }
    finally { setBusyId(null); }
  };

  const openMinecraftConfig = async (identifier: string) => {
    setConfigOpen(true); setConfigLoading(true); setError('');
    try { setServerProperties(await getFileContents(identifier, '/server.properties')); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not read server.properties.'); setConfigOpen(false); }
    finally { setConfigLoading(false); }
  };

  const saveMinecraftConfig = async (identifier: string) => {
    const validationError = validateServerProperties(serverProperties);
    if (validationError) { setError(validationError); return; }
    setConfigLoading(true); setError('');
    try { await writeFileContents(identifier, '/server.properties', serverProperties); setConfigOpen(false); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update server.properties.'); }
    finally { setConfigLoading(false); }
  };

  const openMotdEditor = async (identifier: string) => {
    setMotdBusy(true); setError('');
    try {
      const contents = await getFileContents(identifier, '/server.properties');
      const line = contents.split(/\r?\n/).find((entry) => /^\s*motd\s*=/.test(entry));
      setMotdDraft(line ? line.slice(line.indexOf('=') + 1).trim().replace(/§/g, '&') : 'A Minecraft Server');
      setMotdOpen(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not read server.properties.'); }
    finally { setMotdBusy(false); }
  };

  const saveMotd = async (identifier: string) => {
    setMotdBusy(true); setError('');
    try {
      const contents = await getFileContents(identifier, '/server.properties');
      const motd = motdDraft.replace(/[\r\n\u0000-\u001f]/g, '').slice(0, 256).replace(/&([0-9a-fk-or])/gi, '§$1');
      const lines = contents.split(/\r?\n/);
      const lineIndex = lines.findIndex((entry) => /^\s*motd\s*=/.test(entry));
      if (lineIndex >= 0) lines[lineIndex] = `motd=${motd}`;
      else lines.push(`motd=${motd}`);
      await writeFileContents(identifier, '/server.properties', lines.join('\n'));
      setMotdOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update the MOTD.'); }
    finally { setMotdBusy(false); }
  };

  const uploadMinecraftIcon = async (identifier: string, source: File | undefined) => {
    if (!source) return;
    if (!source.type.startsWith('image/') || source.size > 8 * 1024 * 1024) {
      setError('Choose an image file smaller than 8 MiB.');
      return;
    }
    if (!window.confirm('Upload this image as server-icon.png? Any existing icon in the server root will be replaced.')) return;
    setIconBusy(true); setError(''); setIconMessage('');
    let objectUrl: string | undefined;
    try {
      objectUrl = URL.createObjectURL(source);
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      if (image.naturalWidth < 1 || image.naturalHeight < 1 || image.naturalWidth > 8192 || image.naturalHeight > 8192 || image.naturalWidth * image.naturalHeight > 40_000_000) {
        throw new Error('Image dimensions exceed the supported 8,192 px / 40 MP limit.');
      }
      const canvas = document.createElement('canvas');
      canvas.width = 64; canvas.height = 64;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('This browser could not prepare the icon image.');
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 64, 64);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not encode a PNG icon.')), 'image/png'));
      const uploadUrl = await getUploadUrl(identifier);
      const form = new FormData();
      form.append('files', new File([blob], 'server-icon.png', { type: 'image/png' }));
      const separator = uploadUrl.includes('?') ? '&' : '?';
      const response = await fetch(`${uploadUrl}${separator}directory=${encodeURIComponent('/')}`, { method: 'POST', body: form });
      if (!response.ok) throw new Error(`Wings rejected the icon upload (HTTP ${response.status}).`);
      setIconMessage('Uploaded a centered 64 × 64 PNG server icon.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not upload the Minecraft server icon.'); }
    finally { if (objectUrl) URL.revokeObjectURL(objectUrl); setIconBusy(false); }
  };

  const snapshotMinecraftWorld = async (identifier: string) => {
    setWorldBusy(true); setError(''); setWorldMessage('');
    try {
      const [properties, rootFiles] = await Promise.all([getFileContents(identifier, '/server.properties'), listFiles(identifier, '/')]);
      const worldValue = properties.split(/\r?\n/).find((line) => /^\s*level-name\s*=/.test(line))?.split('=').slice(1).join('=').trim() || 'world';
      if (/[\\/\u0000-\u001f]/.test(worldValue) || worldValue === '.' || worldValue === '..') throw new Error('World snapshots currently require a root-level world folder with a safe name.');
      const worldName = worldValue.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 32) || 'world';
      if (!rootFiles.some((file) => !file.is_file && file.name === worldValue)) throw new Error(`The configured world folder “${worldValue}” was not found at the server root.`);
      const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
      const backup = await createBackup(identifier, `Seprator world ${worldName} ${timestamp}`.slice(0, 64));
      setWorldMessage(`Snapshot ${backup.name || backup.uuid} was accepted by the panel. Waiting for its actual backup status…`);
      let latest = backup;
      for (let attempt = 0; attempt < 30 && !latest.completed_at; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 2_000));
        latest = (await listBackups(identifier)).find((item) => item.uuid === backup.uuid) ?? latest;
      }
      setWorldBackups((await listBackups(identifier)).filter((item) => item.name.startsWith('Seprator world ')).slice(0, 10));
      setWorldMessage(latest.completed_at
        ? latest.is_successful ? `Snapshot ${latest.name} completed successfully.` : `Snapshot ${latest.name} failed in the panel; check the panel backup logs.`
        : `Snapshot ${latest.name || latest.uuid} is still processing. Refresh snapshots to check again.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not create the world snapshot.'); }
    finally { setWorldBusy(false); }
  };

  const loadWorldBackups = async (identifier: string) => {
    setWorldBusy(true); setError('');
    try { setWorldBackups((await listBackups(identifier)).filter((item) => item.name.startsWith('Seprator world ')).slice(0, 10)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load world snapshots.'); }
    finally { setWorldBusy(false); }
  };

  const restoreWorldBackup = async (identifier: string, backup: PteroBackup) => {
    if (!backup.is_successful || !backup.completed_at) return;
    if (!window.confirm(`Restore “${backup.name}” and replace the server's current files? This is a full server backup, not a world-only restore. Stop the server first.`)) return;
    setWorldBusy(true); setError(''); setWorldMessage('');
    try {
      await restoreBackup(identifier, backup.uuid, true);
      setWorldMessage(`Restore of ${backup.name} was queued by the panel.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not restore this backup.'); }
    finally { setWorldBusy(false); }
  };

  const createSchedulePreset = async (identifier: string, kind: 'restart' | 'backup') => {
    setFeatureBusy(true); setError('');
    try {
      const name = kind === 'restart' ? 'Seprator Daily Restart' : 'Seprator Daily Backup';
      const action = kind === 'restart' ? 'power' : 'backup';
      const payload = kind === 'restart' ? 'restart' : '';
      const existing = (await listSchedules(identifier)).find((schedule) => schedule.name === name);
      const schedulePayload = { name, is_active: true, only_when_online: true, minute: '0', hour: '4', day_of_month: '*', month: '*', day_of_week: '*' };
      const schedule = existing ? await updateSchedule(identifier, existing.id, schedulePayload) : await createSchedule(identifier, schedulePayload);
      const matchingTask = existing?.tasks.find((task) => task.action === action && task.payload === payload);
      if (matchingTask) {
        for (const task of existing!.tasks.filter((item) => item.action === action && item.id !== matchingTask.id)) await deleteScheduleTask(identifier, schedule.id, task.id);
      } else {
        for (const task of existing?.tasks.filter((item) => item.action === action) ?? []) await deleteScheduleTask(identifier, schedule.id, task.id);
        await createScheduleTask(identifier, schedule.id, { action, payload, time_offset: 0, continue_on_failure: true });
      }
      setSchedules(await listSchedules(identifier)); setScheduleListLoaded(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not create the restart schedule.'); }
    finally { setFeatureBusy(false); }
  };

  const createSimpleSchedule = async (identifier: string) => {
    setFeatureBusy(true); setError(''); setScheduleMessage('');
    try {
      const [hourText, minuteText] = scheduleTime.split(':');
      const hour = Number(hourText); const minute = Number(minuteText);
      if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) throw new Error('Choose a valid daily time.');
      const payload = scheduleAction === 'restart' ? 'restart' : '';
      const command = scheduleCommand.trim();
      if (scheduleAction === 'command' && (!command || command.length > 500 || /[\r\n\u0000]/.test(command))) throw new Error('Enter one command up to 500 characters.');
      const suffix = `${hourText}${minuteText}`;
      const name = `Seprator Daily ${scheduleAction} ${suffix}`.slice(0, 64);
      const schedules = await listSchedules(identifier);
      const existing = schedules.find((item) => item.name === name);
      const schedulePayload = {
        name,
        is_active: true, only_when_online: scheduleOnlineOnly,
        minute: String(minute), hour: String(hour), day_of_month: '*', month: '*', day_of_week: '*',
      };
      const schedule = existing
        ? await updateSchedule(identifier, existing.id, schedulePayload)
        : await createSchedule(identifier, schedulePayload);
      const action = scheduleAction === 'restart' ? 'power' : scheduleAction === 'backup' ? 'backup' : 'command';
      const taskPayload = scheduleAction === 'command' ? command : payload;
      const existingTasks = existing?.tasks ?? [];
      const matchingTask = existingTasks.find((task) => task.action === action && task.payload === taskPayload);
      if (matchingTask) {
        for (const task of existingTasks.filter((item) => item.action === action && item.id !== matchingTask.id)) {
          await deleteScheduleTask(identifier, schedule.id, task.id);
        }
      }
      if (!matchingTask) {
        for (const task of existingTasks.filter((item) => item.action === action)) {
          await deleteScheduleTask(identifier, schedule.id, task.id);
        }
        await createScheduleTask(identifier, schedule.id, { action, payload: taskPayload, time_offset: 0, continue_on_failure: true });
      }
      setSchedules(await listSchedules(identifier)); setScheduleListLoaded(true);
      setScheduleMessage(`Daily ${scheduleAction} scheduled at ${scheduleTime} panel time.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not create the schedule.'); }
    finally { setFeatureBusy(false); }
  };

  const refreshSchedules = async (identifier: string) => {
    setFeatureBusy(true); setError('');
    try { setSchedules(await listSchedules(identifier)); setScheduleListLoaded(true); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load panel schedules.'); }
    finally { setFeatureBusy(false); }
  };

  const manageSchedule = async (identifier: string, schedule: PteroSchedule, action: 'run' | 'toggle' | 'delete') => {
    if (action === 'delete' && !window.confirm(`Delete schedule “${schedule.name}” and all its tasks? This cannot be undone.`)) return;
    setScheduleBusyId(schedule.id); setError('');
    try {
      if (action === 'run') await executeSchedule(identifier, schedule.id);
      if (action === 'toggle') await updateScheduleActive(identifier, schedule, !schedule.is_active);
      if (action === 'delete') await deleteSchedule(identifier, schedule.id);
      setSchedules(await listSchedules(identifier));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update this schedule.'); }
    finally { setScheduleBusyId(null); }
  };

  const queryMinecraftStatus = async () => {
    setFeatureBusy(true); setError(''); setMinecraftStatus(null);
    try {
      const response = await fetch(`/api/seprator/servers/${encodeURIComponent(id)}/addons/minecraft/status`, { credentials: 'include', headers: { Accept: 'application/json' } });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.message || `Status query failed (HTTP ${response.status})`);
      setMinecraftStatus(body as MinecraftStatus);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not query Minecraft status.'); }
    finally { setFeatureBusy(false); }
  };

  const saveStartupPreset = async (identifier: string, addon: AddonEntry) => {
    setFeatureBusy(true); setError(''); setStartupPresetMessage('');
    try {
      const startup = await getStartup(identifier);
      const variables = startup.variables.filter((variable) => variable.is_editable).map(({ env_variable, server_value }) => ({ key: env_variable, value: server_value }));
      if (!variables.length) throw new Error('This egg exposes no editable startup variables to save.');
      const presets = Array.isArray(addon.config?.presets) ? addon.config.presets as Array<{ name?: string; variables?: Array<{ key: string; value: string }> }> : [];
      const preset = { name: `Preset ${new Date().toLocaleString()}`, variables };
      const result = await persist(addon, true, { ...addon.config, presets: [...presets, preset].slice(-20) });
      setAddons((previous) => previous.map((item) => item.id === addon.id ? { ...item, config: result.config ?? { ...addon.config, presets: [...presets, preset].slice(-20) } } : item));
      setStartupPresetIndex(Math.min(presets.length, 19));
      setStartupPresetMessage(`Saved ${variables.length} editable egg variables.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this startup preset.'); }
    finally { setFeatureBusy(false); }
  };

  const applyStartupPreset = async (identifier: string, addon: AddonEntry) => {
    const presets = Array.isArray(addon.config?.presets) ? addon.config.presets as Array<{ name?: string; variables?: Array<{ key: string; value: string }> }> : [];
    const index = startupPresetIndex >= 0 && startupPresetIndex < presets.length ? startupPresetIndex : presets.length - 1;
    const preset = presets[index];
    if (!preset?.variables?.length) { setStartupPresetMessage('Save a preset before applying it.'); return; }
    setFeatureBusy(true); setError(''); setStartupPresetMessage('');
    try {
      const startup = await getStartup(identifier);
      const editable = new Map(startup.variables.filter((variable: PteroStartupVariable) => variable.is_editable).map((variable: PteroStartupVariable) => [variable.env_variable, variable]));
      const applicable = preset.variables.map((item) => ({ ...item, current: editable.get(item.key) }));
      if (applicable.length !== preset.variables.length) throw new Error('The saved preset does not match this egg. No values were applied.');
      if (applicable.some((item) => !item.current)) throw new Error('The saved preset does not match this egg. No values were applied.');
      const changed: typeof applicable = [];
      try {
        for (const variable of applicable) {
          await updateStartupVariable(identifier, variable.key, variable.value);
          changed.push(variable);
        }
      } catch (applyError) {
        const rollbackErrors: string[] = [];
        for (const variable of changed.reverse()) {
          try { await updateStartupVariable(identifier, variable.key, variable.current!.server_value); }
          catch { rollbackErrors.push(variable.key); }
        }
        const suffix = rollbackErrors.length ? ` Rollback failed for: ${rollbackErrors.join(', ')}.` : ' Previous values were restored.';
        throw new Error(`${applyError instanceof Error ? applyError.message : 'Panel rejected an update.'}${suffix}`);
      }
      setStartupPresetMessage(`Applied “${preset.name || `Preset ${index + 1}`}” (${applicable.length} variables). Restart the server to use the updated startup settings.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not apply this startup preset.'); }
    finally { setFeatureBusy(false); }
  };

  const deleteStartupPreset = async (addon: AddonEntry) => {
    const presets = Array.isArray(addon.config?.presets) ? addon.config.presets as Array<{ name?: string; variables?: Array<{ key: string; value: string }> }> : [];
    const index = startupPresetIndex >= 0 && startupPresetIndex < presets.length ? startupPresetIndex : presets.length - 1;
    if (index < 0) return;
    const next = presets.filter((_, itemIndex) => itemIndex !== index);
    setFeatureBusy(true); setError(''); setStartupPresetMessage('');
    try {
      const result = await persist(addon, addon.enabled, { ...addon.config, presets: next });
      setAddons((previous) => previous.map((item) => item.id === addon.id ? { ...item, config: result.config ?? { ...addon.config, presets: next } } : item));
      setStartupPresetIndex(next.length ? Math.min(index, next.length - 1) : -1);
      setStartupPresetMessage('Selected startup preset deleted.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete this startup preset.'); }
    finally { setFeatureBusy(false); }
  };

  const saveToolSettings = async (toolAddon: AddonEntry) => {
    setError('');
    setToolSaved(false);
    try {
      const parsed = JSON.parse(toolConfigText);
      if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') {
        throw new Error('Options must be a JSON object.');
      }
      setBusyId(toolAddon.id);
      const result = await persist(toolAddon, toolAddon.enabled, parsed as Record<string, unknown>);
      setAddons((prev) =>
        prev.map((item) =>
          item.id === toolAddon.id ? { ...item, config: result.config ?? parsed } : item
        )
      );
      setToolSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save tool settings.');
    } finally {
      setBusyId(null);
    }
  };

  return <ServerShell sectionTitle="Addons">{({ server, loading }) => {
    const family = server ? detectGameFamily(server.nest, server.egg, server.docker_image, server.invocation) : null;
    const enabledTools = addons.filter((addon) => addon.enabled);
    const activeAddon = activeTool ? addons.find((addon) => addon.id === activeTool) ?? null : null;

    const renderToolControls = (addon: AddonEntry) => (
      <>
        <div className="mt-3 flex flex-wrap gap-2">
          {addon.id === 'minecraft-player-count' && <button type="button" disabled={featureBusy} onClick={() => void queryMinecraftStatus()} className="rounded-md border border-seprator-primary/40 px-2.5 py-1.5 text-[10px] text-seprator-primary disabled:opacity-50">{featureBusy ? 'Querying…' : 'Query live status'}</button>}
          {addon.id === 'startup-presets' && server && <><button type="button" disabled={featureBusy} onClick={() => void saveStartupPreset(server.identifier, addon)} className="rounded-md border border-seprator-primary/40 px-2.5 py-1.5 text-[10px] text-seprator-primary disabled:opacity-50">Save current startup</button>{Array.isArray(addon.config?.presets) && addon.config.presets.length > 0 && <><select aria-label="Select startup preset" value={startupPresetIndex >= 0 ? startupPresetIndex : addon.config.presets.length - 1} onChange={(event) => setStartupPresetIndex(Number(event.target.value))} className="seprator-input max-w-44 text-[10px]">{(addon.config.presets as Array<{ name?: string }>).map((preset, index) => <option key={`${index}-${preset.name ?? ''}`} value={index}>{preset.name || `Preset ${index + 1}`}</option>)}</select><button type="button" disabled={featureBusy} onClick={() => void applyStartupPreset(server.identifier, addon)} className="rounded-md border border-seprator-border px-2.5 py-1.5 text-[10px] text-seprator-text disabled:opacity-50">Apply selected</button><button type="button" disabled={featureBusy} onClick={() => void deleteStartupPreset(addon)} className="rounded-md border border-rose-500/30 px-2.5 py-1.5 text-[10px] text-rose-300 disabled:opacity-50">Delete selected</button></>}</>}
          {addon.id === 'minecraft-icon-changer' && server && <label className="cursor-pointer rounded-md border border-seprator-primary/40 px-2.5 py-1.5 text-[10px] text-seprator-primary">{iconBusy ? 'Preparing…' : 'Upload 64×64 icon'}<input type="file" accept="image/*" disabled={iconBusy} className="hidden" onChange={(event) => { void uploadMinecraftIcon(server.identifier, event.target.files?.[0]); event.target.value = ''; }} /></label>}
          {addon.id === 'minecraft-world-manager' && server && <button type="button" disabled={worldBusy} onClick={() => void snapshotMinecraftWorld(server.identifier)} className="rounded-md border border-seprator-primary/40 px-2.5 py-1.5 text-[10px] text-seprator-primary disabled:opacity-50">{worldBusy ? 'Creating…' : 'Snapshot active world'}</button>}
          {addon.id === 'minecraft-configuration' && server && <button type="button" onClick={() => void openMinecraftConfig(server.identifier)} className="rounded-md border border-seprator-primary/40 px-2.5 py-1.5 text-[10px] text-seprator-primary">Edit server.properties</button>}
          {addon.id === 'schedule-presets' && server && <><button type="button" disabled={featureBusy} onClick={() => void createSchedulePreset(server.identifier, 'restart')} className="rounded-md border border-seprator-primary/40 px-2.5 py-1.5 text-[10px] text-seprator-primary disabled:opacity-50">{featureBusy ? 'Saving…' : 'Daily restart · 04:00 panel time'}</button><button type="button" disabled={featureBusy} onClick={() => void createSchedulePreset(server.identifier, 'backup')} className="rounded-md border border-seprator-border px-2.5 py-1.5 text-[10px] text-seprator-text disabled:opacity-50">Daily backup · 04:00 panel time</button></>}
          {addon.id === 'minecraft-motd-changer' && server && <button type="button" disabled={motdBusy} onClick={() => void openMotdEditor(server.identifier)} className="rounded-md border border-seprator-primary/40 px-2.5 py-1.5 text-[10px] text-seprator-primary disabled:opacity-50">{motdBusy ? 'Loading…' : 'Edit MOTD'}</button>}
        </div>
        {addon.id === 'minecraft-bedrock-version-changer' && server && catalog.some((entry) => entry.id === addon.id && entry.enabled) && <BedrockVersion key={server.identifier} serverId={server.identifier} serverName={server.name} />}
        {(addon.id === 'minecraft-mod-installer' || addon.id === 'minecraft-plugin-installer') && server && catalog.some(entry => entry.id === addon.id && entry.enabled) && <MinecraftInstaller key={server.identifier + addon.id} serverId={server.identifier} kind={addon.id === 'minecraft-mod-installer' ? 'mods' : 'plugins'} />}
        {addon.id === 'minecraft-player-count' && server && catalog.some(entry => entry.id === addon.id && entry.enabled) && <MinecraftPlayers key={server.identifier} serverId={server.identifier} />}
        {addon.id === 'server-splitter' && server && catalog.some(entry => entry.id === addon.id && entry.enabled) && <ServerSplitter key={server.identifier} serverId={server.identifier} />}
        {addon.id === 'subdomain-manager' && server && catalog.some((entry) => entry.id === addon.id && entry.enabled) && <ServerSubdomains key={server.identifier} serverId={server.identifier} />}
        {addon.id === 'minecraft-bedrock-map-manager' && server && catalog.some((entry) => entry.id === addon.id && entry.enabled) && <BedrockWorlds key={server.identifier} serverId={server.identifier} />}
        {addon.id === 'arma-reforger-mod-manager' && server && catalog.some((entry) => entry.id === addon.id && entry.enabled) && <ReforgerMods serverId={server.identifier} />}
        {startupPresetMessage && addon.id === 'startup-presets' && <p aria-live="polite" className="mt-2 text-[10px] text-seprator-muted">{startupPresetMessage}</p>}
        {iconMessage && addon.id === 'minecraft-icon-changer' && <p aria-live="polite" className="mt-2 text-[10px] text-seprator-muted">{iconMessage}</p>}
        {addon.id === 'minecraft-world-manager' && server && <button type="button" disabled={worldBusy} onClick={() => void loadWorldBackups(server.identifier)} className="mt-2 rounded border border-seprator-border px-2.5 py-1.5 text-[10px] text-seprator-text disabled:opacity-50">{worldBusy ? 'Loading…' : 'Load snapshots'}</button>}
        {worldMessage && addon.id === 'minecraft-world-manager' && <p aria-live="polite" className="mt-2 text-[10px] text-seprator-muted">{worldMessage}</p>}
        {addon.id === 'minecraft-world-manager' && worldBackups.length > 0 && <div className="mt-2 space-y-1">{worldBackups.map((backup) => <div key={backup.uuid} className="flex items-center justify-between gap-2 rounded border border-seprator-border p-2 text-[10px]"><span className="truncate text-seprator-muted">{backup.name} · {backup.completed_at ? backup.is_successful ? 'complete' : 'failed' : 'processing'} · {(backup.bytes / 1048576).toFixed(1)} MiB</span><button type="button" disabled={worldBusy || !backup.is_successful || !backup.completed_at} onClick={() => server && void restoreWorldBackup(server.identifier, backup)} className="shrink-0 rounded border border-rose-500/30 px-2 py-1 text-rose-300 disabled:opacity-40">Restore full backup</button></div>)}</div>}
        {minecraftStatus && addon.id === 'minecraft-player-count' && <div className="mt-3 rounded-md bg-seprator-surface/70 p-2 text-[10px] text-seprator-muted"><strong className="text-seprator-text">{minecraftStatus.players_online}/{minecraftStatus.players_max} players</strong> · {minecraftStatus.version} · {minecraftStatus.latency_ms} ms<p className="mt-1 truncate">{minecraftStatus.motd || 'No MOTD reported'}</p></div>}
      </>
    );

    return <div className="space-y-5">
      {activeAddon ? (
        <>
          <section className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setSearchParams({})} className="inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Tools</span>
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold text-seprator-text">{activeAddon.name}</h1>
                  <span className="rounded-full border border-seprator-border bg-seprator-surface px-2 py-0.5 text-[10px] text-seprator-muted">{activeAddon.category}</span>
                </div>
                <p className="text-xs text-seprator-muted">{activeAddon.description}</p>
              </div>
            </div>
            <button type="button" role="switch" aria-checked={activeAddon.enabled} aria-label={`Toggle ${activeAddon.name}`} disabled={busyId === activeAddon.id || loading} onClick={() => void toggle(activeAddon)} className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${activeAddon.enabled ? 'bg-seprator-primary' : 'bg-seprator-surface'}`}><span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${activeAddon.enabled ? 'translate-x-4' : 'translate-x-0'}`} /></button>
          </section>

          {error && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</div>}

          {activeAddon.enabled && (
            <section className="seprator-glass space-y-4 p-5">
              {activeAddon.id === 'simple-schedule' && server && (
                <div className="space-y-3">
                  <div><h2 className="text-sm font-semibold text-seprator-text">Simple daily schedule</h2><p className="text-[11px] text-seprator-muted">Creates a real panel schedule. Time uses the panel’s configured timezone.</p></div>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="space-y-1 text-[10px] text-seprator-muted">Time<input type="time" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} className="seprator-input block" /></label>
                    <label className="space-y-1 text-[10px] text-seprator-muted">Action<select value={scheduleAction} onChange={(event) => setScheduleAction(event.target.value as typeof scheduleAction)} className="seprator-input block"><option value="restart">Restart server</option><option value="backup">Create backup</option><option value="command">Send command</option></select></label>
                    {scheduleAction === 'command' && <label className="min-w-64 flex-1 space-y-1 text-[10px] text-seprator-muted">Command<input value={scheduleCommand} maxLength={500} onChange={(event) => setScheduleCommand(event.target.value)} className="seprator-input block w-full" /></label>}
                    <label className="flex items-center gap-2 pb-2 text-[11px] text-seprator-muted"><input type="checkbox" checked={scheduleOnlineOnly} onChange={(event) => setScheduleOnlineOnly(event.target.checked)} />Only when server is online</label>
                    <button type="button" disabled={featureBusy} onClick={() => void createSimpleSchedule(server.identifier)} className="rounded-md bg-seprator-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{featureBusy ? 'Creating…' : 'Create daily schedule'}</button>
                  </div>
                  {scheduleMessage && <p role="status" className="text-[11px] text-emerald-400">{scheduleMessage}</p>}
                </div>
              )}
              {['simple-schedule', 'schedule-presets'].includes(activeAddon.id) && server && (
                <div className="space-y-3 border-t border-seprator-border pt-3">
                  <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-seprator-text">Server schedules</h2><p className="text-[11px] text-seprator-muted">Live schedules from the panel API.</p></div><button type="button" disabled={featureBusy} onClick={() => void refreshSchedules(server.identifier)} className="rounded-md border border-seprator-border px-3 py-1.5 text-xs text-seprator-text disabled:opacity-50">{featureBusy ? 'Loading…' : scheduleListLoaded ? 'Refresh' : 'Load schedules'}</button></div>
                  {scheduleListLoaded && <div className="space-y-2">{schedules.length === 0 ? <p className="text-xs text-seprator-muted">No schedules exist for this server.</p> : schedules.map((schedule) => <article key={schedule.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-seprator-border p-3"><div className="min-w-48 flex-1"><div className="text-xs font-medium text-seprator-text">{schedule.name}</div><div className="text-[10px] text-seprator-muted">{schedule.cron.minute} {schedule.cron.hour} {schedule.cron.day_of_month} {schedule.cron.month} {schedule.cron.day_of_week} · {schedule.is_active ? 'active' : 'paused'} · {schedule.tasks.length} task(s)</div></div><div className="flex gap-1.5"><button type="button" disabled={scheduleBusyId === schedule.id || schedule.is_processing} onClick={() => void manageSchedule(server.identifier, schedule, 'run')} className="rounded border border-seprator-border px-2 py-1 text-[10px] text-seprator-text disabled:opacity-40">Run now</button><button type="button" disabled={scheduleBusyId === schedule.id} onClick={() => void manageSchedule(server.identifier, schedule, 'toggle')} className="rounded border border-seprator-border px-2 py-1 text-[10px] text-seprator-text disabled:opacity-40">{schedule.is_active ? 'Pause' : 'Resume'}</button><button type="button" disabled={scheduleBusyId === schedule.id} onClick={() => void manageSchedule(server.identifier, schedule, 'delete')} className="rounded border border-rose-500/30 px-2 py-1 text-[10px] text-rose-400 disabled:opacity-40">Delete</button></div></article>)}</div>}
                </div>
              )}
              {renderToolControls(activeAddon)}
            </section>
          )}

          <section className="seprator-glass space-y-4 p-5">
            <div>
              <h2 className="text-sm font-semibold text-seprator-text">Tool Settings</h2>
              <p className="text-xs text-seprator-muted">Customize {activeAddon.name} options for this server.</p>
            </div>
            <NativeAddonOptions
              key={activeAddon.id}
              addon={activeAddon.id}
              draft={toolConfigText}
              change={(text) => {
                setToolConfigText(text);
                setToolSaved(false);
              }}
            />
            <details>
              <summary className="mb-2 cursor-pointer text-xs text-seprator-muted">Advanced JSON</summary>
              <textarea
                aria-label="Tool configuration JSON"
                value={toolConfigText}
                onChange={(event) => {
                  setToolConfigText(event.target.value);
                  setToolSaved(false);
                }}
                spellCheck={false}
                className="seprator-input min-h-40 w-full font-mono text-xs"
              />
            </details>
            <div className="flex items-center justify-end gap-3">
              {toolSaved && <span className="text-xs text-emerald-400"><Check className="mr-1 inline h-3.5 w-3.5" />Saved</span>}
              <button
                type="button"
                disabled={busyId === activeAddon.id}
                onClick={() => void saveToolSettings(activeAddon)}
                className="rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
              >
                {busyId === activeAddon.id ? 'Saving…' : 'Save Tool Settings'}
              </button>
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4"><div><div className="flex items-center gap-2"><Puzzle className="h-4 w-4 text-seprator-primary" /><h1 className="text-xl font-bold text-seprator-text">Server tools</h1></div><p className="mt-1 text-xs text-seprator-muted">Enabled, game-compatible tools for this server.</p></div><div className="text-right text-xs text-seprator-muted"><div>{server?.name ?? (loading ? 'Loading server…' : 'Server')}</div><div className="font-mono">{server?.nest || 'Unknown nest'} / {server?.egg || 'Unknown egg'}{family ? ` · ${family}` : ''}</div></div></section>
          {error && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</div>}
          <div className="flex items-center justify-between text-xs text-seprator-muted"><span>{enabledTools.length} enabled tools</span><span>State saved per server</span></div>
          {enabledTools.length === 0 ? (
            <div className="seprator-glass p-8 text-center text-xs text-seprator-muted">
              No compatible addons are enabled for this server.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{enabledTools.map((addon) => <article key={addon.id} className="seprator-glass flex min-h-36 flex-col justify-between border-seprator-primary/35 p-4">
              <div><div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-seprator-text">{addon.name}</h2><span className="text-[10px] text-seprator-subtle">{addon.category}</span></div></div><p className="mt-2 text-xs text-seprator-muted">{addon.description}</p></div>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => setSearchParams({ tool: addon.id })} className="rounded-md bg-seprator-primary px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-seprator-primary-hover">Open Tool</button>
                <button type="button" disabled={busyId === addon.id} onClick={() => { setEditing(addon); setConfigText(JSON.stringify(addon.config ?? {}, null, 2)); setSaved(false); }} className="inline-flex items-center gap-1 rounded-md border border-seprator-border px-2.5 py-1.5 text-[10px] text-seprator-text disabled:opacity-50"><Settings2 className="h-3.5 w-3.5" />Options</button>
              </div>
            </article>)}</div>
          )}
        </>
      )}

      {editing &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overscroll-contain" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditing(null); }}>
            <section role="dialog" aria-modal="true" className="seprator-glass seprator-scroll-contain max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl space-y-3 overflow-y-auto p-5">
              <header className="flex items-center justify-between"><div><h2 className="text-lg font-semibold text-seprator-text">{editing.name} · {server?.name}</h2><p className="text-xs text-seprator-muted">Options for this server only.</p></div><button type="button" onClick={() => setEditing(null)} className="text-xs text-seprator-muted">Close</button></header>
              <NativeAddonOptions key={editing.id} addon={editing.id} draft={configText} change={setConfigText} />
              <details><summary className="mb-2 cursor-pointer text-xs text-seprator-muted">Advanced JSON</summary>
              <textarea value={configText} onChange={(event) => setConfigText(event.target.value)} spellCheck={false} className="seprator-input min-h-48 w-full font-mono text-xs" /></details>
              {saved && <p className="text-xs text-emerald-400"><Check className="mr-1 inline h-3.5 w-3.5" />Saved</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-muted">Close</button><button type="button" disabled={busyId === editing.id} onClick={() => void saveConfig()} className="rounded-lg bg-seprator-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Save options</button></div>
            </section>
          </div>,
          document.body
        )}
      {motdOpen && server &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overscroll-contain">
            <section role="dialog" aria-modal="true" aria-labelledby="motd-title" className="seprator-glass seprator-scroll-contain w-[calc(100%-2rem)] max-w-xl space-y-4 p-5">
              <header className="flex items-start justify-between"><div><h2 id="motd-title" className="text-lg font-semibold text-seprator-text">Minecraft MOTD</h2><p className="mt-1 text-xs text-seprator-muted">Use Minecraft color codes like <code>&amp;a</code>, <code>&amp;l</code>, and <code>&amp;r</code>. Updates only the MOTD property.</p></div><button type="button" onClick={() => setMotdOpen(false)} className="text-xs text-seprator-muted">Close</button></header>
              <input autoFocus maxLength={256} value={motdDraft} onChange={(event) => setMotdDraft(event.target.value.replace(/[\r\n\u0000-\u001f]/g, ''))} className="seprator-input w-full font-mono text-sm" aria-label="Minecraft MOTD text" />
              <div className="rounded-lg border border-seprator-border bg-black/50 p-4 font-mono text-sm whitespace-pre-wrap break-words">{renderMotdPreview(motdDraft)}</div>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setMotdOpen(false)} className="rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-muted">Cancel</button><button type="button" disabled={motdBusy} onClick={() => void saveMotd(server.identifier)} className="rounded-lg bg-seprator-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{motdBusy ? 'Saving…' : 'Save MOTD'}</button></div>
            </section>
          </div>,
          document.body
        )}
      {configOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overscroll-contain">
            <section role="dialog" aria-modal="true" aria-labelledby="minecraft-config-title" className="seprator-glass seprator-scroll-contain w-[calc(100%-2rem)] max-w-3xl space-y-3 p-5">
              <header className="flex items-start justify-between"><div><h2 id="minecraft-config-title" className="text-lg font-semibold text-seprator-text">Minecraft server.properties</h2><p className="text-xs text-seprator-muted">Reads and writes this server’s actual config file through the panel file API. Review changes before saving. Validates key=value syntax, duplicate keys, control characters, and a 256 KiB file limit.</p></div><button type="button" onClick={() => setConfigOpen(false)} className="text-xs text-seprator-muted">Close</button></header>
              <textarea autoFocus value={serverProperties} onChange={(event) => setServerProperties(event.target.value)} spellCheck={false} disabled={configLoading} className="seprator-input min-h-[55vh] w-full font-mono text-xs disabled:opacity-60" />
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setConfigOpen(false)} className="rounded-lg border border-seprator-border px-3 py-2 text-xs text-seprator-muted">Cancel</button><button type="button" disabled={configLoading} onClick={() => server && void saveMinecraftConfig(server.identifier)} className="rounded-lg bg-seprator-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{configLoading ? 'Loading…' : 'Save file'}</button></div>
            </section>
          </div>,
          document.body
        )}
    </div>;
  }}</ServerShell>;
};

