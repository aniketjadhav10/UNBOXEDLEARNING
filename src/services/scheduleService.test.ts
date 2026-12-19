import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updateSessionStatus, rescheduleSession } from './scheduleService';
const mocks = vi.hoisted(() => {
  const query: Record<string, any> = {};
  for (const method of ['update', 'eq', 'select']) query[method] = vi.fn(() => query);
  query.single = vi.fn();
  return { query, from: vi.fn(() => query) };
});
vi.mock('./supabase', () => ({ supabase: { from: mocks.from } }));
vi.mock('./taskService', () => ({ invalidateLearningData: vi.fn() }));
describe('Session persistence', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.query.single.mockResolvedValue({ data: { id: 's1' }, error: null }); });
  it('clears completed_at when resetting and scopes the update', async () => {
    await updateSessionStatus('s1', 'planned', 'c1');
    expect(mocks.query.update).toHaveBeenCalledWith({ status: 'planned', completed_at: null });
    expect(mocks.query.eq).toHaveBeenCalledWith('child_id', 'c1');
    expect(mocks.query.eq).toHaveBeenCalledWith('id', 's1');
  });
  it('reports missing or denied rows as failures', async () => {
    mocks.query.single.mockResolvedValue({ error: { message: 'No row' } });
    await expect(updateSessionStatus('s1', 'completed', 'c1')).rejects.toThrow('No row');
  });
  it('reschedules only the requested session and context', async () => {
    await rescheduleSession('s1', 'c1', '2026-09-06');
    expect(mocks.query.update).toHaveBeenCalledWith({ scheduled_date: '2026-09-06', status: 'planned', completed_at: null });
    expect(mocks.query.eq).toHaveBeenCalledWith('child_id', 'c1');
  });
});
