// ============================================================
// taskService — Supabase queries for task + task_progress
// ============================================================
import { supabase } from './supabase';
import { computeConsistencyScore, localDate } from '../utils/date';
import { cachedQuery, delByPrefix, delCache } from './cacheService';
import { fetchTaskObservations } from './taskObservationService';
import type { TablesUpdate } from '../types/database.types';
import type {
  SupabaseTask,
  SupabaseTaskProgress,
  TaskObservation,
  TaskWithProgress,
  UpdateProgressPayload,
  DashboardSummary,
} from '../types/taskTypes';

export async function invalidateLearningData(): Promise<void> {
  await delByPrefix('tasks:');
  await delCache('all_app_data');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('unboxed:learning-updated'));
}
// ── Date helpers ─────────────────────────────────────────────
const today = () => localDate();

function isOverdue(nextDueAt: string | null | undefined): boolean {
  if (!nextDueAt) return false;
  return new Date(nextDueAt) < new Date(new Date().setHours(0, 0, 0, 0));
}

function isDueToday(nextDueAt: string | null | undefined): boolean {
  if (!nextDueAt) return false;
  return (nextDueAt.includes('T') ? localDate(new Date(nextDueAt)) : nextDueAt) === today();
}

function isPracticedToday(lastPracticedAt: string | null | undefined): boolean {
  if (!lastPracticedAt) return false;
  return localDate(new Date(lastPracticedAt)) === today();
}

function isInactive(lastPracticedAt: string | null | undefined): boolean {
  if (!lastPracticedAt) return true;
  const diff = (Date.now() - new Date(lastPracticedAt).getTime()) / (1000 * 60 * 60 * 24);
  return diff > 14;
}

function progressPercent(learned: number, target: number): number {
  if (target === 0) return 0;
  return Math.min(100, Math.round((learned / target) * 100));
}

function masteryPrediction(learned: number, target: number, streak: number): number | undefined {
  const remaining = target - learned;
  if (remaining <= 0) return 0;
  const sessionsPerDay = streak > 5 ? 1.2 : streak > 2 ? 0.8 : 0.4;
  return Math.ceil(remaining / sessionsPerDay);
}

function recommendedAction(task: SupabaseTask, progress: SupabaseTaskProgress | null): string {
  if (!progress) return 'Start practicing this task';
  const { learning_stage, learned_count } = progress;
  const interestNum = progress.interest_level ?? 3;
  const overdue = isOverdue(progress.next_due_at);
  const inactive = isInactive(progress.last_practiced_at);

  // Use actual DB stage values
  if (learning_stage === 'Confident') return 'Great job! Keep reviewing periodically';
  if (learning_stage === 'Needs_Practice') return 'Schedule a revision session soon';
  if (overdue) return 'Practice is overdue — do it now!';
  if (inactive) return 'Resume practice — inactive for 14+ days';
  if (interestNum <= 2) return 'Try a different approach to spark interest';
  if (learned_count === 0) return 'Start first practice session';
  return 'Continue steady practice';
}

// ── Merge task + progress into view model ─────────────────────
export function buildTaskWithProgress(
  task: SupabaseTask,
  progressMap: Map<string, SupabaseTaskProgress>,
  observationsMap: Map<string, TaskObservation[]> = new Map(),
): TaskWithProgress {
  const progress = progressMap.get(task.id) ?? null;
  const observations = observationsMap.get(task.id) ?? [];
  const learned = progress?.learned_count ?? 0;
  const target = progress?.target_count ?? 5;

  return {
    ...task,
    progress,
    observations,
    latestObservation: observations[0] ?? null,
    progressPercent: progressPercent(learned, target),
    isOverdue: isOverdue(progress?.next_due_at),
    isDueToday: isDueToday(progress?.next_due_at),
    isPracticedToday: isPracticedToday(progress?.last_practiced_at),
    isInactive: isInactive(progress?.last_practiced_at),
    // streak and mastery score removed as they are not in DbTaskProgress schema
    recommendedAction: recommendedAction(task, progress),
  };
}

export function createTaskWithProgress(
  task: SupabaseTask,
  progress: SupabaseTaskProgress | null,
): TaskWithProgress {
  const progressMap = new Map<string, SupabaseTaskProgress>();
  if (progress) progressMap.set(task.id, progress);
  return buildTaskWithProgress(task, progressMap);
}
// ── Fetch tasks for a child ───────────────────────────────
export async function fetchTasksWithProgress(childId: string, status: 'active' | 'archived' | 'all' = 'active'): Promise<TaskWithProgress[]> {
  if (!childId) return [];
  return cachedQuery(`tasks:${childId}:${status}:${localDate()}`, () => fetchTasksWithProgressUncached(childId, status));
}

async function fetchTasksWithProgressUncached(childId: string, status: 'active' | 'archived' | 'all' = 'active'): Promise<TaskWithProgress[]> {
  // 1. Fetch all progress for this child
  const { data: progressData, error: progErr } = await supabase
    .from('task_progress')
    .select('*')
    .eq('child_id', childId)
    .eq('is_active', true);

  if (progErr) throw new Error(progErr.message);
  if (!progressData || progressData.length === 0) return [];

  const taskIds = progressData.map((p) => p.task_id);

  // 2. Fetch the corresponding tasks
  let query = supabase
    .from('tasks')
    .select('*')
    .in('id', taskIds);

  if (status === 'active') query = query.eq('is_active', true);
  else if (status === 'archived') query = query.eq('is_active', false);

  const { data: tasks, error: taskErr } = await query;

  if (taskErr) throw new Error(taskErr.message);
  const observations = await fetchTaskObservations(childId, taskIds);
  const observationsMap = new Map<string, TaskObservation[]>();
  observations.forEach((observation) => {
    const list = observationsMap.get(observation.task_id) ?? [];
    list.push(observation);
    observationsMap.set(observation.task_id, list);
  });
  const monday = new Date();
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  const { data: sessions, error: scheduleError } = await supabase.from('scheduled_sessions')
    .select('task_id').eq('child_id', childId)
    .gte('scheduled_date', localDate(monday)).lte('scheduled_date', localDate(sunday));
  if (scheduleError) throw new Error(scheduleError.message);
  const scheduledIds = new Set((sessions ?? []).map((session) => session.task_id));

  // DB rows are looser than the app view-models (source_type/resources are text/json;
  // interest_level is text — see the interest_level→smallint migration TODO), so bridge
  // at this read boundary rather than casting each field.
  const progressMap = new Map<string, SupabaseTaskProgress>(
    progressData.map((p) => [p.task_id, { ...p, is_scheduled_this_week: scheduledIds.has(p.task_id) } as unknown as SupabaseTaskProgress])
  );

  return (tasks ?? []).map((t) => buildTaskWithProgress(t as unknown as SupabaseTask, progressMap, observationsMap));
}

// ── Fetch dashboard summary ───────────────────────────────────
export function computeDashboardSummary(tasks: TaskWithProgress[]): DashboardSummary {
  const interestLevels = tasks
    .map((t) => {
      const level = t.progress?.interest_level;
      return level ?? 3;
    })
    .filter((v) => !isNaN(v));
    
  const avgInterest = interestLevels.length
    ? interestLevels.reduce((a, b) => a + Number(b), 0) / interestLevels.length
    : 0;

  // Compute real consistency from last_practiced_at dates (past 7 days)
  const practiceDates = tasks.map((t) => t.progress?.last_practiced_at);
  const consistencyScore = computeConsistencyScore(practiceDates, 7);

  return {
    dueTodayCount:          tasks.filter((t) => t.isDueToday).length,
    overdueCount:           tasks.filter((t) => t.isOverdue).length,
    // Use correct DB stage names for mastery check
    masteredCount:          tasks.filter((t) => ['Comfortable', 'Confident'].includes(t.progress?.learning_stage ?? '')).length,
    // is_scheduled_this_week lives in task_progress, not task table
    scheduledThisWeekCount: tasks.filter((t) => t.progress?.is_scheduled_this_week === true).length,
    avgInterestLevel:       Math.round(avgInterest),
    consistencyScore,
  };
}

// ── Upsert task progress ──────────────────────────────────────
export async function updateTaskProgress(payload: UpdateProgressPayload): Promise<void> {
  const { task_id, child_id, ...updates } = payload
  if (!child_id) throw new Error('A learning context is required to update progress.');
  let query = supabase
    .from('task_progress')
    .update({ ...updates, updated_at: new Date().toISOString() } as unknown as TablesUpdate<'task_progress'>)
    .eq('task_id', task_id)
  if (child_id) query = query.eq('child_id', child_id)
  const { error } = await query.select('id').single()
  if (error) throw new Error(error.message)
  await invalidateLearningData()
}

// ── Mark practiced today ─────────────────────────────────────
export async function markPracticedToday(
  taskId: string,
  updates: {
    learned_count: number;
    learning_stage?: string;
    next_due_at?: string | null;
  },
  childId?: string,
): Promise<void> {
  const now = new Date().toISOString()
  if (!childId) throw new Error('A learning context is required to record practice.');
  let query = supabase
    .from('task_progress')
    .update({
      last_practiced_at: now,
      updated_at: now,
      ...updates,
    } as unknown as TablesUpdate<'task_progress'>)
    .eq('task_id', taskId)
  if (childId) query = query.eq('child_id', childId)
  const { error } = await query.select('id').single()
  if (error) throw new Error(error.message)
  await invalidateLearningData()
}

// ── Archive task ─────────────────────────────────────────────
export async function archiveTask(taskId: string): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update({ is_active: false })
    .eq('id', taskId);
  if (error) throw new Error(error.message);
}

// ── Unarchive task ───────────────────────────────────────────
export async function unarchiveTask(taskId: string): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update({ is_active: true })
    .eq('id', taskId);
  if (error) throw new Error(error.message);
}

// ── Assign task to child ──────────────────────────────────────
export async function assignTaskToChild(taskId: string, childId: string): Promise<void> {
  const { data: existing, error: lookupError } = await supabase
    .from('task_progress')
    .select('id')
    .eq('task_id', taskId)
    .eq('child_id', childId)
    .maybeSingle()
  if (lookupError) throw new Error(lookupError.message)

  if (!existing) {
    const { error } = await supabase
      .from('task_progress')
      .insert({
        task_id: taskId,
        child_id: childId,
        learning_stage: 'Not_Started',
        learned_count: 0,
        target_count: 5,
        repeat_interval: 1,
        is_active: true,
        is_scheduled_this_week: false
      })
    if (error) throw new Error(error.message)
  }

  await delByPrefix('tasks:')
}
