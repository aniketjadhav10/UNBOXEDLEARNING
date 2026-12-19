import { BookOpen, CalendarCheck, Check, ChevronDown, Clock, Layers, PlayCircle, RotateCcw, SkipForward } from 'lucide-react';
import { useState } from 'react';
import type { ScheduledSessionView } from '../../services/scheduleService';
import type { DbSubject, DbTask, DbTaskProgress, DbTopic, SessionStatus } from '../../types/database';
import { TaskProgressRing } from './TaskProgressRing';

interface ScheduledTaskCardProps {
  session: ScheduledSessionView;
  task?: DbTask;
  topic?: DbTopic;
  subject?: DbSubject;
  progress?: DbTaskProgress;
  onStart?: (id: string) => void;
  onComplete: (id: string) => void;
  onSkip: (id: string) => void;
  onReset: (id: string) => void;
}

const STATUS_STYLE: Record<SessionStatus, string> = {
  planned: 'border-gray-200 bg-gray-50 text-gray-600',
  in_progress: 'border-blue-200 bg-blue-50 text-blue-700',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  skipped: 'border-amber-200 bg-amber-50 text-amber-700',
};

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function stageLabel(stage?: string | null): string {
  return (stage ?? 'Not_Started').replace('_', ' ');
}

function progressPercent(progress?: DbTaskProgress): number {
  if (!progress) return 0;
  const target = progress.target_count || 5;
  return Math.min(100, Math.round((progress.learned_count / target) * 100));
}

function statusLabel(status: SessionStatus): string {
  return status.replace('_', ' ');
}

function DetailPopover({ children, content }: { children: React.ReactNode; content: string }) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex min-w-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-bold text-violet-700 shadow-sm ring-1 ring-violet-100 transition-colors hover:text-violet-900"
      >
        {children}
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-label="Close details" onClick={() => setOpen(false)} />
          <span className="absolute bottom-9 right-0 z-50 w-64 rounded-xl border border-gray-100 bg-white p-3 text-left text-xs font-medium leading-relaxed text-gray-600 shadow-xl">
            {content}
          </span>
        </>
      )}
    </span>
  );
}

export function ScheduledTaskCard({
  session,
  task,
  topic,
  subject,
  progress,
  onStart,
  onComplete,
  onSkip,
  onReset,
}: ScheduledTaskCardProps) {
  const percent = progressPercent(progress);
  const stage = stageLabel(progress?.learning_stage);
  const learned = progress?.learned_count ?? 0;
  const target = progress?.target_count ?? 5;
  const kindLabel = task?.task_type ?? session.kind;
  const description = task?.description || topic?.description || 'Scheduled learning session.';
  const details = task?.parent_guide || task?.learning_objective || description;
  const isComplete = session.status === 'completed';
  const isSkipped = session.status === 'skipped';
  const primaryLabel = session.status === 'planned' ? 'Start' : isComplete ? 'Reset' : 'Done';
  const primaryIcon = session.status === 'planned' ? <PlayCircle size={13} /> : isComplete ? <RotateCcw size={13} /> : <Check size={13} />;

  function handlePrimary() {
    if (session.status === 'planned') onStart?.(session.id);
    else if (isComplete) onReset(session.id);
    else onComplete(session.id);
  }

  return (
    <article className={`group flex min-h-[13rem] flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ${isComplete ? 'border-emerald-200 bg-emerald-50/10' : isSkipped ? 'border-amber-200 bg-amber-50/10' : 'border-gray-100'}`}>
      <div className="flex flex-1 gap-3 p-3.5 pb-2">
        <div className="flex-shrink-0 pt-0.5">
          <TaskProgressRing percent={percent} size={38} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={`line-clamp-2 text-sm font-black leading-tight ${isComplete ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
              {session.label}
            </h3>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black capitalize leading-5 ${STATUS_STYLE[session.status]}`}>
              {statusLabel(session.status)}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="inline-flex min-h-6 items-center gap-1 rounded-md bg-violet-50 px-2 text-violet-700">
              <PlayCircle size={11} /> {kindLabel}
            </span>
            {task?.estimated_minutes ? (
              <span className="inline-flex min-h-6 items-center gap-1 rounded-md bg-blue-50 px-2 text-blue-700">
                <Clock size={11} /> {task.estimated_minutes} min
              </span>
            ) : null}
            <span className="inline-flex min-h-6 items-center gap-1 rounded-md bg-gray-50 px-2 text-gray-600">
              <CalendarCheck size={11} /> {formatDate(session.scheduled_date)}
            </span>
          </div>

          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-gray-500">{description}</p>
        </div>
      </div>

      <div className="px-3.5 pb-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
          {subject ? (
            <span className="inline-flex min-w-0 items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-gray-600 ring-1 ring-gray-100">
              <BookOpen size={11} /> <span className="max-w-[7rem] truncate">{subject.name}</span>
            </span>
          ) : null}
          {topic ? (
            <span className="inline-flex min-w-0 items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-gray-600 ring-1 ring-gray-100">
              <Layers size={11} /> <span className="max-w-[7rem] truncate">{topic.title}</span>
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-violet-700 ring-1 ring-violet-100">
            <RotateCcw size={11} /> {stage}
          </span>
          <span className="inline-flex rounded-md bg-white/80 px-2 py-1 text-gray-600 ring-1 ring-gray-100">
            {learned}/{target}
          </span>
        </div>
      </div>

      <div className="mt-auto grid grid-cols-3 gap-1 border-t border-gray-100 bg-gray-50/70 p-2">
        <button
          onClick={handlePrimary}
          className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-xl text-xs font-bold shadow-sm transition-colors ${session.status === 'planned' ? 'bg-violet-600 text-white hover:bg-violet-700' : isComplete ? 'bg-white text-gray-500 hover:bg-gray-50' : 'bg-white text-emerald-600 hover:bg-emerald-50'}`}
        >
          {primaryIcon} {primaryLabel}
        </button>

        {session.status === 'planned' || session.status === 'in_progress' ? (
          <button onClick={() => onSkip(session.id)} className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl bg-white text-xs font-bold text-amber-600 shadow-sm transition-colors hover:bg-amber-50">
            <SkipForward size={13} /> Skip
          </button>
        ) : (
          <button onClick={() => onReset(session.id)} className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl bg-white text-xs font-bold text-gray-500 shadow-sm transition-colors hover:bg-gray-50">
            <RotateCcw size={13} /> Plan
          </button>
        )}

        <DetailPopover content={details}>
          Details <ChevronDown size={12} />
        </DetailPopover>
      </div>
    </article>
  );
}