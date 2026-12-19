import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useToastStore } from '../store/useToastStore';
import { updateSessionStatus, rescheduleSession, type ScheduledSessionView } from '../services/scheduleService';
import type { SessionStatus } from '../types/database';

export function useDailyTaskActions(
  sessions: ScheduledSessionView[],
  setSessions: Dispatch<SetStateAction<ScheduledSessionView[]>>,
  reloadSessions: () => void | Promise<void>,
) {
  const locks = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const mutate = useCallback(async (
    id: string,
    patch: Partial<ScheduledSessionView>,
    save: () => Promise<void>,
    message: string,
  ) => {
    const previous = sessions.find((session) => session.id === id);
    if (!previous || locks.current.has(id)) return;
    locks.current.add(id);
    setPendingIds(new Set(locks.current));
    setSessions((current) => current.map((session) => session.id === id ? { ...session, ...patch } : session));
    try {
      await save();
      useToastStore.getState().success(message);
    } catch {
      setSessions((current) => current.map((session) => session.id === id ? previous : session));
      useToastStore.getState().error('Could not save this session. Please try again.');
    } finally {
      locks.current.delete(id);
      setPendingIds(new Set(locks.current));
    }
  }, [sessions, setSessions]);

  const changeSessionStatus = useCallback(async (id: string, status: SessionStatus, beforeSave?: () => Promise<void>) => {
    const session = sessions.find((item) => item.id === id);
    if (!session) return;
    await mutate(id, {
      status,
      completed_at: status === 'completed' ? new Date().toISOString() : null,
    }, async () => {
      await beforeSave?.();
      await updateSessionStatus(id, status, session.child_id);
    }, status === 'completed' ? 'Session completed' : status === 'in_progress' ? 'Session started' : status === 'skipped' ? 'Session skipped' : 'Session planned again');
  }, [mutate, sessions]);

  const moveSession = useCallback(async (id: string, date: string) => {
    const session = sessions.find((item) => item.id === id);
    if (!session || !date || date === session.scheduled_date) return;
    await mutate(id, { scheduled_date: date, status: 'planned', completed_at: null },
      () => rescheduleSession(id, session.child_id, date), 'Session rescheduled');
    await reloadSessions();
  }, [mutate, sessions, reloadSessions]);

  return { changeSessionStatus, moveSession, pendingIds };
}
