// ============================================================
// TaskQuickActions — bottom action bar for a task card
// ============================================================
import { ChevronDown, Plus, RotateCcw } from 'lucide-react';
import type { LearningStage, TaskWithProgress } from '../../types/taskTypes';
import { LEARNING_STAGES } from './LearningStageBadge';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TaskQuickActionsProps {
  task: TaskWithProgress;
  onMarkPracticed: (task: TaskWithProgress) => void;
  onUpdateStage: (task: TaskWithProgress, stage: LearningStage) => void;
}

export function TaskQuickActions({
  task,
  onMarkPracticed,
  onUpdateStage,
}: TaskQuickActionsProps) {
  const [stageMenuOpen, setStageMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  async function save(action: () => void) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try { await action(); }
    finally { savingRef.current = false; setSaving(false); }
  }
  const [stageMenuPos, setStageMenuPos] = useState<{ top: number; left: number } | null>(null);
  const stageButtonRef = useRef<HTMLButtonElement>(null);
  const isNotStarted = task.progress?.learning_stage === 'Not_Started';
  const isConfident = task.progress?.learning_stage === 'Confident';
  const isFullyMastered = isConfident && (task.progress?.learned_count ?? 0) >= (task.progress?.target_count ?? 5);

  const visibleStages = LEARNING_STAGES.filter((s) =>
    task.progress?.learning_stage === 'Not_Started' ? s === 'Introduced' || s === 'Not_Started' : true,
  );

  const MENU_WIDTH = 180;
  const ROW_HEIGHT = 36;
  const MENU_CHROME = 18;
  const VIEWPORT_MARGIN = 8;

  function openStageMenu() {
    const rect = stageButtonRef.current?.getBoundingClientRect();
    if (!rect) {
      setStageMenuOpen(true);
      return;
    }

    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const estimatedHeight = visibleStages.length * ROW_HEIGHT + MENU_CHROME;

    const left = Math.min(Math.max(rect.left, VIEWPORT_MARGIN), vw - MENU_WIDTH - VIEWPORT_MARGIN);
    const spaceBelow = vh - rect.bottom;
    const openAbove = spaceBelow < estimatedHeight + VIEWPORT_MARGIN && rect.top > estimatedHeight;
    const top = Math.max(VIEWPORT_MARGIN, openAbove ? rect.top - estimatedHeight - 4 : rect.bottom + 4);

    setStageMenuPos({ top, left });
    setStageMenuOpen(true);
  }

  useEffect(() => {
    if (!stageMenuOpen) return;
    const close = () => setStageMenuOpen(false);
    document.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [stageMenuOpen]);

  return (
    <div className="relative mt-2 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2 [&_button]:min-h-11">
      <button
        id={`practice-${task.id}`}
        onClick={() => save(() => onMarkPracticed(task))}
        disabled={saving || isNotStarted || isFullyMastered || task.isPracticedToday}
        className="inline-flex flex-shrink-0 whitespace-nowrap min-h-9 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-violet-600 shadow-sm ring-1 ring-violet-100 transition-all duration-200 hover:text-violet-800 active:scale-95 disabled:bg-gray-100 disabled:text-gray-400 disabled:ring-gray-100"
      >
        <Plus size={12} />
        {task.isPracticedToday ? 'Practiced Today' : 'Practiced'}
      </button>

      {!isFullyMastered && (
        <div className="relative">
          <button
            ref={stageButtonRef}
            disabled={saving}
            onClick={() => (stageMenuOpen ? setStageMenuOpen(false) : openStageMenu())}
            className="inline-flex flex-shrink-0 whitespace-nowrap min-h-9 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-gray-600 shadow-sm ring-1 ring-gray-100 transition-all duration-200 hover:bg-gray-50"
          >
            <RotateCcw size={11} />
            Stage
            <ChevronDown size={11} className={`transition-transform ${stageMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          {stageMenuOpen && stageMenuPos && createPortal(
            <>
              <div
                className="fixed inset-0 z-[60]"
                onClick={() => setStageMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                className="fixed z-[61] bg-white rounded-xl shadow-lg border border-gray-100 py-1 min-w-[160px] max-h-[70vh] overflow-y-auto animate-fade-in"
                style={{ top: stageMenuPos.top, left: stageMenuPos.left }}
              >
                {visibleStages.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      void save(() => onUpdateStage(task, s));
                      setStageMenuOpen(false);
                    }}
                    className={[
                      'w-full text-left px-3 py-2 text-xs font-medium hover:bg-violet-50 hover:text-violet-700 transition-colors',
                      task.progress?.learning_stage === s ? 'text-violet-700 bg-violet-50' : 'text-gray-600',
                    ].join(' ')}
                  >
                    {s.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </>,
            document.body
          )}
        </div>
      )}
    </div>
  );
}
