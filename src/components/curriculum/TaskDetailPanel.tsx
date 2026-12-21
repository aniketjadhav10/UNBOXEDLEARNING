'use client';

import { useEffect, useRef } from 'react';
import { BookOpen, Clock3, ExternalLink, X } from 'lucide-react';
import type { DbActivity } from '../../types/database';
import type { InterestLevel, LearningStage, TaskWithProgress } from '../../types/taskTypes';

interface Props {
  task: TaskWithProgress;
  activities: DbActivity[];
  onClose: () => void;
  onEdit?: () => void;
  onOpenActivities: () => void;
  onPractice?: () => void;
  onStage?: (stage: LearningStage) => void;
  onInterest?: (level: InterestLevel) => void;
  onSchedule?: () => void;
  onStart?: () => void;
  onArchive?: () => void;
  onDelete?: () => void;
}

export function TaskDetailPanel({ task, activities, onClose, onEdit, onOpenActivities, onPractice, onStage, onInterest, onSchedule, onStart, onArchive, onDelete }: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
      if (event.key !== 'Tab' || !panelRef.current) return;
      const controls = [...panelRef.current.querySelectorAll<HTMLElement>('button, select, a[href]')].filter(control => !control.hasAttribute('disabled'));
      if (!controls.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previouslyFocused?.focus(); };
  }, []);

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-slate-950/40" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="curriculum-task-title" className="flex h-full w-full flex-col bg-white shadow-2xl sm:max-w-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5">
          <div><p className="text-xs font-bold uppercase tracking-widest text-violet-600">Task details</p><h2 id="curriculum-task-title" className="mt-1 text-xl font-bold text-slate-950">{task.name}</h2><p className="mt-1 text-sm text-slate-500">{task.learning_objective || task.description || 'No objective added yet.'}</p></div>
          <button onClick={onClose} aria-label="Close task details" className="rounded-xl border border-slate-200 p-2 text-slate-600"><X size={18} /></button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm text-slate-700">
          <div className="flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-full bg-violet-50 px-3 py-1 text-violet-700">{task.progress?.learning_stage?.replaceAll('_', ' ') || 'Not started'}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">{task.task_type || 'Task'}</span><span className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-slate-600"><Clock3 size={12} /> {task.estimated_minutes || '—'} min</span>{task.is_assessment && <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">Assessment</span>}</div>
          {task.progress && onPractice && <section className="rounded-2xl bg-violet-50 p-4"><h3 className="font-bold text-slate-900">Learning progress</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Stage<select aria-label="Learning stage" value={task.progress.learning_stage} onChange={event => onStage?.(event.target.value as LearningStage)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white p-2 text-sm">{(['Not_Started', 'Introduced', 'Practicing', 'Comfortable', 'Confident', 'Needs_Practice'] as LearningStage[]).map(stage => <option key={stage} value={stage}>{stage.replaceAll('_', ' ')}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">Interest<select aria-label="Interest level" value={task.progress.interest_level ?? ''} onChange={event => onInterest?.(Number(event.target.value) as InterestLevel)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-white p-2 text-sm"><option value="">Not set</option>{[1, 2, 3, 4, 5].map(level => <option key={level} value={level}>{level} / 5</option>)}</select></label></div><div className="mt-3 flex flex-wrap gap-2"><button onClick={onPractice} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white">Mark practiced</button><button onClick={onSchedule} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-bold text-violet-700">{task.progress.is_scheduled_this_week ? 'Remove schedule' : 'Schedule this week'}</button><button onClick={onStart} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-bold text-violet-700">Start and open</button></div></section>}
          <section><h3 className="font-bold text-slate-900">Instructions</h3><p className="mt-1 whitespace-pre-wrap leading-6">{task.instructions || 'No instructions added yet.'}</p></section>
          <section><h3 className="font-bold text-slate-900">Materials</h3><p className="mt-1">{task.materials_needed?.length ? task.materials_needed.join(', ') : 'No materials listed.'}</p></section>
          <section><h3 className="font-bold text-slate-900">Parent guidance</h3><p className="mt-1 whitespace-pre-wrap leading-6">{task.parent_guide || 'No parent guidance added yet.'}</p></section>
          {task.assessment_criteria && <section><h3 className="font-bold text-slate-900">What success looks like</h3><p className="mt-1 whitespace-pre-wrap leading-6">{task.assessment_criteria}</p></section>}
          {!!task.resources?.length && <section><h3 className="font-bold text-slate-900">Resources</h3><ul className="mt-2 space-y-2">{task.resources.map((resource, index) => <li key={`${resource.url}-${index}`}><a href={resource.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 hover:underline">{resource.title || resource.url}<ExternalLink size={13} /></a></li>)}</ul></section>}
          <section><div className="flex items-center justify-between"><h3 className="font-bold text-slate-900">Activities ({activities.length})</h3><button onClick={onOpenActivities} className="text-xs font-bold text-violet-700 hover:underline">Open activities</button></div>{activities.length ? <ol className="mt-2 space-y-2">{activities.map((activity, index) => <li key={activity.id} className="rounded-xl border border-slate-200 p-3"><div className="flex items-center gap-2 font-semibold text-slate-900"><span className="text-violet-600">{index + 1}.</span>{activity.name}</div><p className="mt-1 text-xs text-slate-500">{activity.activity_type || activity.type || 'Activity'}</p>{activity.instructions && <p className="mt-2 whitespace-pre-wrap">{activity.instructions}</p>}{!!activity.materials?.length && <p className="mt-2 text-xs text-slate-500">Materials: {activity.materials.join(', ')}</p>}</li>)}</ol> : <p className="mt-2 rounded-xl bg-slate-50 p-4 text-slate-500">No activities added yet.</p>}</section>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4">{onEdit && <button onClick={onEdit} className="rounded-xl border border-violet-200 px-4 py-3 text-sm font-bold text-violet-700">Edit task</button>}<button onClick={onOpenActivities} className="flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-bold text-white"><BookOpen size={16} /> Activities</button>{onArchive && <button onClick={onArchive} className="rounded-xl border border-slate-200 px-3 py-3 text-xs font-bold text-slate-600">Archive</button>}{onDelete && <button onClick={onDelete} className="rounded-xl border border-rose-200 px-3 py-3 text-xs font-bold text-rose-700">Delete</button>}</div>
      </aside>
    </div>
  );
}
