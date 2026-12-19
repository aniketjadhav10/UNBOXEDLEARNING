// @vitest-environment jsdom
import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDailyTaskActions } from './useDailyTaskActions';
import { updateSessionStatus, rescheduleSession, type ScheduledSessionView } from '../services/scheduleService';

vi.mock('../services/scheduleService', () => ({
  updateSessionStatus: vi.fn(),
  rescheduleSession: vi.fn(),
}));
const session: ScheduledSessionView = {
  id: 's1', child_id: 'c1', task_id: 't1', skill_id: null, plan_id: null,
  scheduled_date: '2026-09-06', status: 'planned', completed_at: null,
  notes: null, label: 'Task', kind: 'task',
};
function setup() {
  return renderHook(() => {
    const [sessions, setSessions] = useState([session]);
    return { sessions, ...useDailyTaskActions(sessions, setSessions, vi.fn()) };
  });
}
describe('Daily session actions', () => {
  beforeEach(() => vi.resetAllMocks());
  it('completes only the session, using its learning context', async () => {
    const { result } = setup();
    await act(() => result.current.changeSessionStatus('s1', 'completed'));
    expect(updateSessionStatus).toHaveBeenCalledWith('s1', 'completed', 'c1');
    expect(result.current.sessions[0].status).toBe('completed');
    expect(result.current.sessions[0].completed_at).toBeTruthy();
  });
  it('restores the prior session when a save fails', async () => {
    vi.mocked(updateSessionStatus).mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();
    await act(() => result.current.changeSessionStatus('s1', 'completed'));
    expect(result.current.sessions).toEqual([session]);
    expect(result.current.pendingIds.size).toBe(0);
  });
  it('does not start a session when stage promotion fails', async () => {
    const { result } = setup();
    const promote = vi.fn().mockRejectedValue(new Error('stage failed'));
    await act(() => result.current.changeSessionStatus('s1', 'in_progress', promote));
    expect(updateSessionStatus).not.toHaveBeenCalled();
    expect(result.current.sessions[0].status).toBe('planned');
  });
  it('ignores duplicate taps until the first save completes', async () => {
    let resolve!: () => void;
    vi.mocked(updateSessionStatus).mockImplementation(() => new Promise<void>((done) => { resolve = done; }));
    const { result } = setup();
    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.changeSessionStatus('s1', 'completed');
      await result.current.changeSessionStatus('s1', 'skipped');
    });
    expect(updateSessionStatus).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(); await pending; });
  });
  it('reschedules a session without changing its task', async () => {
    const { result } = setup();
    await act(() => result.current.moveSession('s1', '2026-09-08'));
    expect(rescheduleSession).toHaveBeenCalledWith('s1', 'c1', '2026-09-08');
    expect(result.current.sessions[0]).toMatchObject({ task_id: 't1', scheduled_date: '2026-09-08', status: 'planned' });
  });
});
