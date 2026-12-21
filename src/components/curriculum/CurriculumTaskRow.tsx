'use client';

import { ArrowUpRight, Clock3, ClipboardList, Package } from 'lucide-react';
import type { TaskWithProgress } from '../../types/taskTypes';

export function CurriculumTaskRow({ task, activityCount, onOpen, onAssign, onSchedule }: {
  task: TaskWithProgress;
  activityCount?: number;
  onOpen: () => void;
  onAssign?: () => void;
  onSchedule?: () => void;
}) {
  const stage = task.progress?.learning_stage?.replaceAll('_', ' ') || 'Not started';
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-violet-300 hover:shadow-md">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-bold text-slate-900">{task.name}</h3>{task.is_assessment && <span className="rounded-full bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-700">Assessment</span>}</div><p className="mt-1 line-clamp-2 text-sm text-slate-600">{task.learning_objective || task.description || 'No learning objective added yet.'}</p></div><span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">{stage}</span></div>
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500"><span className="flex items-center gap-1"><Clock3 size={14} />{task.estimated_minutes || '—'} min</span><span className="flex items-center gap-1"><ClipboardList size={14} />{activityCount === undefined ? 'View' : activityCount} activities</span><span className="flex items-center gap-1"><Package size={14} />{task.materials_needed?.length ? task.materials_needed.slice(0, 2).join(', ') : 'No materials listed'}</span><span>{task.progress?.is_scheduled_this_week ? 'Scheduled this week' : task.isOverdue ? 'Overdue' : 'Not scheduled'}</span></div>
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"><button onClick={onOpen} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">View details <ArrowUpRight size={14} /></button>{onAssign && <button onClick={onAssign} className="rounded-lg border border-violet-200 px-3 py-2 text-xs font-bold text-violet-700">Add to curriculum</button>}{onSchedule && <button onClick={onSchedule} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">Schedule</button>}</div>
  </article>;
}
