import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TaskCard } from '../../src/components/tasks/TaskCard';
import type { TaskWithProgress } from '../../src/types/taskTypes';
import type { SessionStatus } from '../../src/types/database';

function Fixture() {
  const [status, setStatus] = useState<SessionStatus>('planned');
  const [date, setDate] = useState('2026-09-06');
  const [task, setTask] = useState({
    id: 'qa-task', name: 'Recognizing Spatial Relationships Through Everyday Play',
    topic_id: 'qa-topic', description: 'Place familiar objects near and far, then describe their positions.',
    task_type: 'lesson', estimated_minutes: 15, is_active: true,
    progressPercent: 40, isPracticedToday: false,
    learning_objective: 'Recognize near and far in familiar surroundings.',
    materials_needed: ['A blanket', 'Small toys'], parent_guide: 'Ask open questions and allow time to explore.',
    progress: { child_id: 'qa-child', task_id: 'qa-task', learning_stage: 'Introduced', learned_count: 2, target_count: 5, interest_level: 3, is_scheduled_this_week: true },
    observations: [{
      id: 'obs-1', child_id: 'qa-child', task_id: 'qa-task', note: 'Needed fewer prompts during sorting.',
      learning_stage: 'Introduced', interest_level: 3, created_by: 'parent', created_at: '2026-09-06T10:00:00Z', updated_at: '2026-09-06T10:00:00Z'
    }],
  } as TaskWithProgress);
  return <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 p-3 md:grid-cols-2">
    <TaskCard task={task} sessionStatus={status} scheduledDate={date} onReschedule={setDate}
      onSessionStatusChange={setStatus}
      onMarkPracticed={() => setTask({ ...task, isPracticedToday: true, progressPercent: 60, progress: { ...task.progress!, learned_count: 3 } })}
      onUpdateStage={(_, stage) => setTask({ ...task, progress: { ...task.progress!, learning_stage: stage } })}
      onToggleSchedule={() => setTask({ ...task, progress: { ...task.progress!, is_scheduled_this_week: !task.progress?.is_scheduled_this_week } })}
      onOpenDetails={() => {}} onDelete={() => {}} subjectName="Spatial Reasoning" topicName="Near and Far"
      expandableContent={<p className="text-xs text-cyan-800">Activity: Hide and seek</p>} />
    <TaskCard task={{ ...task, id: 'qa-skill', name: 'Skill-only session', progress: null }}
      sessionStatus="planned" onSessionStatusChange={() => {}} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
