import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTaskObservation, fetchTaskObservations } from './taskObservationService';

const mocks = vi.hoisted(() => {
  const query: Record<string, any> = {};
  for (const method of ['select', 'eq', 'in', 'order', 'insert']) query[method] = vi.fn(() => query);
  query.single = vi.fn();
  return {
    query,
    from: vi.fn(() => query),
    getUser: vi.fn(),
    delByPrefix: vi.fn(),
    delCache: vi.fn(),
  };
});

vi.mock('./supabase', () => ({
  supabase: {
    from: mocks.from,
    auth: { getUser: mocks.getUser },
  },
}));

vi.mock('./cacheService', () => ({
  delByPrefix: mocks.delByPrefix,
  delCache: mocks.delCache,
}));

describe('task observations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.query.single.mockResolvedValue({
      data: {
        id: 'obs-1',
        child_id: 'child-1',
        task_id: 'task-1',
        note: 'Matched colors independently.',
        learning_stage: 'Practicing',
        interest_level: 4,
        created_by: 'user-1',
        created_at: '2026-09-06T10:00:00Z',
        updated_at: '2026-09-06T10:00:00Z',
      },
      error: null,
    });
    mocks.query.order.mockResolvedValue({ data: [], error: null });
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
  });

  it('does not query when there is no child or no task ids', async () => {
    await expect(fetchTaskObservations('', ['task-1'])).resolves.toEqual([]);
    await expect(fetchTaskObservations('child-1', [])).resolves.toEqual([]);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('fetches observations scoped to the child and requested tasks', async () => {
    await fetchTaskObservations('child-1', ['task-1', 'task-1', 'task-2']);

    expect(mocks.from).toHaveBeenCalledWith('task_observations');
    expect(mocks.query.eq).toHaveBeenCalledWith('child_id', 'child-1');
    expect(mocks.query.in).toHaveBeenCalledWith('task_id', ['task-1', 'task-2']);
    expect(mocks.query.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });

  it('creates a dated observation with parent and progress snapshot fields', async () => {
    await createTaskObservation({
      child_id: 'child-1',
      task_id: 'task-1',
      note: '  Matched colors independently.  ',
      learning_stage: 'Practicing',
      interest_level: 4,
    });

    expect(mocks.query.insert).toHaveBeenCalledWith({
      child_id: 'child-1',
      task_id: 'task-1',
      note: 'Matched colors independently.',
      learning_stage: 'Practicing',
      interest_level: 4,
      created_by: 'user-1',
    });
    expect(mocks.delByPrefix).toHaveBeenCalledWith('tasks:');
    expect(mocks.delCache).toHaveBeenCalledWith('all_app_data');
  });

  it('rejects empty observation notes', async () => {
    await expect(createTaskObservation({ child_id: 'child-1', task_id: 'task-1', note: '   ' })).rejects.toThrow('Write a note before saving.');
    expect(mocks.query.insert).not.toHaveBeenCalled();
  });
});
