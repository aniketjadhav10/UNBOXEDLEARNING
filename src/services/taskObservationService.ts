import { supabase } from './supabase';
import { delByPrefix, delCache } from './cacheService';
import type { InterestLevel, LearningStage, TaskObservation } from '../types/taskTypes';

const db = supabase as any;

export interface CreateTaskObservationPayload {
  child_id: string;
  task_id: string;
  note: string;
  learning_stage?: LearningStage | null;
  interest_level?: InterestLevel | number | null;
}

function throwIfError(error: unknown) {
  if (error) throw error;
}

async function invalidateObservations(): Promise<void> {
  await delByPrefix('tasks:');
  await delCache('all_app_data');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('unboxed:learning-updated'));
}

export async function fetchTaskObservations(childId: string, taskIds: string[]): Promise<TaskObservation[]> {
  const ids = [...new Set(taskIds.filter(Boolean))];
  if (!childId || ids.length === 0) return [];

  const { data, error } = await db
    .from('task_observations')
    .select('*')
    .eq('child_id', childId)
    .in('task_id', ids)
    .order('created_at', { ascending: false });

  throwIfError(error);
  return (data ?? []) as TaskObservation[];
}

export async function createTaskObservation(payload: CreateTaskObservationPayload): Promise<TaskObservation> {
  const note = payload.note.trim();
  if (!payload.child_id) throw new Error('A learning context is required to save a parent note.');
  if (!payload.task_id) throw new Error('A task is required to save a parent note.');
  if (!note) throw new Error('Write a note before saving.');

  const { data: authData } = await supabase.auth.getUser();
  const { data, error } = await db
    .from('task_observations')
    .insert({
      child_id: payload.child_id,
      task_id: payload.task_id,
      note,
      learning_stage: payload.learning_stage ?? null,
      interest_level: payload.interest_level ?? null,
      created_by: authData.user?.id ?? null,
    })
    .select('*')
    .single();

  throwIfError(error);
  await invalidateObservations();
  return data as TaskObservation;
}

export async function updateTaskObservation(id: string, note: string): Promise<TaskObservation> {
  const trimmed = note.trim();
  if (!trimmed) throw new Error('Observation notes cannot be empty.');

  const { data, error } = await db
    .from('task_observations')
    .update({ note: trimmed, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();

  throwIfError(error);
  await invalidateObservations();
  return data as TaskObservation;
}

export async function deleteTaskObservation(id: string): Promise<void> {
  const { error } = await db.from('task_observations').delete().eq('id', id);
  throwIfError(error);
  await invalidateObservations();
}
