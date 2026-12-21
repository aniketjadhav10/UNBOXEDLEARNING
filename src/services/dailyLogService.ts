import { supabase } from './supabase';
import { delByPrefix, delCache } from './cacheService';

export type DailyLogStatus = 'planned' | 'in_progress' | 'completed' | 'skipped';
export type DailyLogOutcome = 'understood' | 'practicing' | 'needs_help';

export interface DailyLearningLog {
  id: string;
  child_id: string;
  log_date: string;
  mood: number | null;
  focus: number | null;
  parent_note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyLearningLogItem {
  id: string;
  daily_log_id: string;
  child_id: string;
  session_id: string | null;
  task_id: string | null;
  custom_title: string | null;
  status: DailyLogStatus;
  outcome: DailyLogOutcome | null;
  duration_minutes: number | null;
  interest_level: number | null;
  note: string | null;
  progress_applied_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyLogItemInput {
  daily_log_id: string;
  child_id: string;
  session_id?: string | null;
  task_id?: string | null;
  custom_title?: string | null;
  status: DailyLogStatus;
  outcome?: DailyLogOutcome | null;
  duration_minutes?: number | null;
  interest_level?: number | null;
  note?: string | null;
}

async function invalidateDailyLogData() {
  await Promise.all([
    delByPrefix('daily-log:'),
    delByPrefix('tasks:'),
    delCache('all_app_data'),
  ]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('unboxed:learning-updated'));
  }
}

export async function getOrCreateDailyLog(childId: string, logDate: string): Promise<DailyLearningLog> {
  const { data: existing, error: readError } = await supabase
    .from('daily_learning_logs')
    .select('*')
    .eq('child_id', childId)
    .eq('log_date', logDate)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (existing) return existing as DailyLearningLog;

  const { data: created, error: insertError } = await supabase
    .from('daily_learning_logs')
    .insert({ child_id: childId, log_date: logDate })
    .select('*')
    .single();
  if (!insertError && created) return created as DailyLearningLog;

  // Another tab may have created the unique child/date row between the read
  // and insert. Re-read it before surfacing an error.
  const { data: raced } = await supabase
    .from('daily_learning_logs')
    .select('*')
    .eq('child_id', childId)
    .eq('log_date', logDate)
    .maybeSingle();
  if (raced) return raced as DailyLearningLog;
  throw new Error(insertError?.message ?? 'Could not create the daily log.');
}

export async function fetchDailyLogItems(logId: string): Promise<DailyLearningLogItem[]> {
  const { data, error } = await supabase
    .from('daily_learning_log_items')
    .select('*')
    .eq('daily_log_id', logId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as DailyLearningLogItem[];
}

export async function updateDailyLogSummary(
  logId: string,
  fields: { mood?: number | null; focus?: number | null; parent_note?: string | null },
): Promise<void> {
  const { error } = await supabase
    .from('daily_learning_logs')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', logId);
  if (error) throw new Error(error.message);
  await invalidateDailyLogData();
}

export async function saveDailyLogItem(input: DailyLogItemInput): Promise<DailyLearningLogItem> {
  const sessionId = input.session_id ?? null;
  let existing: DailyLearningLogItem | null = null;

  if (sessionId) {
    const { data, error } = await supabase
      .from('daily_learning_log_items')
      .select('*')
      .eq('daily_log_id', input.daily_log_id)
      .eq('session_id', sessionId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    existing = (data as DailyLearningLogItem | null) ?? null;
  }

  const payload = {
    daily_log_id: input.daily_log_id,
    child_id: input.child_id,
    session_id: sessionId,
    task_id: input.task_id ?? null,
    custom_title: input.custom_title ?? null,
    status: input.status,
    outcome: input.outcome ?? null,
    duration_minutes: input.duration_minutes ?? null,
    interest_level: input.interest_level ?? null,
    note: input.note?.trim() || null,
    updated_at: new Date().toISOString(),
  };

  const result = existing
    ? await supabase.from('daily_learning_log_items').update(payload).eq('id', existing.id).select('*').single()
    : await supabase.from('daily_learning_log_items').insert(payload).select('*').single();
  const { data, error } = result;
  if (error) throw new Error(error.message);
  await invalidateDailyLogData();
  return data as DailyLearningLogItem;
}

export async function markProgressApplied(itemId: string): Promise<void> {
  const { error } = await supabase
    .from('daily_learning_log_items')
    .update({ progress_applied_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', itemId);
  if (error) throw new Error(error.message);
  await invalidateDailyLogData();
}
