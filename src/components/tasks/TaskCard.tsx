import { BookOpen, Calendar, Check, CheckSquare, ChevronDown, ChevronUp, Clock, Edit2, FileText, Info, Loader2, MessageSquare, MoreVertical, PlayCircle, Repeat, RotateCcw, Save, SkipForward, Target, Trash2, TrendingUp, Beaker, PenTool } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { InterestLevel, LearningStage, TaskWithProgress } from '../../types/taskTypes';
import type { SessionStatus } from '../../types/database';
import { useToastStore } from '../../store/useToastStore';
import { InterestLevelIndicator } from './InterestLevelIndicator';
import { LearningStageBadge } from './LearningStageBadge';
import { SmartIndicators } from './SmartIndicators';
import { TaskProgressRing } from './TaskProgressRing';
import { TaskQuickActions } from './TaskQuickActions';
import { calendarDayDifference } from '../../utils/date';

interface TaskCardProps {
  task: TaskWithProgress;
  onMarkPracticed?: (task: TaskWithProgress) => void;
  onUpdateStage?: (task: TaskWithProgress, stage: LearningStage) => void;
  onUpdateInterest?: (task: TaskWithProgress, level: InterestLevel) => void;
  onArchive?: (taskId: string) => void;
  onUnarchive?: (taskId: string) => void;
  onDelete?: () => void;
  onOpenDetails?: (task: TaskWithProgress) => void;
  onToggleSchedule?: (task: TaskWithProgress) => void;
  onStart?: (task: TaskWithProgress) => void | Promise<void>;
  onOpenActivities?: (task: TaskWithProgress) => void;
  subjectName?: string;
  topicName?: string;
  expandableContent?: ReactNode;
  mode?: 'active' | 'preview';
  onAssign?: () => void;
  isAssigned?: boolean;
  activityCount?: number;
  isAssigning?: boolean;
  sessionStatus?: SessionStatus;
  onSessionStatusChange?: (status: SessionStatus) => void;
  sessionPending?: boolean;
  scheduledDate?: string;
  onReschedule?: (date: string) => void;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') ? iso : `${iso}T00:00:00`);
  const diff = calendarDayDifference(d, new Date());
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatLastPracticed(iso?: string | null): string {
  if (!iso) return 'Never';
  const diff = calendarDayDifference(new Date(), new Date(iso));
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return `${diff}d ago`;
}

function formatObservationDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const getTaskTypeIcon = (type?: string) => {
  switch (type) {
    case 'reading': return <BookOpen size={14} className="text-blue-500" />;
    case 'quiz': return <CheckSquare size={14} className="text-amber-500" />;
    case 'project': return <PenTool size={14} className="text-rose-500" />;
    case 'worksheet': return <FileText size={14} className="text-gray-500" />;
    case 'experiment': return <Beaker size={14} className="text-emerald-500" />;
    case 'discussion': return <MessageSquare size={14} className="text-fuchsia-500" />;
    case 'lesson': default: return <PlayCircle size={14} className="text-violet-500" />;
  }
};

const getStageGradient = (stage?: string | null) => {
  switch(stage) {
    case 'Introduced': return 'bg-gradient-to-br from-blue-50 to-blue-100/50 border-blue-200';
    case 'Practicing': return 'bg-gradient-to-br from-violet-50 to-violet-100/50 border-violet-200';
    case 'Needs_Practice': return 'bg-gradient-to-br from-red-50 to-red-100/50 border-red-200';
    case 'Comfortable': return 'bg-gradient-to-br from-amber-50 to-amber-100/50 border-amber-200';
    case 'Confident': return 'bg-gradient-to-br from-emerald-50 to-emerald-100/50 border-emerald-200';
    default: return 'bg-white hover:bg-gray-50/50 border-gray-100';
  }
};

export function TaskCard({
  task,
  onMarkPracticed,
  onUpdateStage,
  onUpdateInterest,
  onDelete,
  onOpenDetails,
  onToggleSchedule,
  subjectName,
  topicName,
  expandableContent,
  mode = 'active',
  onAssign,
  isAssigned = false,
  activityCount = 0,
  isAssigning = false,
  sessionStatus,
  onSessionStatusChange,
  sessionPending = false,
  scheduledDate,
  onReschedule,
}: TaskCardProps) {
  const { progress } = task;
  const [isExpanded, setIsExpanded] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [notesSaving, setNotesSaving] = useState(false);
  const [localObservations, setLocalObservations] = useState(task.observations ?? []);
  const scheduleLock = useRef(false);
  const [schedulePending, setSchedulePending] = useState(false);
  async function toggleSchedule() {
    if (!onToggleSchedule || scheduleLock.current) return;
    scheduleLock.current = true;
    setSchedulePending(true);
    try { await onToggleSchedule(task); }
    finally { scheduleLock.current = false; setSchedulePending(false); }
  }
  const isScheduled = progress?.is_scheduled_this_week === true;
  const hasLearningProgress = Boolean(progress) || !sessionStatus;
  const canUseParentNotes = mode === 'active' && Boolean(progress?.child_id);

  useEffect(() => {
    setLocalObservations(task.observations ?? []);
    setNoteText('');
  }, [task.id, task.observations]);

  async function saveParentNote() {
    const note = noteText.trim();
    if (!progress?.child_id || !note || notesSaving) return;
    setNotesSaving(true);
    try {
      const { createTaskObservation } = await import('../../services/taskObservationService');
      const saved = await createTaskObservation({
        child_id: progress.child_id,
        task_id: task.id,
        note,
        learning_stage: progress.learning_stage,
        interest_level: progress.interest_level,
      });
      setLocalObservations((prev) => [saved, ...prev]);
      setNoteText('');
      useToastStore.getState().success('Parent note saved.');
    } catch (error) {
      useToastStore.getState().error(error instanceof Error ? error.message : 'Could not save parent note.');
    } finally {
      setNotesSaving(false);
    }
  }

if (mode === 'preview') {
    return (
      <article className="group flex min-h-[10.5rem] flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover">
        <div className="flex items-start gap-3 p-4">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 ring-1 ring-cyan-100">
            {getTaskTypeIcon(task.task_type)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-2 text-[13px] font-bold leading-tight text-gray-900">{task.name}</h3>
              {isAssigned ? (
                <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-100">Assigned</span>
              ) : onAssign ? (
                <button
                  onClick={(event) => { event.stopPropagation(); onAssign(); }} disabled={isAssigning}
                  className="flex-shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wide text-white shadow-sm transition-all hover:bg-emerald-700 active:scale-95"
                >{isAssigning ? 'Assigning…' : 'Assign'}</button>
              ) : null}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-gray-500">
              <span className="capitalize">{task.task_type || 'Lesson'}</span>
              {task.difficulty_level && <span>· {task.difficulty_level}</span>}
              {task.estimated_minutes && <span>· {task.estimated_minutes} min</span>}
              {activityCount > 0 && <span>· {activityCount} activities</span>}
            </div>
            {task.description && <p className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-gray-500">{task.description}</p>}
          </div>
        </div>
        <div className="mt-auto border-t border-gray-100 bg-gray-50/70 px-4 py-2 text-[10px] font-semibold text-gray-500">
          Preview only · assign to add this task to My Curriculum
        </div>
      </article>
    )
  }

  const bgStyle = task.isOverdue
    ? 'bg-gradient-to-br from-rose-50 to-red-50 border-rose-200'
    : getStageGradient(progress?.learning_stage);

  const hasDetails = Boolean(task.materials_needed?.length || task.parent_guide || task.learning_objective || expandableContent || canUseParentNotes);

  return (
    <article className={`group min-w-0 w-full self-start rounded-lg border shadow-sm hover:shadow-md transition-shadow duration-200 ${sessionStatus === 'completed' || sessionStatus === 'skipped' ? 'bg-gray-50 border-gray-200' : bgStyle} flex flex-col relative`}>
      
      {/* ── TOP SECTION ─────────────────────────────────────── */}
      <div className="p-3.5 pb-2 flex gap-3">
        {/* Progress ring */}
        <div className="flex-shrink-0">
          {hasLearningProgress ? <TaskProgressRing percent={task.progressPercent ?? 0} size={38} /> : <Calendar size={24} className="text-cyan-600" />}
        </div>

        {/* Details Column */}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          {/* Row 1: Title & Badges */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-[8rem] break-words font-bold text-gray-900 text-[14px] leading-snug flex-1">
              {task.name}
            </h3>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {task.is_assessment && (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-700 px-2 py-0.5 rounded-md border border-rose-200">
                  Assessment
                </span>
              )}
              {onToggleSchedule && (
                <button
                  onClick={(e) => { e.stopPropagation(); void toggleSchedule(); }}
                  disabled={schedulePending}
                  aria-busy={schedulePending}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold shadow-sm ring-1 transition-colors disabled:opacity-60 ${isScheduled ? 'bg-emerald-100 text-emerald-700 ring-emerald-200 hover:bg-emerald-200' : 'bg-white/80 text-gray-600 ring-gray-100 hover:bg-white hover:text-violet-700'}`}
                  title={isScheduled ? 'Scheduled for this week' : 'Schedule for this week'}
                >
                  <Calendar size={12} />
                  {isScheduled ? 'Scheduled' : 'Schedule'}
                </button>
              )}
              {(onOpenDetails || onDelete) && <div className="relative">
                <button
                  onClick={(e) => { e.stopPropagation(); setActionMenuOpen((open) => !open); }}
                  className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-white/70 text-gray-500 border border-gray-100 shadow-sm hover:bg-white hover:text-violet-600 transition-colors"
                  title="Task actions"
                  aria-haspopup="menu"
                  aria-expanded={actionMenuOpen}
                >
                  <MoreVertical size={16} />
                </button>
                {actionMenuOpen && (
                  <>
                    <button
                      className="fixed inset-0 z-20 cursor-default"
                      onClick={(e) => { e.stopPropagation(); setActionMenuOpen(false); }}
                      aria-label="Close task actions"
                    />
                    <div className="absolute right-0 top-9 z-30 w-36 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg">
                      {onOpenDetails && <button
                        onClick={(e) => { e.stopPropagation(); setActionMenuOpen(false); onOpenDetails?.(task); }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-gray-700 hover:bg-violet-50 hover:text-violet-700"
                        role="menuitem"
                      >
                        <Edit2 size={13} />
                        Edit
                      </button>}
                      {onDelete && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setActionMenuOpen(false); onDelete(); }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          role="menuitem"
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>}
            </div>
          </div>

          {/* Row 2: Type, Time, Subject/Topic */}
          <div className="flex items-center gap-2 flex-wrap text-[11px] font-medium">
            <div className="flex items-center gap-1 bg-white/60 px-1.5 py-0.5 rounded-md">
              {getTaskTypeIcon(task.task_type)}
              <span className="capitalize text-gray-700">{task.task_type || 'Lesson'}</span>
            </div>

            {task.estimated_minutes && (
              <div className="flex items-center gap-1 text-gray-500 bg-white/60 px-1.5 py-0.5 rounded-md">
                <Clock size={12} className="text-blue-500" />
                {task.estimated_minutes} min
              </div>
            )}

            {(subjectName || topicName) && (
              <span className="text-gray-400 truncate max-w-[150px]">
                {subjectName} {subjectName && topicName && ' › '} {topicName}
              </span>
            )}
          </div>

          <p className="text-gray-500 text-[11px] line-clamp-2">
            {task.description}
          </p>

          {/* Row 3: Interactive Badges */}
          {hasLearningProgress && <div className="flex flex-wrap items-center gap-1.5">
            <LearningStageBadge stage={progress?.learning_stage ?? 'Introduced'} size="sm" />
            <InterestLevelIndicator level={(progress?.interest_level ?? 3) as InterestLevel} interactive={Boolean(onUpdateInterest)} onSelect={(l) => onUpdateInterest?.(task, l)} size="sm" />
            <SmartIndicators task={task} />
          </div>}
        </div>
      </div>

      {/* ── MIDDLE SECTION ──────────────────────────────────── */}
      {hasLearningProgress && <div className="px-3.5 pb-2 flex-1">
        <div className="flex flex-col gap-2">
          <div className="w-full flex items-center gap-3">
            <span className="text-[11px] font-bold text-gray-700 w-8 text-right">{task.progressPercent}%</span>
            <div className="flex-1 h-2.5 bg-gray-200/50 rounded-full overflow-hidden shadow-inner">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${task.progressPercent >= 80 ? 'bg-emerald-500' : task.progressPercent >= 50 ? 'bg-violet-500' : task.progressPercent >= 25 ? 'bg-amber-500' : 'bg-rose-500'}`}
                style={{ width: `${task.progressPercent}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-gray-500 flex items-center gap-1 whitespace-nowrap bg-white/50 px-2 py-0.5 rounded-md">
              <TrendingUp size={12} />
              {progress?.learned_count ?? 0}/{progress?.target_count ?? 5}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 items-center justify-between text-[11px] text-gray-600 font-medium bg-white/60 px-2.5 py-1.5 rounded-lg border border-gray-100">
            <span className="flex items-center gap-1.5"><Clock size={12} className="text-gray-400" /> {formatLastPracticed(progress?.last_practiced_at)}</span>
            <span className={task.isOverdue ? 'text-rose-600 font-bold' : task.isDueToday ? 'text-blue-600 font-bold' : ''}>
              <Calendar size={12} className="inline mr-1 text-gray-400" /> Due: {formatDate(progress?.next_due_at)}
            </span>
            <span className="flex items-center gap-1.5"><Repeat size={12} className="text-gray-400" /> {progress?.repeat_interval ? `${progress.repeat_interval}d` : '—'}</span>
          </div>
        </div>
      </div>}

      {/* ── ACTIONS ─────────────────────────────────────────── */}
      {sessionStatus && onSessionStatusChange && (
        <fieldset disabled={sessionPending} aria-busy={sessionPending} className="min-w-0 mx-3.5 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-gray-100 bg-white/60 p-2 disabled:opacity-60 [&_button]:min-h-11 [&_button]:text-[11px]">
          <span role="status" className={`rounded-lg px-2 py-1 text-[11px] font-semibold capitalize ${sessionStatus === 'completed' ? 'bg-emerald-100 text-emerald-800' : sessionStatus === 'in_progress' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>
            {sessionStatus.replace('_', ' ')}
          </span>
          <div className="ml-auto flex flex-wrap gap-1">
            {sessionStatus === 'planned' && (
              <button onClick={() => onSessionStatusChange('in_progress')} className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-violet-600 px-2.5 text-[10px] font-bold text-white transition-all hover:bg-violet-700 active:scale-95">
                <PlayCircle size={12} /> Start
              </button>
            )}
            {(sessionStatus === 'planned' || sessionStatus === 'in_progress') && (
              <>
                <button onClick={() => onSessionStatusChange('completed')} className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[10px] font-bold text-white transition-all hover:bg-emerald-700 active:scale-95">
                  <Check size={12} /> Done
                </button>
                <button onClick={() => onSessionStatusChange('skipped')} className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-100 transition-all hover:bg-amber-50 active:scale-95">
                  <SkipForward size={12} /> Skip
                </button>
              </>
            )}
            {(sessionStatus === 'completed' || sessionStatus === 'skipped') && (
              <button onClick={() => onSessionStatusChange('planned')} className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-[10px] font-bold text-gray-600 ring-1 ring-gray-100 transition-all hover:bg-gray-50 active:scale-95">
                <RotateCcw size={12} /> Plan again
              </button>
            )}
          </div>
          {onReschedule && scheduledDate && (
            <label className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-gray-600">
              Reschedule
              <input type="date" aria-label={`Reschedule ${task.name}`} value={scheduledDate}
                onChange={(event) => event.target.value && onReschedule(event.target.value)}
                className="min-h-11 min-w-0 max-w-full rounded-lg border border-gray-200 bg-white px-2 text-xs" />
            </label>
          )}
        </fieldset>
      )}
      {hasLearningProgress && onMarkPracticed && onUpdateStage && <div className="px-3.5 pb-3 mt-auto">
        <TaskQuickActions
          task={task}
          onMarkPracticed={onMarkPracticed ?? (() => undefined)}
          onUpdateStage={onUpdateStage ?? (() => undefined)}
        />
      </div>}

      {/* ── EXPANDABLE DRAWER ─────────────────────────────────── */}
      {hasDetails && (
        <div className="border-t border-gray-200/50 bg-white/40">
          <button
            onClick={(e) => { e.stopPropagation(); setIsExpanded(!isExpanded); }}
            aria-expanded={isExpanded}
            aria-label={`Activities and guidance for ${task.name}`}
            className="w-full min-h-11 flex items-center justify-center gap-2 text-xs font-semibold text-gray-500 hover:text-violet-600 hover:bg-white/60 transition-colors"
          >
            Activities and guidance
            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
          
          {isExpanded && (
            <div className="px-3.5 pb-3 pt-1 animate-fade-in space-y-2" onClick={(e) => e.stopPropagation()}>
              {/* Learning Objective */}
              {task.learning_objective && (
                <div className="bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                  <h4 className="text-[11px] font-bold text-blue-800 flex items-center gap-1.5 mb-0.5"><Target size={13} /> Objective</h4>
                  <p className="text-[11px] text-blue-900/80 leading-snug">{task.learning_objective}</p>
                </div>
              )}
              
              {/* Materials */}
              {task.materials_needed && task.materials_needed.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-bold text-gray-700 mb-1 ml-1">Materials Needed</h4>
                  <ul className="flex flex-wrap gap-1">
                    {task.materials_needed.map((item, idx) => (
                      <li key={idx} className="text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-md border border-gray-200 font-medium">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Parent Guide */}
              {task.parent_guide && (
                <div className="bg-violet-50 p-3 rounded-lg border border-violet-100 shadow-sm relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-2 opacity-10"><Info size={32} /></div>
                  <h4 className="text-[11px] font-bold text-violet-900 mb-1 uppercase tracking-wider">Parent Guide</h4>
                  <p className="text-[11px] text-violet-800/80 leading-snug relative z-10">{task.parent_guide}</p>
                </div>
              )}

              {canUseParentNotes && (
                <div className="rounded-lg border border-amber-100 bg-amber-50/70 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-900">
                      <MessageSquare size={13} /> Parent notes
                    </h4>
                    {localObservations.length > 0 && (
                      <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        {localObservations.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {localObservations.length === 0 ? (
                      <p className="rounded-md bg-white/60 px-2 py-2 text-[11px] font-medium text-amber-800/70">No observations yet.</p>
                    ) : (
                      localObservations.slice(0, 3).map((observation) => (
                        <div key={observation.id} className="rounded-md bg-white/70 px-2 py-2 text-[11px] leading-snug text-gray-700 ring-1 ring-amber-100/70">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-amber-700">
                            <span>{formatObservationDate(observation.created_at)}</span>
                            {observation.learning_stage && <span>· {observation.learning_stage.replace('_', ' ')}</span>}
                            {observation.interest_level && <span>· Interest {observation.interest_level}/5</span>}
                          </div>
                          <p>{observation.note}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                    <textarea
                      rows={2}
                      value={noteText}
                      onChange={(event) => setNoteText(event.target.value)}
                      placeholder="What did you notice today?"
                      className="min-h-20 w-full resize-y rounded-lg border border-amber-100 bg-white/90 px-3 py-2 text-[12px] text-gray-800 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-100"
                    />
                    <button
                      onClick={saveParentNote}
                      disabled={notesSaving || !noteText.trim()}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 text-[11px] font-bold text-white transition hover:bg-amber-700 active:scale-95 disabled:opacity-60"
                    >
                      {notesSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                      Save note
                    </button>
                  </div>
                </div>
              )}

              {expandableContent && (
                <div className="bg-white/70 p-2 rounded-lg border border-gray-100">
                  {expandableContent}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function TaskCardSkeleton() {
  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-card p-5 space-y-4 animate-pulse">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-full bg-gray-100 flex-shrink-0" />
        <div className="flex-1 space-y-3 pt-1">
          <div className="h-4 bg-gray-100 rounded-full w-3/4" />
          <div className="flex gap-2"><div className="h-6 bg-gray-100 rounded-lg w-20" /><div className="h-6 bg-gray-100 rounded-lg w-16" /></div>
          <div className="h-3 bg-gray-100 rounded-full w-full" />
          <div className="h-3 bg-gray-100 rounded-full w-2/3" />
        </div>
      </div>
      <div className="h-2.5 bg-gray-100 rounded-full w-full mt-4" />
      <div className="flex justify-between mt-4">
        <div className="h-8 bg-gray-100 rounded-lg w-1/4" /><div className="h-8 bg-gray-100 rounded-lg w-1/4" /><div className="h-8 bg-gray-100 rounded-lg w-1/4" />
      </div>
    </div>
  );
}
