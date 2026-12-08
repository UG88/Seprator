import type { ServerItem, ServerStatus } from '../types/seprator';
import { detectGameFamily, displayGameMetadata } from '../data/gameFamily';

function getXsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export async function pteroFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !headers['Content-Type'] && typeof init.body === 'string') {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && method !== 'HEAD') {
    const xsrf = getXsrfToken();
    if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
  }

  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers,
  });

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const msg =
      data?.errors?.[0]?.detail ||
      data?.message ||
      `HTTP ${res.status} ${res.statusText}`;
    throw new Error(msg);
  }
  return data as T;
}

export interface PteroAllocation {
  id: number;
  ip: string;
  ip_alias: string | null;
  port: number;
  notes: string | null;
  is_default: boolean;
}

export interface PteroServer {
  identifier: string;
  uuid: string;
  name: string;
  node: string;
  description: string;
  status: string | null;
  is_suspended: boolean;
  is_installing: boolean;
  invocation: string;
  docker_image: string;
  sftp_details: { ip: string; port: number };
  limits: { memory: number; swap: number; disk: number; io: number; cpu: number };
  feature_limits: { databases: number; allocations: number; backups: number };
  allocations: PteroAllocation[];
  egg: string;
  nest: string;
}

export interface PteroResources {
  current_state: 'running' | 'starting' | 'stopping' | 'offline';
  is_suspended: boolean;
  resources: {
    memory_bytes: number;
    cpu_absolute: number;
    disk_bytes: number;
    network_rx_bytes: number;
    network_tx_bytes: number;
    uptime: number;
  };
}

export interface PteroFileObject {
  name: string;
  mode: string;
  mode_bits: string;
  size: number;
  is_file: boolean;
  is_symlink: boolean;
  mimetype: string;
  created_at: string;
  modified_at: string;
}

export interface PteroDatabase {
  id: string;
  host: { address: string; port: number };
  name: string;
  username: string;
  connections_from: string;
  max_connections: number;
  password?: string;
}

export interface PteroScheduleTask {
  id: number;
  sequence_id: number;
  action: string;
  payload: string;
  time_offset: number;
  is_queued: boolean;
  continue_on_failure: boolean;
}

export interface PteroSchedule {
  id: number;
  name: string;
  cron: { day_of_week: string; day_of_month: string; month: string; hour: string; minute: string };
  is_active: boolean;
  is_processing: boolean;
  only_when_online: boolean;
  last_run_at: string | null;
  next_run_at: string | null;
  tasks: PteroScheduleTask[];
}

export interface PteroSubuser {
  uuid: string;
  username: string;
  email: string;
  image: string;
  '2fa_enabled': boolean;
  created_at: string;
  permissions: string[];
}

export interface PteroBackup {
  uuid: string;
  name: string;
  ignored_files: string[];
  sha256_hash: string | null;
  bytes: number;
  created_at: string;
  completed_at: string | null;
  is_successful: boolean;
  is_locked: boolean;
}

export interface PteroStartupVariable {
  name: string;
  description: string;
  env_variable: string;
  default_value: string;
  server_value: string;
  is_editable: boolean;
  rules: string;
}

export interface PteroActivityLog {
  id: string;
  event: string;
  timestamp: string;
  ip: string | null;
  properties: Record<string, unknown>;
  actor?: { username?: string; email?: string };
}

export interface PteroAccount {
  id: number;
  admin: boolean;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  language: string;
}

export interface PteroApiKey {
  identifier: string;
  description: string;
  allowed_ips: string[];
  last_used_at: string | null;
  created_at: string;
}

export interface PteroSshKey {
  name: string;
  fingerprint: string;
  public_key: string;
  created_at: string;
}

// --- Server Details, Resources, WebSocket & Power ---
export async function getServer(id: string): Promise<PteroServer> {
  const res = await pteroFetch<{ attributes: Record<string, unknown> }>(
    `/api/client/servers/${encodeURIComponent(id)}?include=egg`
  );
  const a = res.attributes;
  const rel = (a.relationships ?? {}) as Record<string, { data?: Array<{ attributes: PteroAllocation }> }>;
  const eggRelation = (a.relationships as Record<string, unknown> | undefined)?.egg;
  const eggData = eggRelation && typeof eggRelation === 'object' ? ((eggRelation as { data?: unknown }).data ?? eggRelation) : undefined;
  const eggRecord = Array.isArray(eggData) ? eggData[0] : eggData;
  const eggAttributes = eggRecord && typeof eggRecord === 'object' ? ((eggRecord as Record<string, unknown>).attributes ?? eggRecord) as Record<string, unknown> : {};
  return {
    identifier: String(a.identifier),
    uuid: String(a.uuid),
    name: String(a.name),
    node: String(a.node),
    description: String(a.description ?? ''),
    status: (a.status as string | null) ?? null,
    is_suspended: Boolean(a.is_suspended),
    is_installing: Boolean(a.is_installing),
    invocation: String(a.invocation ?? ''),
    docker_image: String(a.docker_image ?? ''),
    sftp_details: (a.sftp_details as { ip: string; port: number }) ?? { ip: '', port: 2022 },
    limits: a.limits as PteroServer['limits'],
    feature_limits: a.feature_limits as PteroServer['feature_limits'],
    allocations: (rel.allocations?.data ?? []).map((x) => x.attributes),
    egg: String(eggAttributes.name ?? a.egg ?? ''),
    nest: String(eggAttributes.nest_name ?? eggAttributes.nest ?? a.nest ?? ''),
  };
}

export function getSessionCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function setSessionCache<T>(key: string, value: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function usableResources(value: unknown): value is PteroResources {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<PteroResources>;
  const metrics = record.resources;
  return ['running', 'starting', 'stopping', 'offline'].includes(String(record.current_state))
    && Boolean(metrics && [metrics.cpu_absolute, metrics.memory_bytes, metrics.disk_bytes]
      .every((measure) => Number.isFinite(measure) && measure >= 0));
}

export async function getServerResources(id: string, signal?: AbortSignal): Promise<PteroResources> {
  const res = await pteroFetch<{ attributes: PteroResources }>(
    `/api/client/servers/${encodeURIComponent(id)}/resources`, { cache: 'no-store', signal }
  );
  if (!usableResources(res.attributes)) throw new Error('The panel returned incomplete resource measurements.');
  return res.attributes;
}

export function mapPanelServer(
  entry: Record<string, unknown>,
  liveResources?: Record<string, PteroResources>,
): ServerItem {
  const attr = (entry.attributes ?? entry) as Record<string, unknown>;
  const limits = (attr.limits ?? {}) as Record<string, number>;
  const rel = (attr.relationships ?? {}) as Record<string, unknown>;
  const allocData = ((rel.allocations as Record<string, unknown> | undefined)?.data ?? []) as Array<{
    attributes?: { ip?: string; ip_alias?: string; port?: number; is_default?: boolean };
  }>;
  const primaryAlloc = allocData.find((a) => a.attributes?.is_default) ?? allocData[0];
  const ip = primaryAlloc?.attributes?.ip_alias || primaryAlloc?.attributes?.ip || '';
  const port = primaryAlloc?.attributes?.port;
  const statusRaw = String(attr.status ?? '');
  const eggMeta = rel.egg ?? attr.egg;
  const nestMeta = rel.nest ?? attr.nest;
  const gameFamily = detectGameFamily(nestMeta, eggMeta, attr.docker_image, attr.invocation);
  const id = String(attr.identifier ?? attr.uuid);
  const res = liveResources?.[id];
  const resolvedStatus: ServerStatus = statusRaw === 'installing' || attr.is_installing
    ? 'installing' : attr.is_suspended ? 'offline' : res?.current_state ?? 'unknown';

  return {
    id,
    uuid: String(attr.uuid ?? ''),
    name: String(attr.name ?? 'Server'),
    node: String(attr.node ?? '—'),
    allocation: ip && port ? `${ip}:${port}` : '—',
    egg: displayGameMetadata(eggMeta, (attr.invocation as string | undefined)?.split(' ')[0] || gameFamily || 'Unknown egg'),
    nest: displayGameMetadata(nestMeta, gameFamily || 'Unknown nest'),
    bannerGradient: 'from-indigo-500/25 via-cyan-500/10 to-transparent',
    status: resolvedStatus,
    metricsAvailable: Boolean(res),
    cpuPercent: res ? Math.round(res.resources.cpu_absolute * 10) / 10 : 0,
    cpuLimit: limits.cpu ?? 0,
    memoryMb: res ? Math.round(res.resources.memory_bytes / 1048576) : 0,
    memoryLimitMb: limits.memory ?? 0,
    diskMb: res ? Math.round(res.resources.disk_bytes / 1048576) : 0,
    diskLimitMb: limits.disk ?? 0,
  };
}

export interface ClientOverviewResponse {
  servers: { data?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
  resources: Record<string, { attributes?: PteroResources } & Partial<PteroResources>>;
}

export type ServerListScope = 'personal' | 'admin' | 'admin-all';

export async function getClientOverview(withResources = true, signal?: AbortSignal, scope: ServerListScope = 'personal'): Promise<{
  entries: Array<Record<string, unknown>>;
  resourcesById: Record<string, PteroResources>;
} | null> {
  try {
    const params = new URLSearchParams({ resources: String(withResources) });
    if (scope !== 'personal') params.set('type', scope);
    const res = await fetch(`/api/seprator/client/overview?${params}`, {
      credentials: 'include', cache: 'no-store', signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      if (res.status === 404 || res.status >= 500) return directClientOverview(withResources, signal, scope).catch(() => null);
      return null;
    }
    const json = (await res.json()) as ClientOverviewResponse | null;
    if (!json) return null;
    const entries = Array.isArray(json.servers)
      ? json.servers
      : Array.isArray(json.servers?.data)
        ? json.servers.data
        : null;
    if (!entries) return null;
    const resourcesById: Record<string, PteroResources> = {};
    for (const [id, raw] of Object.entries(json.resources ?? {})) {
      const attrs = (raw?.attributes ?? raw) as PteroResources | undefined;
      if (usableResources(attrs)) {
        resourcesById[id] = attrs;
      }
    }
    return { entries, resourcesById };
  } catch {
    if (signal?.aborted) return null;
    return directClientOverview(withResources, signal, scope).catch(() => null);
  }
}

async function directClientOverview(withResources: boolean, signal: AbortSignal | undefined, scope: ServerListScope) {
  const servers = new Map<string, Record<string, unknown>>();
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const params = new URLSearchParams({ include: 'egg', per_page: '100', page: String(page) });
    if (scope !== 'personal') params.set('type', scope);
    const result = await pteroFetch<{ data: Record<string, unknown>[]; meta?: { pagination?: { total_pages: number } } }>(
      `/api/client?${params}`, { cache: 'no-store', signal },
    );
    if (!Array.isArray(result.data)) return null;
    if (page === 1) pages = result.meta?.pagination?.total_pages ?? 1;
    if (result.data.length === 0) break;
    for (const entry of result.data) {
      const attrs = (entry.attributes ?? entry) as Record<string, unknown>;
      const id = attrs.identifier ?? attrs.uuid;
      if (typeof id === 'string') servers.set(id, entry);
    }
  }
  const resourcesById: Record<string, PteroResources> = {};
  if (withResources) {
    const ids = servers.keys();
    await Promise.all(Array.from({ length: Math.min(8, servers.size) }, async () => {
      for (const id of ids) {
        if (signal?.aborted) break;
        try { resourcesById[id] = await getServerResources(id, signal); } catch { /* This server's measurements are unavailable. */ }
      }
    }));
  }
  if (signal?.aborted) return null;
  return { entries: [...servers.values()], resourcesById };
}

export async function getWebsocketToken(id: string): Promise<{ token: string; socket: string }> {
  const res = await pteroFetch<{ data: { token: string; socket: string } }>(
    `/api/client/servers/${encodeURIComponent(id)}/websocket`
  );
  return res.data;
}

export function sendPowerSignal(id: string, signal: 'start' | 'restart' | 'stop' | 'kill'): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/power`, {
    method: 'POST',
    body: JSON.stringify({ signal }),
  });
}

export function sendCommand(id: string, command: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/command`, {
    method: 'POST',
    body: JSON.stringify({ command }),
  });
}

// --- Files ---
export async function listFiles(id: string, directory = '/'): Promise<PteroFileObject[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: PteroFileObject }> }>(
    `/api/client/servers/${encodeURIComponent(id)}/files/list?directory=${encodeURIComponent(directory)}`
  );
  return res.data.map((d) => d.attributes);
}

export async function getFileContents(id: string, file: string): Promise<string> {
  const res = await fetch(
    `/api/client/servers/${encodeURIComponent(id)}/files/contents?file=${encodeURIComponent(file)}`,
    { credentials: 'include', headers: { Accept: 'text/plain' } }
  );
  if (!res.ok) throw new Error(`Failed to read file (HTTP ${res.status})`);
  return res.text();
}

export async function writeFileContents(id: string, file: string, content: string): Promise<void> {
  const xsrf = getXsrfToken();
  const res = await fetch(
    `/api/client/servers/${encodeURIComponent(id)}/files/write?file=${encodeURIComponent(file)}`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'text/plain', ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}) },
      body: content,
    }
  );
  if (!res.ok) throw new Error(`Failed to save file (HTTP ${res.status})`);
}

export function createDirectory(id: string, root: string, name: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/files/create-folder`, {
    method: 'POST',
    body: JSON.stringify({ root, name }),
  });
}

export function deleteFiles(id: string, root: string, files: string[]): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/files/delete`, {
    method: 'POST',
    body: JSON.stringify({ root, files }),
  });
}

export function renameFile(id: string, root: string, from: string, to: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/files/rename`, {
    method: 'PUT',
    body: JSON.stringify({ root, files: [{ from, to }] }),
  });
}

export function copyFile(id: string, location: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/files/copy`, {
    method: 'POST',
    body: JSON.stringify({ location }),
  });
}

export async function compressFiles(id: string, root: string, files: string[]): Promise<PteroFileObject> {
  const res = await pteroFetch<{ attributes: PteroFileObject }>(
    `/api/client/servers/${encodeURIComponent(id)}/files/compress`,
    {
      method: 'POST',
      body: JSON.stringify({ root, files }),
    }
  );
  return res.attributes;
}

export function decompressFile(id: string, root: string, file: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/files/decompress`, {
    method: 'POST',
    body: JSON.stringify({ root, file }),
  });
}

export function chmodFile(id: string, root: string, file: string, mode: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/files/chmod`, {
    method: 'POST',
    body: JSON.stringify({ root, files: [{ file, mode }] }),
  });
}

export async function getUploadUrl(id: string): Promise<string> {
  const res = await pteroFetch<{ attributes: { url: string } }>(
    `/api/client/servers/${encodeURIComponent(id)}/files/upload`
  );
  return res.attributes.url;
}

export async function getDownloadUrl(id: string, file: string): Promise<string> {
  const res = await pteroFetch<{ attributes: { url: string } }>(
    `/api/client/servers/${encodeURIComponent(id)}/files/download?file=${encodeURIComponent(file)}`
  );
  return res.attributes.url;
}

// --- Databases ---
export async function listDatabases(id: string): Promise<PteroDatabase[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: Record<string, unknown> }> }>(
    `/api/client/servers/${encodeURIComponent(id)}/databases?include=password`
  );
  return res.data.map((d) => {
    const a = d.attributes;
    const rel = (a.relationships ?? {}) as Record<string, { attributes?: { password?: string } }>;
    return {
      id: String(a.id),
      host: a.host as PteroDatabase['host'],
      name: String(a.name),
      username: String(a.username),
      connections_from: String(a.connections_from ?? '%'),
      max_connections: Number(a.max_connections ?? 0),
      password: rel.password?.attributes?.password,
    };
  });
}

export async function createDatabase(id: string, database: string, remote = '%'): Promise<PteroDatabase> {
  const res = await pteroFetch<{ attributes: Record<string, unknown> }>(
    `/api/client/servers/${encodeURIComponent(id)}/databases`,
    { method: 'POST', body: JSON.stringify({ database, remote }) }
  );
  const a = res.attributes;
  return {
    id: String(a.id),
    host: a.host as PteroDatabase['host'],
    name: String(a.name),
    username: String(a.username),
    connections_from: String(a.connections_from ?? '%'),
    max_connections: Number(a.max_connections ?? 0),
  };
}

export async function rotateDatabasePassword(id: string, dbId: string): Promise<PteroDatabase> {
  const res = await pteroFetch<{ attributes: Record<string, unknown> }>(
    `/api/client/servers/${encodeURIComponent(id)}/databases/${encodeURIComponent(dbId)}/rotate-password`,
    { method: 'POST' }
  );
  const a = res.attributes;
  const rel = (a.relationships ?? {}) as Record<string, { attributes?: { password?: string } }>;
  return {
    id: String(a.id),
    host: (a.host as { address: string; port: number }) ?? { address: '', port: 3306 },
    name: String(a.name),
    username: String(a.username),
    connections_from: String(a.connections_from ?? '%'),
    max_connections: Number(a.max_connections ?? 0),
    password: rel.password?.attributes?.password,
  };
}

export function deleteDatabase(id: string, dbId: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/databases/${encodeURIComponent(dbId)}`, {
    method: 'DELETE',
  });
}

// --- Schedules ---
export async function listSchedules(id: string): Promise<PteroSchedule[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: Record<string, unknown> }> }>(
    `/api/client/servers/${encodeURIComponent(id)}/schedules`
  );
  return res.data.map((d) => {
    const a = d.attributes;
    const rel = (a.relationships ?? {}) as Record<string, { data?: Array<{ attributes: PteroScheduleTask }> }>;
    return {
      ...(a as unknown as PteroSchedule),
      tasks: (rel.tasks?.data ?? []).map((t) => t.attributes),
    };
  });
}

export interface SchedulePayload {
  name: string;
  is_active: boolean;
  only_when_online: boolean;
  minute: string;
  hour: string;
  day_of_month: string;
  month: string;
  day_of_week: string;
}

export async function createSchedule(id: string, payload: SchedulePayload): Promise<PteroSchedule> {
  const res = await pteroFetch<{ attributes: PteroSchedule }>(
    `/api/client/servers/${encodeURIComponent(id)}/schedules`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
  return { ...res.attributes, tasks: res.attributes.tasks ?? [] };
}

export async function updateSchedule(
  id: string,
  scheduleId: number,
  payload: SchedulePayload
): Promise<PteroSchedule> {
  const res = await pteroFetch<{ attributes: PteroSchedule }>(
    `/api/client/servers/${encodeURIComponent(id)}/schedules/${scheduleId}`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
  return { ...res.attributes, tasks: res.attributes.tasks ?? [] };
}

export function executeSchedule(id: string, scheduleId: number): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/schedules/${scheduleId}/execute`, {
    method: 'POST',
  });
}

export async function createScheduleTask(
  id: string,
  scheduleId: number,
  payload: { action: 'command' | 'power' | 'backup'; payload: string; time_offset: number; continue_on_failure?: boolean }
): Promise<PteroScheduleTask> {
  const res = await pteroFetch<{ attributes: PteroScheduleTask }>(
    `/api/client/servers/${encodeURIComponent(id)}/schedules/${scheduleId}/tasks`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
  return res.attributes;
}

export function deleteScheduleTask(id: string, scheduleId: number, taskId: number): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/schedules/${scheduleId}/tasks/${taskId}`, {
    method: 'DELETE',
  });
}

export function updateScheduleActive(id: string, schedule: PteroSchedule, isActive: boolean): Promise<unknown> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/schedules/${schedule.id}`, {
    method: 'POST',
    body: JSON.stringify({
      name: schedule.name,
      is_active: isActive,
      only_when_online: schedule.only_when_online,
      ...schedule.cron,
    }),
  });
}

export function deleteSchedule(id: string, scheduleId: number): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/schedules/${scheduleId}`, {
    method: 'DELETE',
  });
}

// --- Users ---
export async function listSubusers(id: string): Promise<PteroSubuser[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: PteroSubuser }> }>(
    `/api/client/servers/${encodeURIComponent(id)}/users`
  );
  return res.data.map((d) => d.attributes);
}

export async function createUser(id: string, email: string, permissions: string[]): Promise<PteroSubuser> {
  const res = await pteroFetch<{ attributes: PteroSubuser }>(
    `/api/client/servers/${encodeURIComponent(id)}/users`,
    { method: 'POST', body: JSON.stringify({ email, permissions }) }
  );
  return res.attributes;
}

export async function updateUser(id: string, uuid: string, permissions: string[]): Promise<PteroSubuser> {
  const res = await pteroFetch<{ attributes: PteroSubuser }>(
    `/api/client/servers/${encodeURIComponent(id)}/users/${encodeURIComponent(uuid)}`,
    { method: 'POST', body: JSON.stringify({ permissions }) }
  );
  return res.attributes;
}

export function deleteSubuser(id: string, uuid: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/users/${encodeURIComponent(uuid)}`, {
    method: 'DELETE',
  });
}

export const deleteUser = deleteSubuser;

// --- Backups ---
export async function listBackups(id: string): Promise<PteroBackup[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: PteroBackup }> }>(
    `/api/client/servers/${encodeURIComponent(id)}/backups`
  );
  return res.data.map((d) => d.attributes);
}

export async function createBackup(id: string, name?: string): Promise<PteroBackup> {
  const res = await pteroFetch<{ attributes: PteroBackup }>(
    `/api/client/servers/${encodeURIComponent(id)}/backups`,
    { method: 'POST', body: JSON.stringify(name ? { name } : {}) }
  );
  return res.attributes;
}

export async function getBackupDownloadUrl(id: string, uuid: string): Promise<string> {
  const res = await pteroFetch<{ attributes: { url: string } }>(
    `/api/client/servers/${encodeURIComponent(id)}/backups/${encodeURIComponent(uuid)}/download`
  );
  return res.attributes.url;
}

export async function toggleBackupLock(id: string, uuid: string): Promise<PteroBackup> {
  const res = await pteroFetch<{ attributes: PteroBackup }>(
    `/api/client/servers/${encodeURIComponent(id)}/backups/${encodeURIComponent(uuid)}/lock`,
    { method: 'POST' }
  );
  return res.attributes;
}

export function restoreBackup(id: string, uuid: string, truncate = false): Promise<void> {
  return pteroFetch(
    `/api/client/servers/${encodeURIComponent(id)}/backups/${encodeURIComponent(uuid)}/restore`,
    { method: 'POST', body: JSON.stringify({ truncate }) }
  );
}

export function deleteBackup(id: string, uuid: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/backups/${encodeURIComponent(uuid)}`, {
    method: 'DELETE',
  });
}

// --- Network Allocations ---
export async function listAllocations(id: string): Promise<PteroAllocation[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: PteroAllocation }> }>(
    `/api/client/servers/${encodeURIComponent(id)}/network/allocations`
  );
  return res.data.map((d) => d.attributes);
}

export function createAllocation(id: string): Promise<unknown> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/network/allocations`, { method: 'POST' });
}

export function setPrimaryAllocation(id: string, allocationId: number): Promise<unknown> {
  return pteroFetch(
    `/api/client/servers/${encodeURIComponent(id)}/network/allocations/${allocationId}/primary`,
    { method: 'POST' }
  );
}

export async function setAllocationNotes(id: string, allocationId: number, notes: string): Promise<PteroAllocation> {
  const res = await pteroFetch<{ attributes: PteroAllocation }>(
    `/api/client/servers/${encodeURIComponent(id)}/network/allocations/${allocationId}`,
    { method: 'POST', body: JSON.stringify({ notes }) }
  );
  return res.attributes;
}

export function deleteAllocation(id: string, allocationId: number): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/network/allocations/${allocationId}`, {
    method: 'DELETE',
  });
}

// --- Startup ---
export async function getStartup(id: string): Promise<{
  startupCommand: string;
  dockerImages: Record<string, string>;
  variables: PteroStartupVariable[];
}> {
  const res = await pteroFetch<{
    data: Array<{ attributes: PteroStartupVariable }>;
    meta: { startup_command: string; docker_images: Record<string, string> };
  }>(`/api/client/servers/${encodeURIComponent(id)}/startup`);
  return {
    startupCommand: res.meta.startup_command,
    dockerImages: res.meta.docker_images ?? {},
    variables: res.data.map((d) => d.attributes),
  };
}

export function updateStartupVariable(id: string, key: string, value: string): Promise<unknown> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/startup/variable`, {
    method: 'PUT',
    body: JSON.stringify({ key, value }),
  });
}

// --- Settings ---
export function renameServer(id: string, name: string, description?: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/settings/rename`, {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  });
}

export function updateDockerImage(id: string, docker_image: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/settings/docker-image`, {
    method: 'PUT',
    body: JSON.stringify({ docker_image }),
  });
}

export function reinstallServer(id: string): Promise<void> {
  return pteroFetch(`/api/client/servers/${encodeURIComponent(id)}/settings/reinstall`, {
    method: 'POST',
  });
}

// --- Activity ---
export async function listServerActivity(id: string): Promise<PteroActivityLog[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: PteroActivityLog }> }>(
    `/api/client/servers/${encodeURIComponent(id)}/activity?include=actor`
  );
  return res.data.map((d) => d.attributes);
}

// --- Account, API Keys, SSH Keys ---
export async function getAccount(): Promise<PteroAccount> {
  const res = await pteroFetch<{ attributes: PteroAccount }>('/api/client/account');
  return res.attributes;
}

export function updateAccountEmail(email: string, password: string): Promise<void> {
  return pteroFetch('/api/client/account/email', {
    method: 'PUT',
    body: JSON.stringify({ email, password }),
  });
}

export function updateAccountPassword(
  current_password: string,
  password: string,
  password_confirmation: string
): Promise<void> {
  return pteroFetch('/api/client/account/password', {
    method: 'PUT',
    body: JSON.stringify({ current_password, password, password_confirmation }),
  });
}

export async function listApiKeys(): Promise<PteroApiKey[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: PteroApiKey }> }>('/api/client/account/api-keys');
  return res.data.map((d) => d.attributes);
}

export async function createApiKey(description: string, allowed_ips: string[] = []): Promise<PteroApiKey & { secret_token?: string }> {
  const res = await pteroFetch<{ attributes: PteroApiKey; meta?: { secret_token?: string } }>(
    '/api/client/account/api-keys',
    { method: 'POST', body: JSON.stringify({ description, allowed_ips }) }
  );
  return { ...res.attributes, secret_token: res.meta?.secret_token };
}

export function deleteApiKey(identifier: string): Promise<void> {
  return pteroFetch(`/api/client/account/api-keys/${encodeURIComponent(identifier)}`, { method: 'DELETE' });
}

export async function listSshKeys(): Promise<PteroSshKey[]> {
  const res = await pteroFetch<{ data: Array<{ attributes: PteroSshKey }> }>('/api/client/account/ssh-keys');
  return res.data.map((d) => d.attributes);
}

export async function createSshKey(name: string, public_key: string): Promise<PteroSshKey> {
  const res = await pteroFetch<{ attributes: PteroSshKey }>('/api/client/account/ssh-keys', {
    method: 'POST',
    body: JSON.stringify({ name, public_key }),
  });
  return res.attributes;
}

export function deleteSshKey(fingerprint: string): Promise<void> {
  return pteroFetch('/api/client/account/ssh-keys/remove', {
    method: 'POST',
    body: JSON.stringify({ fingerprint }),
  });
}
