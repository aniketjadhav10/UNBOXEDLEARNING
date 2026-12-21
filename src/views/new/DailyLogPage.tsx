import {
  CalendarDays, Check, ChevronDown, ChevronUp, Clock3, Loader2, Plus, RotateCcw,
  SkipForward, Sparkles, Target,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { fetchSessions, updateSessionStatus, type ScheduledSessionView } from '../../services/scheduleService';
import { fetchTasksWithProgress, markPracticedToday } from '../../services/taskService';
import {
  fetchDailyLogItems, getOrCreateDailyLog, markProgressApplied, saveDailyLogItem,
  updateDailyLogSummary, type DailyLearningLog, type DailyLearningLogItem, type DailyLogOutcome,
  type DailyLogStatus,
} from '../../services/dailyLogService';
import type { TaskWithProgress } from '../../types/taskTypes';
import { localDate } from '../../utils/date';

const outcomes: Array<{ value: DailyLogOutcome; label: string }> = [
  { value: 'understood', label: 'Understood' },
  { value: 'practicing', label: 'Practicing' },
  { value: 'needs_help', label: 'Needs help' },
];

function toMinutes(value: string): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function nextDueDate(interval: number | null): string | null {
  if (!interval) return null;
  const d = new Date();
  d.setDate(d.getDate() + interval);
  return localDate(d);
}

export function DailyLogPage() {
  useDocumentTitle('Daily Log');
  const { kids } = useData();
  const { selectedChildId, setSelectedChildId } = useSettingsStore();
  const childId = kids.find((kid) => kid.id === selectedChildId)?.id || kids[0]?.id || '';
  const [date, setDate] = useState(localDate());
  const [log, setLog] = useState<DailyLearningLog | null>(null);
  const [items, setItems] = useState<DailyLearningLogItem[]>([]);
  const [sessions, setSessions] = useState<ScheduledSessionView[]>([]);
  const [tasks, setTasks] = useState<TaskWithProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newDuration, setNewDuration] = useState('');
  const [summarySaving, setSummarySaving] = useState(false);
  const [finished, setFinished] = useState(false);

  const load = useCallback(async () => {
    if (!childId) { setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const dailyLog = await getOrCreateDailyLog(childId, date);
      const [nextItems, nextSessions, nextTasks] = await Promise.all([
        fetchDailyLogItems(dailyLog.id),
        fetchSessions(childId, { from: date, to: date }),
        fetchTasksWithProgress(childId, 'all'),
      ]);
      setLog(dailyLog); setItems(nextItems); setSessions(nextSessions); setTasks(nextTasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the daily log.');
    } finally { setLoading(false); }
  }, [childId, date]);

  useEffect(() => { load(); }, [load]);

  const taskMap = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const itemMap = useMemo(() => new Map(items.filter((item) => item.session_id).map((item) => [item.session_id as string, item])), [items]);
  const orderedSessions = useMemo(() => [...sessions].sort((a, b) => {
    const aDone = itemMap.get(a.id)?.status === 'completed' || a.status === 'completed' || a.status === 'skipped';
    const bDone = itemMap.get(b.id)?.status === 'completed' || b.status === 'completed' || b.status === 'skipped';
    return Number(aDone) - Number(bDone);
  }), [sessions, itemMap]);
  const completedCount = sessions.filter((session) => {
    const item = itemMap.get(session.id); return item?.status === 'completed' || session.status === 'completed';
  }).length;
  const childName = kids.find((kid) => kid.id === childId)?.name ?? 'your child';

  async function applyProgress(task: TaskWithProgress | undefined, item: DailyLearningLogItem) {
    if (!task?.progress || item.progress_applied_at) return;
    await markPracticedToday(task.id, {
      learned_count: task.progress.learned_count + 1,
      learning_stage: task.progress.learning_stage,
      next_due_at: nextDueDate(task.progress.repeat_interval),
    }, childId);
    await markProgressApplied(item.id);
  }

  async function changeActivity(session: ScheduledSessionView, status: DailyLogStatus, details?: Partial<DailyLearningLogItem>) {
    if (!log || saving.has(session.id)) return;
    setSaving((current) => new Set(current).add(session.id));
    try {
      await updateSessionStatus(session.id, status, childId);
      const saved = await saveDailyLogItem({
        daily_log_id: log.id, child_id: childId, session_id: session.id, task_id: session.task_id,
        status, outcome: details?.outcome ?? itemMap.get(session.id)?.outcome ?? null,
        duration_minutes: details?.duration_minutes ?? itemMap.get(session.id)?.duration_minutes ?? null,
        interest_level: details?.interest_level ?? itemMap.get(session.id)?.interest_level ?? null,
        note: details?.note ?? itemMap.get(session.id)?.note ?? null,
      });
      if (status === 'completed') await applyProgress(taskMap.get(session.task_id ?? ''), saved);
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save this activity.'); }
    finally { setSaving((current) => { const next = new Set(current); next.delete(session.id); return next; }); }
  }

  async function saveDetails(session: ScheduledSessionView, fields: Partial<DailyLearningLogItem>) {
    const existing = itemMap.get(session.id);
    await changeActivity(session, existing?.status ?? session.status, fields);
  }

  async function addUnscheduled() {
    if (!log || !newTitle.trim()) return;
    setAdding(true);
    try {
      await saveDailyLogItem({ daily_log_id: log.id, child_id: childId, custom_title: newTitle.trim(), status: 'completed',
        duration_minutes: toMinutes(newDuration), note: newNote });
      setNewTitle(''); setNewNote(''); setNewDuration(''); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not add the activity.'); }
    finally { setAdding(false); }
  }

  async function saveSummary(fields: Partial<DailyLearningLog>) {
    if (!log) return;
    setSummarySaving(true);
    try { await updateDailyLogSummary(log.id, fields); setLog({ ...log, ...fields }); if (Object.keys(fields).length === 0) setFinished(true); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save the check-in.'); }
    finally { setSummarySaving(false); }
  }

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-slate-500"><Loader2 className="mr-2 animate-spin" /> Loading daily log…</div>;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <header className="flex flex-col gap-4 rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-600 p-6 text-white shadow-lg sm:flex-row sm:items-end sm:justify-between">
        <div><p className="mb-2 text-sm font-medium text-violet-100">Parent workspace</p><h1 className="text-3xl font-bold">Daily Log</h1><p className="mt-1 text-violet-100">Capture the learning that happened today, in a few focused minutes.</p></div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Select child" value={childId} onChange={(event) => setSelectedChildId(event.target.value)} className="rounded-xl border-0 bg-white/15 px-3 py-2 text-sm text-white outline-none"><option className="text-slate-900" value="">Select child</option>{kids.map((kid) => <option className="text-slate-900" key={kid.id} value={kid.id}>{kid.name}</option>)}</select>
          <label className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-sm"><CalendarDays size={16} /><input aria-label="Log date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="bg-transparent text-white outline-none" /></label>
        </div>
      </header>

      {error && <div role="alert" className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"><span>{error}</span><button onClick={() => { setError(null); load(); }} className="font-semibold">Retry</button></div>}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">Today’s progress</p><p className="mt-2 text-3xl font-bold text-slate-900">{completedCount} <span className="text-lg font-medium text-slate-400">of {sessions.length}</span></p><div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-500" style={{ width: sessions.length ? `${Math.round(completedCount / sessions.length * 100)}%` : '0%' }} /></div></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">Remaining</p><p className="mt-2 text-3xl font-bold text-slate-900">{Math.max(sessions.length - completedCount, 0)}</p><p className="mt-1 text-sm text-slate-500">scheduled activities for {childName}</p></div>
        <div className="rounded-2xl border border-violet-100 bg-violet-50 p-5 shadow-sm"><p className="text-sm font-medium text-violet-700">Quick reminder</p><p className="mt-2 text-sm leading-6 text-violet-900">Outcome is evidence for you—not an automatic mastery change.</p></div>
      </section>

      <section className="space-y-3"><div className="flex items-center justify-between"><div><h2 className="text-xl font-bold text-slate-900">Scheduled activities</h2><p className="text-sm text-slate-500">Finish the remaining work first; completed items stay available for edits.</p></div></div>
        {orderedSessions.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">No scheduled activities for this date. Add anything you learned below.</div>}
        {orderedSessions.map((session) => {
          const item = itemMap.get(session.id); const task = taskMap.get(session.task_id ?? ''); const done = item?.status === 'completed' || session.status === 'completed'; const skipped = item?.status === 'skipped' || session.status === 'skipped'; const isSaving = saving.has(session.id); const isExpanded = expanded.has(session.id);
          return <article key={session.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${done ? 'border-emerald-200' : 'border-slate-200'}`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div className="flex min-w-0 gap-3"><div className={`mt-1 rounded-xl p-2 ${done ? 'bg-emerald-100 text-emerald-700' : skipped ? 'bg-slate-100 text-slate-500' : 'bg-violet-100 text-violet-700'}`}>{done ? <Check size={18} /> : skipped ? <SkipForward size={18} /> : <Target size={18} />}</div><div><div className="flex flex-wrap items-center gap-2"><h3 className={`font-semibold ${done ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{session.label}</h3>{task?.estimated_minutes && <span className="flex items-center gap-1 text-xs text-slate-400"><Clock3 size={12} />{task.estimated_minutes} min</span>}</div><p className="mt-1 text-sm text-slate-500">{session.kind === 'skill' ? 'Skill practice' : 'Curriculum task'}</p></div></div>
              <div className="flex flex-wrap gap-2">{session.status === 'planned' && <button disabled={isSaving} onClick={() => changeActivity(session, 'in_progress')} className="rounded-lg border border-violet-200 px-3 py-2 text-sm font-medium text-violet-700 hover:bg-violet-50">Start</button>}{!done && !skipped && <button disabled={isSaving} onClick={() => changeActivity(session, 'completed')} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700">{isSaving ? <Loader2 size={16} className="animate-spin" /> : 'Completed'}</button>}{!done && !skipped && <button disabled={isSaving} onClick={() => changeActivity(session, 'skipped')} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">Skip</button>}{(done || skipped) && <button disabled={isSaving} onClick={() => changeActivity(session, 'planned')} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"><RotateCcw size={15} /></button>}<button onClick={() => setExpanded((current) => { const next = new Set(current); next.has(session.id) ? next.delete(session.id) : next.add(session.id); return next; })} className="rounded-lg border border-slate-200 p-2 text-slate-500" aria-label={isExpanded ? 'Hide details' : 'Show details'}>{isExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}</button></div>
            </div>
            {!skipped && <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-[1fr_auto_auto]"><div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Learning outcome</p><div className="flex flex-wrap gap-2">{outcomes.map((outcome) => <button key={outcome.value} onClick={() => saveDetails(session, { outcome: outcome.value })} className={`rounded-full px-3 py-1.5 text-xs font-medium ${item?.outcome === outcome.value ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-violet-50'}`}>{outcome.label}</button>)}</div></div><label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Minutes<input defaultValue={item?.duration_minutes ?? ''} onBlur={(event) => saveDetails(session, { duration_minutes: toMinutes(event.target.value) })} type="number" min="1" className="mt-2 block w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-normal text-slate-700" /></label><label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Interest<div className="mt-2 flex gap-1">{[1, 2, 3, 4, 5].map((level) => <button key={level} onClick={() => saveDetails(session, { interest_level: level })} className={`h-7 w-7 rounded-full text-xs ${item?.interest_level === level ? 'bg-amber-400 text-white' : 'bg-slate-100 text-slate-500'}`}>{level}</button>)}</div></label></div>}
            {isExpanded && <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600 md:grid-cols-3"><div><p className="font-semibold text-slate-800">Instructions</p><p className="mt-1 whitespace-pre-wrap">{task?.instructions || task?.description || 'No instructions added.'}</p></div><div><p className="font-semibold text-slate-800">Materials</p><p className="mt-1">{task?.materials_needed?.join(', ') || 'No materials added.'}</p></div><div><p className="font-semibold text-slate-800">Parent guidance</p><p className="mt-1 whitespace-pre-wrap">{task?.parent_guide || 'Observe, encourage, and record what you notice.'}</p></div><label className="md:col-span-3"><span className="font-semibold text-slate-800">Parent note</span><textarea defaultValue={item?.note ?? ''} onBlur={(event) => saveDetails(session, { note: event.target.value })} rows={2} placeholder="What did you notice?" className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm outline-none focus:border-violet-400" /></label></div>}
          </article>;
        })}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2"><Sparkles size={19} className="text-violet-600" /><div><h2 className="font-bold text-slate-900">Add unscheduled activity</h2><p className="text-sm text-slate-500">Capture valuable learning that was not on the plan.</p></div></div><div className="mt-4 grid gap-3 md:grid-cols-[1.5fr_120px_2fr_auto]"><input value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Activity title" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" /><input value={newDuration} onChange={(event) => setNewDuration(event.target.value)} type="number" min="1" placeholder="Minutes" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" /><input value={newNote} onChange={(event) => setNewNote(event.target.value)} placeholder="Optional note" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" /><button disabled={adding || !newTitle.trim()} onClick={addUnscheduled} className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{adding ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Add</button></div></section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="font-bold text-slate-900">End-of-day check-in</h2><p className="text-sm text-slate-500">Optional context that helps you see patterns over time.</p></div>{summarySaving && <Loader2 size={17} className="animate-spin text-slate-400" />}</div><div className="mt-4 grid gap-5 md:grid-cols-2"><div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Mood</p><div className="flex gap-2">{[1, 2, 3, 4, 5].map((level) => <button key={level} onClick={() => saveSummary({ mood: level })} className={`h-9 w-9 rounded-full text-sm ${log?.mood === level ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{level}</button>)}</div></div><div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Focus</p><div className="flex gap-2">{[1, 2, 3, 4, 5].map((level) => <button key={level} onClick={() => saveSummary({ focus: level })} className={`h-9 w-9 rounded-full text-sm ${log?.focus === level ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{level}</button>)}</div></div><textarea value={log?.parent_note ?? ''} onChange={(event) => setLog((current) => current ? { ...current, parent_note: event.target.value } : current)} onBlur={(event) => saveSummary({ parent_note: event.target.value })} rows={3} placeholder="General parent note for the day" className="rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-violet-400 md:col-span-2" /></div><div className="mt-4 flex justify-end"><button onClick={() => saveSummary({})} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">{finished ? 'Log saved for today' : 'Finish today’s log'}</button></div></section>
    </div>
  );
}
