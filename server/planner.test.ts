import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { generateWeeklyPlan } from './planner';

vi.mock('./ai/agents/plannerAgent', () => ({
  rankWeeklyPlan: vi.fn(async () => [
    { skill_id: 'started', name: 'Started skill', kind: 'review' },
    { skill_id: 'new', name: 'New skill', kind: 'new' },
  ]),
}));

function client(insertFails = false) {
  const writes: { table: string; operation: string; value?: any; filters: any[] }[] = [];
  return {
    writes,
    supabase: {
      from(table: string) {
        let operation = 'select';
        let value: unknown;
        const filters: unknown[] = [];
        const query: any = {
          select: () => query,
          eq: (...args: unknown[]) => { filters.push(args); return query; },
          in: (...args: unknown[]) => { filters.push(args); return query; },
          limit: () => query,
          insert: (payload: unknown) => { operation = 'insert'; value = payload; return query; },
          delete: () => { operation = 'delete'; return query; },
          then(resolve: (result: unknown) => unknown) {
            if (operation !== 'select') writes.push({ table, operation, value, filters });
            if (operation === 'insert') return Promise.resolve(resolve({ error: insertFails ? { message: 'Insert failed' } : null }));
            const data = table === 'lesson_plans' ? [{ id: 'plan' }] : [
              { id: 'history', skill_id: 'started', status: 'in_progress' },
              { id: 'old', skill_id: 'old-skill', status: 'planned' },
            ];
            return Promise.resolve(resolve({ data, error: null }));
          },
        };
        return query;
      },
    } as unknown as SupabaseClient,
  };
}

describe('Regenerate week plan', () => {
  it('retains started sessions and removes only untouched plans after saving', async () => {
    const { supabase, writes } = client();
    await generateWeeklyPlan(supabase, { id: 'child', user_id: 'parent' }, '2026-09-07', '2026-09-07T12:00:00Z', { replace: true });
    expect(writes.map((write) => [write.table, write.operation])).toEqual([
      ['scheduled_sessions', 'insert'], ['scheduled_sessions', 'delete'],
    ]);
    expect(writes[0].value.map((session: any) => session.skill_id)).toEqual(['new']);
    expect(writes[1].filters).toContainEqual(['id', ['old']]);
    expect(writes[1].filters).toContainEqual(['status', 'planned']);
  });
  it('keeps the old plan when inserting replacement sessions fails', async () => {
    const { supabase, writes } = client(true);
    await expect(generateWeeklyPlan(supabase, { id: 'child', user_id: 'parent' }, '2026-09-07', '2026-09-07T12:00:00Z', { replace: true })).rejects.toThrow('Insert failed');
    expect(writes.some((write) => write.operation === 'delete')).toBe(false);
  });
  it('does not modify any plan while previewing', async () => {
    const { supabase, writes } = client();
    await generateWeeklyPlan(supabase, { id: 'child', user_id: 'parent' }, '2026-09-07', '2026-09-07T12:00:00Z', { replace: true, dryRun: true });
    expect(writes).toEqual([]);
  });
});
