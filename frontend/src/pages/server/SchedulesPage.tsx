import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { Clock, Play, Plus, Power, RefreshCw, Trash2, X } from 'lucide-react';
import {
  PteroSchedule,
  SchedulePayload,
  createSchedule,
  createScheduleTask,
  deleteSchedule,
  deleteScheduleTask,
  executeSchedule,
  listSchedules,
  updateScheduleActive,
} from '../../api/pterodactyl';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ServerShell } from '../../components/ServerShell';

const CRON_PRESETS: Array<{ label: string; cron: Omit<SchedulePayload, 'name' | 'is_active' | 'only_when_online'> }> = [
  { label: 'Every 5m', cron: { minute: '*/5', hour: '*', day_of_month: '*', month: '*', day_of_week: '*' } },
  { label: 'Hourly', cron: { minute: '0', hour: '*', day_of_month: '*', month: '*', day_of_week: '*' } },
  { label: 'Daily (00:00)', cron: { minute: '0', hour: '0', day_of_month: '*', month: '*', day_of_week: '*' } },
  { label: 'Weekly (Sun)', cron: { minute: '0', hour: '0', day_of_month: '*', month: '*', day_of_week: '0' } },
];

export const SchedulesPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [schedules, setSchedules] = useState<PteroSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PteroSchedule | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Create schedule modal
  const [createOpen, setCreateOpen] = useState(false);
  const [schName, setSchName] = useState('');
  const [minute, setMinute] = useState('*/5');
  const [hour, setHour] = useState('*');
  const [dayOfMonth, setDayOfMonth] = useState('*');
  const [month, setMonth] = useState('*');
  const [dayOfWeek, setDayOfWeek] = useState('*');
  const [isActive, setIsActive] = useState(true);
  const [onlyWhenOnline, setOnlyWhenOnline] = useState(true);
  const [creatingSch, setCreatingSch] = useState(false);

  // Add task modal
  const [taskSchedule, setTaskSchedule] = useState<PteroSchedule | null>(null);
  const [taskAction, setTaskAction] = useState<'command' | 'power' | 'backup'>('command');
  const [taskPayload, setTaskPayload] = useState('');
  const [taskOffset, setTaskOffset] = useState(0);
  const [taskContinue, setTaskContinue] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      setSchedules(await listSchedules(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load schedules');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (schedule: PteroSchedule) => {
    setBusyId(schedule.id);
    setError(null);
    try {
      await updateScheduleActive(id, schedule, !schedule.is_active);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update schedule');
    } finally {
      setBusyId(null);
    }
  };

  const handleRunNow = async (schedule: PteroSchedule) => {
    setBusyId(schedule.id);
    setError(null);
    setNotice(null);
    try {
      await executeSchedule(id, schedule.id);
      setNotice(`Triggered "${schedule.name}" to run now.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute schedule');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schName.trim()) return;
    setCreatingSch(true);
    setError(null);
    try {
      await createSchedule(id, {
        name: schName.trim(),
        minute: minute.trim() || '*',
        hour: hour.trim() || '*',
        day_of_month: dayOfMonth.trim() || '*',
        month: month.trim() || '*',
        day_of_week: dayOfWeek.trim() || '*',
        is_active: isActive,
        only_when_online: onlyWhenOnline,
      });
      setCreateOpen(false);
      setSchName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create schedule');
    } finally {
      setCreatingSch(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskSchedule) return;
    setCreatingTask(true);
    setError(null);
    try {
      await createScheduleTask(id, taskSchedule.id, {
        action: taskAction,
        payload: taskAction === 'backup' ? '' : taskPayload.trim(),
        time_offset: Number(taskOffset) || 0,
        continue_on_failure: taskContinue,
      });
      setTaskSchedule(null);
      setTaskPayload('');
      setTaskOffset(0);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add task');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleDeleteTask = async (scheduleId: number, taskId: number) => {
    setBusyId(scheduleId);
    setError(null);
    try {
      await deleteScheduleTask(id, scheduleId, taskId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      await deleteSchedule(id, deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete schedule');
    } finally {
      setBusyId(null);
      setDeleting(false);
    }
  };

  return (
    <ServerShell sectionTitle="Schedules">
      {() => (
        <div className="space-y-4 seprator-fade-up">
          <div className="seprator-glass flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h1 className="font-display text-base font-bold text-seprator-text">Schedules</h1>
              <p className="text-xs text-seprator-muted">Automated cron tasks configured for this server</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={load}
                className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Schedule</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="seprator-glass border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              {notice}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="seprator-glass space-y-3 p-4 animate-pulse">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-seprator-surface" />
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-36 rounded bg-seprator-surface" />
                        <div className="h-2.5 w-24 rounded bg-seprator-surface" />
                      </div>
                    </div>
                    <div className="h-7 w-20 rounded-lg bg-seprator-surface" />
                  </div>
                  <div className="h-10 rounded-lg bg-seprator-surface/60" />
                </div>
              ))}
            </div>
          ) : schedules.length === 0 ? (
            <div className="seprator-glass p-10 text-center text-xs text-seprator-muted">
              No schedules configured for this server.
            </div>
          ) : (
            <div className="space-y-3">
              {schedules.map((sch) => {
                const cronExpr = `${sch.cron.minute} ${sch.cron.hour} ${sch.cron.day_of_month} ${sch.cron.month} ${sch.cron.day_of_week}`;
                return (
                  <div key={sch.id} className="seprator-glass space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="rounded-lg bg-seprator-primary/15 p-2 text-seprator-primary">
                          <Clock className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-seprator-text">{sch.name}</h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                sch.is_active
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-seprator-surface text-seprator-muted'
                              }`}
                            >
                              {sch.is_active ? 'Active' : 'Inactive'}
                            </span>
                            {sch.only_when_online && (
                              <span className="rounded-full border border-seprator-border bg-seprator-surface px-2 py-0.5 text-[10px] text-seprator-muted">
                                Online only
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-seprator-cyan">{cronExpr}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === sch.id}
                          onClick={() => handleRunNow(sch)}
                          title="Run schedule now"
                          className="seprator-btn inline-flex items-center gap-1 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Run Now</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTaskSchedule(sch);
                            setTaskAction('command');
                            setTaskPayload('');
                            setTaskOffset(0);
                          }}
                          className="seprator-btn inline-flex items-center gap-1 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
                        >
                          <Plus className="h-3.5 w-3.5 text-seprator-cyan" />
                          <span>Add Task</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === sch.id}
                          onClick={() => handleToggle(sch)}
                          className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                        >
                          <Power className="h-3.5 w-3.5" />
                          <span>{sch.is_active ? 'Disable' : 'Enable'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === sch.id}
                          onClick={() => setDeleteTarget(sch)}
                          title="Delete schedule"
                          className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-red-500/50 hover:text-red-400 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-[11px] text-seprator-muted">
                      <span>Last run: {sch.last_run_at ? new Date(sch.last_run_at).toLocaleString() : 'Never'}</span>
                      <span>Next run: {sch.next_run_at ? new Date(sch.next_run_at).toLocaleString() : '—'}</span>
                    </div>

                    {sch.tasks.length > 0 && (
                      <div className="divide-y divide-seprator-border rounded-lg border border-seprator-border bg-seprator-surface/40">
                        {sch.tasks.map((t) => (
                          <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="rounded bg-seprator-surface px-1.5 py-0.5 font-mono text-[10px] text-seprator-muted">
                                #{t.sequence_id}
                              </span>
                              <span className="font-semibold uppercase text-seprator-cyan">{t.action}</span>
                              <span className="truncate font-mono text-seprator-text">{t.payload || '—'}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-seprator-muted">+{t.time_offset}s</span>
                              <button
                                type="button"
                                disabled={busyId === sch.id}
                                onClick={() => handleDeleteTask(sch.id, t.id)}
                                title="Delete task"
                                className="rounded p-1 text-seprator-muted hover:bg-red-500/15 hover:text-red-400 disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Create Schedule Modal */}
          {createOpen &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleCreateSchedule}
                  className="seprator-glass w-[calc(100%-2rem)] max-w-lg space-y-4 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">Create Schedule</h2>
                    <button type="button" onClick={() => setCreateOpen(false)} className="text-seprator-muted hover:text-seprator-text">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-seprator-muted">Schedule Name</label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={schName}
                      onChange={(e) => setSchName(e.target.value)}
                      placeholder="Daily Restart"
                      className="seprator-input w-full"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {CRON_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setMinute(p.cron.minute);
                          setHour(p.cron.hour);
                          setDayOfMonth(p.cron.day_of_month);
                          setMonth(p.cron.month);
                          setDayOfWeek(p.cron.day_of_week);
                        }}
                        className="rounded-md border border-seprator-border bg-seprator-surface px-2 py-1 text-[11px] text-seprator-muted hover:border-seprator-primary hover:text-seprator-text"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {[
                      { label: 'Minute', val: minute, set: setMinute },
                      { label: 'Hour', val: hour, set: setHour },
                      { label: 'Day (Mo)', val: dayOfMonth, set: setDayOfMonth },
                      { label: 'Month', val: month, set: setMonth },
                      { label: 'Day (Wk)', val: dayOfWeek, set: setDayOfWeek },
                    ].map((f) => (
                      <div key={f.label} className="space-y-1">
                        <label className="text-[10px] text-seprator-muted">{f.label}</label>
                        <input
                          type="text"
                          value={f.val}
                          onChange={(e) => f.set(e.target.value)}
                          className="seprator-input w-full text-center font-mono"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-seprator-text">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        className="seprator-checkbox"
                      />
                      <span>Schedule Enabled</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyWhenOnline}
                        onChange={(e) => setOnlyWhenOnline(e.target.checked)}
                        className="seprator-checkbox"
                      />
                      <span>Only When Server Online</span>
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingSch || !schName.trim()}
                      className="seprator-btn rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      {creatingSch ? 'Creating...' : 'Create Schedule'}
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          {/* Add Task Modal */}
          {taskSchedule &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleCreateTask}
                  className="seprator-glass w-[calc(100%-2rem)] max-w-md space-y-4 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">
                      Add Task — {taskSchedule.name}
                    </h2>
                    <button type="button" onClick={() => setTaskSchedule(null)} className="text-seprator-muted hover:text-seprator-text">
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-seprator-muted">Action</label>
                      <select
                        value={taskAction}
                        onChange={(e) => setTaskAction(e.target.value as 'command' | 'power' | 'backup')}
                        className="seprator-input w-full"
                      >
                        <option value="command">Send Command</option>
                        <option value="power">Send Power Action</option>
                        <option value="backup">Create Backup</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-seprator-muted">Time Offset (sec)</label>
                      <input
                        type="number"
                        min={0}
                        max={900}
                        value={taskOffset}
                        onChange={(e) => setTaskOffset(Number(e.target.value))}
                        className="seprator-input w-full font-mono"
                      />
                    </div>
                  </div>

                  {taskAction !== 'backup' && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-seprator-muted">
                        {taskAction === 'power' ? 'Power Signal (start / stop / restart / kill)' : 'Command'}
                      </label>
                      <input
                        type="text"
                        required
                        value={taskPayload}
                        onChange={(e) => setTaskPayload(e.target.value)}
                        placeholder={taskAction === 'power' ? 'restart' : 'say Server restarting in 1m'}
                        className="seprator-input w-full font-mono"
                      />
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 text-xs text-seprator-text cursor-pointer">
                    <input
                      type="checkbox"
                      checked={taskContinue}
                      onChange={(e) => setTaskContinue(e.target.checked)}
                      className="seprator-checkbox"
                    />
                    <span>Continue on Failure</span>
                  </label>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setTaskSchedule(null)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingTask}
                      className="seprator-btn rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      {creatingTask ? 'Adding...' : 'Add Task'}
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          <ConfirmModal
            open={Boolean(deleteTarget)}
            title="Delete Schedule"
            description={`Are you sure you want to delete schedule "${deleteTarget?.name ?? ''}"?`}
            confirmLabel="Delete Schedule"
            variant="danger"
            loading={deleting}
            onConfirm={handleDelete}
            onCancel={() => !deleting && setDeleteTarget(null)}
          />
        </div>
      )}
    </ServerShell>
  );
};

export default SchedulesPage;
