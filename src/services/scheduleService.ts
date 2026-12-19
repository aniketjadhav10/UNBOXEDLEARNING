// ============================================================
// scheduleService — lesson plans + scheduled sessions.
// Client-side Supabase queries (RLS-scoped to the acting user's
// children/family). Backs the planner UI and the adaptive planner.
// ============================================================
import { supabase } from './supabase';
import type { DbLessonPlan, DbScheduledSession, SessionStatus } from '../types/database';
import type { TablesUpdate } from '../types/database.types';
import { invalidateLearningData } from './taskService';

// ── Lesson plans ─────────────────────────────────────────────
export async function fetchLessonPlans(childId: string): Promise<DbLessonPlan[]> {
  const { data, error } = await supabase
    .from('lesson_plans')
    .select('*')
    .eq('child_id', childId)
    .eq('status', 'active')
    .order('week_start_date', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as DbLessonPlan[];
}

export async function createLessonPlan(payload: {
  child_id: string;
  title: string;
  week_start_date?: string | null;
}): Promise<DbLessonPlan> {
  const { data, error } = await supabase
    .from('lesson_plans')
    .insert({ ...payload, status: 'active' })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as DbLessonPlan;
}

export async function archiveLessonPlan(id: string): Promise<void> {
  const { error } = await supabase.from('lesson_plans').update({ status: 'archived' }).eq('id', id);
  if (error) throw new Error(error.message);
}

// ── Scheduled sessions ───────────────────────────────────────
/** A session with its display label resolved (skill name, else task name). */
export interface ScheduledSessionView {
  id: string;
  child_id: string;
  plan_id: string | null;
  task_id: string | null;
  skill_id: string | null;
  scheduled_date: string;
  status: SessionStatus;
  completed_at: string | null;
  notes: string | null;       // planner writes 'review' | 'new' for skill sessions
  label: string;
  kind: 'skill' | 'task';
}

/** Sessions for a child, optionally bounded to a [from, to] date range (inclusive). */
export async function fetchSessions(
  childId: string,
  range?: { from: string; to: string },
): Promise<ScheduledSessionView[]> {
  let query = supabase
    .from('scheduled_sessions')
    .select('id, child_id, plan_id, task_id, skill_id, scheduled_date, status, completed_at, notes, skills(name), tasks(name)')
    .eq('child_id', childId)
    .order('scheduled_date', { ascending: true });
  if (range) query = query.gte('scheduled_date', range.from).lte('scheduled_date', range.to);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((s) => ({
    id: s.id,
    child_id: s.child_id,
    plan_id: s.plan_id,
    task_id: s.task_id,
    skill_id: s.skill_id,
    scheduled_date: s.scheduled_date,
    status: s.status as SessionStatus,
    completed_at: s.completed_at,
    notes: s.notes,
    label: s.skills?.name ?? s.tasks?.name ?? 'Session',
    kind: s.skill_id ? 'skill' : 'task',
  }));
}

export async function createSession(payload: {
  child_id: string;
  scheduled_date: string;
  plan_id?: string | null;
  task_id?: string | null;
  topic_id?: string | null;
  start_time?: string | null;
  duration_minutes?: number | null;
  notes?: string | null;
}): Promise<DbScheduledSession> {
  const { data, error } = await supabase
    .from('scheduled_sessions')
    .insert({ status: 'planned', ...payload })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await invalidateLearningData();
  return data as DbScheduledSession;
}

export async function updateSessionStatus(id: string, status: SessionStatus, childId?: string): Promise<void> {
  const patch: TablesUpdate<'scheduled_sessions'> = { status };
  patch.completed_at = status === 'completed' ? new Date().toISOString() : null;
  let query = supabase.from('scheduled_sessions').update(patch).eq('id', id);
  if (childId) query = query.eq('child_id', childId);
  const { error } = await query.select('id').single();
  if (error) throw new Error(error.message);
  await invalidateLearningData();
}

export async function deleteSession(id: string): Promise<void> {
  const { error } = await supabase.from('scheduled_sessions').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function rescheduleSession(id: string, childId: string, date: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Choose a valid date.');
  const { error } = await supabase.from('scheduled_sessions')
    .update({ scheduled_date: date, status: 'planned', completed_at: null })
    .eq('id', id).eq('child_id', childId).select('id').single();
  if (error) throw new Error(error.message);
  await invalidateLearningData();
}
export async function ensureTaskScheduledThisWeekSession(payload: {
  childId: string;
  taskId: string;
  scheduledDate: string;
}): Promise<void> {
  const { childId, taskId, scheduledDate } = payload;
  const { data: existing, error: readError } = await supabase
    .from('scheduled_sessions')
    .select('id')
    .eq('child_id', childId)
    .eq('task_id', taskId)
    .eq('scheduled_date', scheduledDate)
    .limit(1)
    .maybeSingle();

  if (readError) throw new Error(readError.message);
  if (existing) return;

  await createSession({
    child_id: childId,
    task_id: taskId,
    scheduled_date: scheduledDate,
    notes: 'manual',
  });
}

export async function removeTaskScheduledThisWeekSessions(payload: {
  childId: string;
  taskId: string;
  from: string;
  to: string;
}): Promise<void> {
  const { childId, taskId, from, to } = payload;
  const { error } = await supabase
    .from('scheduled_sessions')
    .delete()
    .eq('child_id', childId)
    .eq('task_id', taskId)
    .gte('scheduled_date', from)
    .lte('scheduled_date', to)
    .in('status', ['planned', 'in_progress']);

  if (error) throw new Error(error.message);
  await invalidateLearningData();
}
