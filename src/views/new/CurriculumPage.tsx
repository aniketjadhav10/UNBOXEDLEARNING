// ============================================================
// CurriculumPage — unified Curriculum Builder.
// Merges the former SubjectsPage + SubjectLibraryPage + TopicsPage +
// TaskManagementPage into one screen: a subject rail (expandable to
// topics), a My Curriculum / Browse Library tab switch, and a
// Tree (drill-down) / Task list (flat, status-tabbed) view toggle.
// Every action the four old pages offered is preserved here — this
// consolidates *where things live*, not *what they do*.
// ============================================================
'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen, Plus, Wand2, BarChart3, CalendarClock,
  ChevronRight, Sparkles, X, Loader2, Layers, Clock3, Archive, Trophy, ArrowUpRight, Filter,
} from 'lucide-react';
import { TaskDetailPanel } from '../../components/curriculum/TaskDetailPanel';
import { HierarchicalCard } from '../../components/curriculum/HierarchicalCard';
import { CurriculumFormModal, type FormField } from '../../components/curriculum/CurriculumFormModal';
import { TopicPickerDrawer } from '../../components/curriculum/TopicPickerDrawer';
import { SyllabusReviewPanel } from '../../components/curriculum/SyllabusReviewPanel';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { CurriculumTaskRow } from '../../components/curriculum/CurriculumTaskRow';
import {
  createItem, updateItem, deleteItem,
  fetchSubjects, fetchAllSubjectsFromLibrary, fetchTopics,
  enrollInSubject, enrollInTopic, isEnrolledInSubject, createSubjectAndEnroll, assignTaskFromLibrary,
} from '../../services/curriculumService';
import { assignTaskToChild, updateTaskProgress } from '../../services/taskService';
import { ensureTaskScheduledThisWeekSession } from '../../services/scheduleService';
import { useTaskManagement } from '../../hooks/useTaskManagement';
import { useData } from '../../context/DataContext';
import { useToast } from '../../store/useToastStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { localDate } from '../../utils/date';
import { supabase } from '../../services/supabase';
import { subjectEmoji, normalizeDifficulty } from '../../utils/string';
import {
  getChildPlacement,
  getSubjectPlacementLabel,
  getTopicPlacementLabel,
  isSubjectAppropriateForChild,
  isTaskAppropriateForChild,
  isTopicAppropriateForChild,
} from '../../lib/curriculumPlacement';
import type { DbSubject, DbTopic, DbTask, DbActivity } from '../../types/database';
import type { TaskWithProgress } from '../../types/taskTypes';

type SubjectWithEnrollment = DbSubject & { isEnrolled?: boolean };

function cardAccent(seed: string): 'violet' | 'blue' | 'emerald' | 'amber' | 'rose' | 'cyan' {
  const accents = ['violet', 'blue', 'emerald', 'amber', 'rose', 'cyan'] as const;
  const total = seed.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return accents[total % accents.length];
}

const SUBJECT_FIELDS: FormField[] = [
  { name: 'name', label: 'Subject Name', type: 'text', placeholder: 'e.g. Mathematics', required: true },
  { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Short summary of the subject...' },
  { name: 'estimated_weeks', label: 'Estimated weeks', type: 'number', placeholder: 'e.g. 12' },
];

const TOPIC_FIELDS: FormField[] = [
  { name: 'title', label: 'Topic Title', type: 'text', placeholder: 'e.g. Fractions & Decimals', required: true },
  { name: 'description', label: 'Description', type: 'textarea', placeholder: 'What will be learned...' },
  { name: 'difficulty_level', label: 'Difficulty', type: 'select', options: [
    { value: 'Beginner', label: 'Beginner' }, { value: 'Intermediate', label: 'Intermediate' }, { value: 'Advanced', label: 'Advanced' },
  ]},
  { name: 'estimated_hours', label: 'Estimated hours', type: 'number', placeholder: 'e.g. 8' },
];

const TASK_FIELDS: FormField[] = [
  { name: 'name', label: 'Task Name', type: 'text', placeholder: 'e.g. Solve 2D Word Problems', required: true },
  { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Specific instructions or goals...' },
  { name: 'learning_objective', label: 'Learning objective', type: 'textarea', placeholder: 'What should the child learn?' },
  { name: 'instructions', label: 'Instructions', type: 'textarea', placeholder: 'Steps for this task' },
  { name: 'parent_guide', label: 'Parent guidance', type: 'textarea', placeholder: 'How can a parent help?' },
  { name: 'materials_needed', label: 'Materials (comma separated)', type: 'text', placeholder: 'Paper, pencils' },
  { name: 'estimated_minutes', label: 'Estimated minutes', type: 'number', placeholder: 'e.g. 25' },
  { name: 'task_type', label: 'Task type', type: 'select', options: ['lesson', 'quiz', 'project', 'reading', 'worksheet', 'experiment', 'discussion'].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })) },
  { name: 'assessment_criteria', label: 'What success looks like', type: 'textarea' },
  { name: 'difficulty_level', label: 'Difficulty', type: 'select', options: [
    { value: 'Beginner', label: 'Beginner' }, { value: 'Intermediate', label: 'Intermediate' }, { value: 'Advanced', label: 'Advanced' },
  ]},
];

interface CurriculumPageProps {
  initialSubjectId?: string;
  initialTopicId?: string;
  initialTab?: 'mine' | 'library';
  initialView?: 'tree' | 'tasks';
  /** Opens the subject-level "Generate topics & tasks with AI" action immediately — used by the Dashboard's Curriculum Gaps quick-action. */
  autoOpenAI?: boolean;
}

export function CurriculumPage({
  initialSubjectId, initialTopicId, initialTab = 'mine', initialView = 'tree', autoOpenAI = false,
}: CurriculumPageProps) {
  useDocumentTitle('Curriculum Builder');
  const router = useRouter();
  const toast = useToast();
  const { rawChildren, rawTasks: allMyTasks, taskProgress, refresh } = useData();
  const { selectedChildId, setSelectedChildId } = useSettingsStore();
  const childId = rawChildren.find(child => child.id === selectedChildId)?.id || rawChildren?.[0]?.id || '';
  const selectedChild = useMemo(() => rawChildren.find((child) => child.id === childId) ?? null, [rawChildren, childId]);
  const childPlacement = useMemo(() => getChildPlacement(selectedChild), [selectedChild]);

  const [tab, setTab] = useState<'mine' | 'library'>(initialTab);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'scheduled' | 'in_progress' | 'backlog' | 'mastered'>('all');
  const [detailTask, setDetailTask] = useState<TaskWithProgress | null>(null);

  const [mySubjects, setMySubjects] = useState<DbSubject[]>([]);
  const [librarySubjects, setLibrarySubjects] = useState<SubjectWithEnrollment[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(true);

  const [topicsBySubject, setTopicsBySubject] = useState<Record<string, DbTopic[]>>({});

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(initialSubjectId ?? null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(initialTopicId ?? null);
  // Keep drill-down context in the URL so Back, Forward and refresh work.
  useEffect(() => {
    const restore = () => {
      const query = new URLSearchParams(window.location.search);
      setSelectedSubjectId(query.get('subject') ?? initialSubjectId ?? null);
      setSelectedTopicId(query.get('topic') ?? initialTopicId ?? null);
      setTab(query.get('tab') === 'library' ? 'library' : query.get('tab') === 'mine' ? 'mine' : initialTab);
      setTopicsBySubject({});
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [initialSubjectId, initialTopicId, initialTab]);

  function navigateHierarchy(subject: string | null, topic: string | null, nextTab = tab) {
    const url = new URL(window.location.href);
    // Explicit empty values distinguish root navigation from route defaults.
    url.searchParams.set('subject', subject ?? '');
    url.searchParams.set('topic', topic ?? '');
    url.searchParams.set('tab', nextTab);
    window.history.pushState(null, '', url);
    if (nextTab !== tab) setTopicsBySubject({});
    setTab(nextTab);
    setSelectedSubjectId(subject);
    setSelectedTopicId(topic);
    document.getElementById('main-content')?.scrollTo({ top: 0 });
  }
  const [selectedTopicTasks, setSelectedTopicTasks] = useState<DbTask[]>([]);
  const [activitiesMap, setActivitiesMap] = useState<Record<string, DbActivity[]>>({});
  const [librarySubjectCounts, setLibrarySubjectCounts] = useState<Record<string, { topicsCount: number; tasksCount: number }>>({});
  const [libraryTopicTaskCounts, setLibraryTopicTaskCounts] = useState<Record<string, number>>({});
  const [libraryAssignedTopics, setLibraryAssignedTopics] = useState<Record<string, boolean>>({});
  const [assigningTaskId, setAssigningTaskId] = useState<string | null>(null);
  const [tasksLoading, setTasksLoading] = useState(false);

  // ── Modals ────────────────────────────────────────────────
  const [subjectModal, setSubjectModal] = useState<{ open: boolean; editing?: DbSubject }>({ open: false });
  const [topicModal, setTopicModal] = useState<{ open: boolean; editing?: DbTopic }>({ open: false });
  const [taskModal, setTaskModal] = useState<{ open: boolean; editing?: DbTask }>({ open: false });
  const [confirmDelete, setConfirmDelete] = useState<{ table: 'subjects' | 'topics' | 'tasks'; id: string; label: string } | null>(null);
  const [pickerSubjectId, setPickerSubjectId] = useState<string | null>(null);

  // ── AI generation (subject/topic-level — fills an EXISTING subject/topic) ──
  const [aiGenerating, setAiGenerating] = useState<string | null>(null); // subjectId or topicId currently generating
  const [schedulingTopicId, setSchedulingTopicId] = useState<string | null>(null);

  // ── AI generation (page-level — builds a NEW subject from a prompt) ──
  const [aiBuildOpen, setAiBuildOpen] = useState(false);
  const [aiSourceText, setAiSourceText] = useState('');
  const [aiStreaming, setAiStreaming] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiDraft, setAiDraft] = useState<any>(null);
  const [aiCommitting, setAiCommitting] = useState(false);

  const selectedSubject = useMemo(
    () => [...mySubjects, ...librarySubjects].find((s) => s.id === selectedSubjectId) ?? null,
    [mySubjects, librarySubjects, selectedSubjectId],
  );
  const selectedTopic = useMemo(
    () => (topicsBySubject[selectedSubjectId ?? ''] ?? []).find((t) => t.id === selectedTopicId) ?? null,
    [topicsBySubject, selectedSubjectId, selectedTopicId],
  );

  // ── Load subject rail (both tabs, so switching is instant) ──
  async function loadSubjects() {
    setSubjectsLoading(true);
    try {
      const [mine, library] = await Promise.all([
        fetchSubjects(childId),
        fetchAllSubjectsFromLibrary(),
      ]);
      setMySubjects(mine.filter((subject) => isSubjectAppropriateForChild(subject, selectedChild).matches));
      const withEnrollment = await Promise.all(
        library.map(async (s) => ({ ...s, isEnrolled: childId ? await isEnrolledInSubject(childId, s.id) : false })),
      );
      const childTopicEntries = childId ? await Promise.all(mine.map(async (subject) => [subject.id, await fetchTopics(subject.id, childId)] as const)) : [];
      setTopicsBySubject(Object.fromEntries(childTopicEntries));
      const availableLibrarySubjects = withEnrollment.filter((subject) => isSubjectAppropriateForChild(subject, selectedChild).matches && !subject.isEnrolled);
      setLibrarySubjects(availableLibrarySubjects);

      const countEntries = await Promise.all(availableLibrarySubjects.map(async (subject) => {
        const topics = await fetchTopics(subject.id);
        const topicIds = topics.map((topic) => topic.id);
        if (topicIds.length === 0) return [subject.id, { topicsCount: 0, tasksCount: 0 }] as const;

        const { count, error } = await supabase
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .in('topic_id', topicIds)
          .eq('is_active', true);

        if (error) return [subject.id, { topicsCount: topics.length, tasksCount: 0 }] as const;
        return [subject.id, { topicsCount: topics.length, tasksCount: count ?? 0 }] as const;
      }));
      setLibrarySubjectCounts(Object.fromEntries(countEntries));
    } catch {
      toast.error('Failed to load subjects.');
    } finally {
      setSubjectsLoading(false);
    }
  }

  useEffect(() => {
    setTopicsBySubject({});
    loadSubjects();
  }, [childId, selectedChild]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load topics for an expanded subject (dual-mode: mine vs library) ──
  async function loadTopicsFor(subjectId: string, isLibrary: boolean, force = false) {
    if (topicsBySubject[subjectId] && !force) return;
    try {
      const topics = await fetchTopics(subjectId, isLibrary ? undefined : childId);
      const childTopics = topics.filter((topic) => isTopicAppropriateForChild(topic, selectedChild).matches);
      setTopicsBySubject((prev) => ({ ...prev, [subjectId]: childTopics }))

      if (isLibrary && childId && childTopics.length > 0) {
        const { data: assignedTopics } = await supabase
          .from('child_topics')
          .select('topic_id')
          .eq('child_id', childId)
          .in('topic_id', childTopics.map((topic) => topic.id))
        setLibraryAssignedTopics((prev) => ({
          ...prev,
          ...Object.fromEntries((assignedTopics ?? []).map((row) => [row.topic_id, true])),
        }))
      };

      if (isLibrary && childTopics.length > 0) {
        const counts = await Promise.all(childTopics.map(async (topic) => {
          const { count, error } = await supabase
            .from('tasks')
            .select('id', { count: 'exact', head: true })
            .eq('topic_id', topic.id)
            .eq('is_active', true);
          return [topic.id, error ? 0 : count ?? 0] as const;
        }));
        setLibraryTopicTaskCounts((prev) => ({ ...prev, ...Object.fromEntries(counts) }));
      }
    } catch {
      toast.error('Failed to load topics.');
    }
  }



  // ── Load tasks for the selected topic (Tree view) ──
  async function loadTasksForTopic(topicId: string) {
    setTasksLoading(true);
    try {
      const { data, error } = await supabase.from('tasks').select('*').eq('topic_id', topicId).eq('is_active', true).order('order_index');
      if (error) throw error;
      setSelectedTopicTasks(((data ?? []) as DbTask[]).filter((task) => isTaskAppropriateForChild(task, selectedChild).matches));
    } catch {
      toast.error('Failed to load tasks.');
    } finally {
      setTasksLoading(false);
    }
  }

  useEffect(() => {
    if (selectedTopicId) loadTasksForTopic(selectedTopicId);
    else setSelectedTopicTasks([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTopicId, childId]);
  useEffect(() => {
    const taskIds = selectedTopicTasks.map((task) => task.id);
    if (taskIds.length === 0) {
      setActivitiesMap({});
      return;
    }

    let cancelled = false;
    async function fetchTaskActivities() {
      const { data, error } = await supabase
        .from('activities')
        .select('*')
        .in('task_id', taskIds)
        .eq('is_active', true)
        .order('order_index', { ascending: true });

      if (error || cancelled) return;
      const nextMap: Record<string, DbActivity[]> = {};
      ((data ?? []) as DbActivity[]).forEach((activity) => {
        if (!nextMap[activity.task_id]) nextMap[activity.task_id] = [];
        nextMap[activity.task_id].push(activity);
      });
      setActivitiesMap(nextMap);
    }

    fetchTaskActivities();
    return () => { cancelled = true; };
  }, [selectedTopicTasks]);
  useEffect(() => {
    if (!detailTask || activitiesMap[detailTask.id]) return;
    let active = true;
    supabase.from('activities').select('*').eq('task_id', detailTask.id).eq('is_active', true).order('order_index', { ascending: true })
      .then(({ data }) => { if (active) setActivitiesMap(previous => ({ ...previous, [detailTask.id]: (data ?? []) as DbActivity[] })); });
    return () => { active = false; };
  }, [detailTask, activitiesMap]);

  // On mount: if a subject was passed in, make sure its topics are loaded (and its rail row expanded).
  useEffect(() => {
    if (initialSubjectId) loadTopicsFor(initialSubjectId, tab === 'library');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSubjectId]);

  // autoOpenAI: trigger the subject-level "fill this subject" AI action once subjects are loaded.
  useEffect(() => {
    if (autoOpenAI && initialSubjectId && !subjectsLoading) {
      const subj = mySubjects.find((s) => s.id === initialSubjectId);
      if (subj) handleGenerateForSubject(subj);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAI, initialSubjectId, subjectsLoading]);

  const {
    filtered: allFilteredTasks,
    handleMarkPracticed, handleUpdateStage, handleUpdateInterest, handleToggleSchedule, handleStartTask,
    handleArchive, load: reloadTaskList
  } = useTaskManagement(childId, 'all');

  const topicTasksWithProgress = useMemo(() => {
    return selectedTopicTasks.map(task => {
      const existing = allFilteredTasks.find(t => t.id === task.id);
      if (existing) return existing;
      return {
        ...task,
        progress: null,
        progressPercent: 0,
        isOverdue: false,
        isDueToday: false,
        isPracticedToday: false,
        isInactive: true,
        recommendedAction: 'Start first practice session'
      } as any;
    });
  }, [selectedTopicTasks, allFilteredTasks]);

  const childAiContext = useMemo(() => ({
    child_id: childId || undefined,
    age_group: childPlacement.ageGroup,
    age: childPlacement.age ?? undefined,
    targetGrade: selectedChild?.grade_level || undefined,
    interests: selectedChild?.interests ?? [],
    learningStyle: selectedChild?.learning_style ?? undefined,
  }), [childId, childPlacement, selectedChild]);

  // ── Subject CRUD ──────────────────────────────────────────
  async function handleSubjectSubmit(data: any) {
    try {
      const payload = { ...data, estimated_weeks: data.estimated_weeks ? Number(data.estimated_weeks) : null };
      if (subjectModal.editing) {
        await updateItem<DbSubject>('subjects', subjectModal.editing.id, payload);
        toast.success(`"${data.name}" updated`);
      } else {
        if (!childId) throw new Error('Complete parent setup first.');
        await createSubjectAndEnroll({ name: data.name, description: data.description, estimated_weeks: payload.estimated_weeks }, childId);
        toast.success(`"${data.name}" created and enrolled!`);
      }
      await loadSubjects();
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save subject.');
      throw error;
    }
  }

  async function handleGenerateForSubject(subject: DbSubject) {
    setAiGenerating(subject.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/ai/generate-topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: session ? `Bearer ${session.access_token}` : '' },
        body: JSON.stringify({ subject_id: subject.id, subject_name: subject.name, ...childAiContext }),
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Failed to generate content'); }
      toast.success(`AI generated topics & tasks for "${subject.name}"!`);
      setTopicsBySubject((prev) => { const next = { ...prev }; delete next[subject.id]; return next; });
      loadTopicsFor(subject.id, false, true);
      refresh();
    } catch (err: any) {
      toast.error(err.message || 'AI generation failed.');
    } finally {
      setAiGenerating(null);
    }
  }

  // ── Topic CRUD ────────────────────────────────────────────
  async function handleTopicSubmit(data: any) {
    if (!selectedSubjectId) throw new Error('Select a subject first.');
    try {
      const payload = { ...data, estimated_hours: data.estimated_hours ? Number(data.estimated_hours) : null };
      if (topicModal.editing) {
        await updateItem<DbTopic>('topics', topicModal.editing.id, payload);
        toast.success(`"${data.title}" updated`);
      } else {
        const existing = topicsBySubject[selectedSubjectId] ?? [];
        await createItem<DbTopic>('topics', { ...payload, subject_id: selectedSubjectId, is_active: true, order_index: existing.length });
        toast.success(`"${data.title}" created!`);
      }
      setTopicsBySubject((prev) => { const next = { ...prev }; delete next[selectedSubjectId]; return next; });
      loadTopicsFor(selectedSubjectId, tab === 'library', true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save topic.');
      throw error;
    }
  }

  async function handleGenerateForTopic(topic: DbTopic) {
    if (!selectedSubject) return;
    setAiGenerating(topic.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/ai/generate-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: session ? `Bearer ${session.access_token}` : '' },
        body: JSON.stringify({ topic_id: topic.id, topic_name: topic.title, subject_name: selectedSubject.name, ...childAiContext }),
      });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Failed to generate content'); }
      toast.success(`AI generated tasks for "${topic.title}"!`);
      loadTasksForTopic(topic.id);
      refresh();
    } catch (err: any) {
      toast.error(err.message || 'AI generation failed.');
    } finally {
      setAiGenerating(null);
    }
  }

  // ── Task CRUD (Tree view) ────────────────────────────────
  async function handleTaskSubmit(data: any) {
    const topicId = selectedTopicId || taskModal.editing?.topic_id;
    if (!topicId) throw new Error('Select a topic first.');
    try {
      const payload = {
        ...data,
        materials_needed: typeof data.materials_needed === 'string'
          ? data.materials_needed.split(',').map((item: string) => item.trim()).filter(Boolean)
          : data.materials_needed ?? [],
        estimated_minutes: Number(data.estimated_minutes) || 0,
      };
      if (taskModal.editing) {
        await updateItem<DbTask>('tasks', taskModal.editing.id, payload);
        toast.success(`"${data.name}" updated`);
      } else {
        const task = await createItem<DbTask>('tasks', { ...payload, topic_id: topicId, is_active: true, order_index: selectedTopicTasks.length, source_type: 'manual' });
        if (childId) await assignTaskToChild(task.id, childId).catch(() => {});
        toast.success(`"${data.name}" created!`);
      }
      loadTasksForTopic(topicId);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save task.');
      throw error;
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    try {
      await deleteItem(confirmDelete.table, confirmDelete.id);
      toast.success(`"${confirmDelete.label}" deleted`);
      if (confirmDelete.table === 'subjects') { setSelectedSubjectId(null); loadSubjects(); }
      else if (confirmDelete.table === 'topics') { setSelectedTopicId(null); if (selectedSubjectId) { setTopicsBySubject((p) => { const n = { ...p }; delete n[selectedSubjectId]; return n; }); loadTopicsFor(selectedSubjectId, tab === 'library', true); } }
      else if (selectedTopicId) loadTasksForTopic(selectedTopicId);
      refresh();
    } catch {
      toast.error('Delete failed.');
    } finally {
      setConfirmDelete(null);
    }
  }

  // ── Library enrollment ───────────────────────────────────
  async function handleEnroll(subject: SubjectWithEnrollment) {
    if (!childId) { toast.error('Complete parent setup first.'); return; }
    const placement = isSubjectAppropriateForChild(subject, selectedChild);
    if (!placement.matches && !window.confirm(subject.name + ' is ' + placement.reason + ' Enroll anyway?')) return;
    try {
      await enrollInSubject(childId, subject.id);
      navigateHierarchy(subject.id, null, 'mine');
      toast.success(`Enrolled in "${subject.name}"!`);
      await loadSubjects();
      refresh();
    } catch {
      toast.error('Failed to enroll.');
    }
  }

  async function handleAssignTopic(topic: DbTopic) {
    if (!childId) { toast.error('Complete parent setup first.'); return; }
    try {
      await enrollInTopic(childId, topic.id, 'manual')
      setLibraryAssignedTopics((prev) => ({ ...prev, [topic.id]: true }))
      toast.success('"' + topic.title + '" added to My Curriculum.')
      navigateHierarchy(topic.subject_id, selectedTopicId, 'mine')
      setTopicsBySubject((prev) => {
        const next = { ...prev }
        delete next[topic.subject_id]
        return next
      })
      await loadSubjects()
      refresh()
      loadTopicsFor(topic.subject_id, false, true)
    } catch {
      toast.error('Failed to assign topic.')
    }
  }

  async function handleAssignTask(task: TaskWithProgress) {
    if (!childId) { toast.error('Complete parent setup first.'); return; }
    setAssigningTaskId(task.id)
    try {
      await assignTaskFromLibrary(childId, task.id)
      toast.success('"' + task.name + '" added to My Curriculum.')
      navigateHierarchy(selectedSubjectId, selectedTopicId, 'mine')
      setTopicsBySubject((prev) => {
        const next = { ...prev }
        if (selectedSubjectId) delete next[selectedSubjectId]
        return next
      })
      await loadSubjects()
      refresh()
      if (selectedSubjectId) loadTopicsFor(selectedSubjectId, false, true)
    } catch {
      toast.error('Failed to assign task.')
    } finally {
      setAssigningTaskId(null)
    }
  }
  async function handleScheduleTopic(topic: DbTopic) {
    if (!childId) { toast.error('Complete parent setup before scheduling.'); return; }
    setSchedulingTopicId(topic.id);
    try {
      const candidates = allFilteredTasks.filter((task) => {
        const stage = task.progress?.learning_stage ?? 'Not_Started';
        return task.topic_id === topic.id
          && task.is_active !== false
          && !['Comfortable', 'Confident'].includes(stage)
          && !task.progress?.is_scheduled_this_week;
      });

      if (candidates.length === 0) {
        toast.info('No unscheduled tasks available in this topic.');
        return;
      }

      const scheduledDate = localDate();

      await Promise.all(candidates.map(async (task) => {
        await updateTaskProgress({
          task_id: task.id,
          child_id: childId,
          is_scheduled_this_week: true,
          ...(task.progress?.learning_stage === 'Not_Started' ? { learning_stage: 'Introduced' } : {}),
        });
        await ensureTaskScheduledThisWeekSession({ childId, taskId: task.id, scheduledDate });
      }));
      toast.success(`Scheduled ${candidates.length} task${candidates.length !== 1 ? 's' : ''} from "${topic.title}".`);
      await reloadTaskList();
      refresh();
    } catch {
      toast.error('Failed to schedule topic.');
    } finally {
      setSchedulingTopicId(null);
    }
  }

  async function handleStartAndOpen(task: TaskWithProgress) {
    try {
      await handleStartTask(task);
      router.push(`/tasks/${task.id}/activities`);
    } catch {
      // The task hook already rolls back and shows the failure toast.
    }
  }
  // ── Build with AI (page-level — new subject from a prompt) ──
  async function handleAiBuild() {
    if (!aiSourceText.trim()) { toast.error('Describe what you want to build.'); return; }
    setAiStreaming(true);
    setAiMessage('Starting…');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/ai/generate-syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: session ? `Bearer ${session.access_token}` : '' },
        body: JSON.stringify({ sourceText: aiSourceText, preview: true, childId: childId || undefined, ...childAiContext }),
      });
      if (!res.ok || !res.body) throw new Error('Failed to generate.');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let done = false;
      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf('\n\n')) >= 0) {
            const chunk = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            if (chunk.startsWith('data: ')) {
              const data = JSON.parse(chunk.replace('data: ', ''));
              setAiMessage(data.message || '');
              if (data.status === 'draft') { setAiDraft(data.draft); return; }
              if (data.status === 'error') throw new Error(data.message);
            }
          }
        }
      }
    } catch (err: any) {
      toast.error(err.message || 'AI generation failed.');
    } finally {
      setAiStreaming(false);
    }
  }

  async function handleAiCommit(draft: any) {
    setAiCommitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/ai/commit-syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: session ? `Bearer ${session.access_token}` : '' },
        body: JSON.stringify({ draft, childId: childId || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to save curriculum');
      toast.success('Curriculum saved!');
      setAiDraft(null);
      setAiBuildOpen(false);
      setAiSourceText('');
      await loadSubjects();
      refresh();
      if (json.subjectId) navigateHierarchy(json.subjectId, null, 'mine');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save curriculum');
    } finally {
      setAiCommitting(false);
    }
  }

  const subjectStats = useMemo(() => {
    const progressByTaskId = new Map(
      taskProgress
        .filter((p) => !childId || p.child_id === childId)
        .map((p) => [p.task_id, p]),
    );

    return [...mySubjects, ...librarySubjects].reduce<Record<string, { progress: number; topicsCount: number; tasksCount: number; scheduledCount: number; inProgressCount: number; backlogCount: number; masteredCount: number }>>((acc, subject) => {
      const loadedTopics = topicsBySubject[subject.id] ?? [];
      const topics = loadedTopics;
      const topicIds = new Set(topics.map((topic) => topic.id));
      const tasks = allMyTasks.filter((task) => topicIds.has(task.topic_id));
      let scheduledCount = 0;
      let inProgressCount = 0;
      let backlogCount = 0;
      let masteredCount = 0;

      tasks.forEach((task) => {
        const progress = progressByTaskId.get(task.id);
        const stage = progress?.learning_stage ?? 'Not_Started';
        if (progress?.is_scheduled_this_week) scheduledCount += 1;
        if (stage === 'Introduced' || stage === 'Practicing') inProgressCount += 1;
        if (stage === 'Not_Started' && !progress?.is_scheduled_this_week) backlogCount += 1;
        if (['Comfortable', 'Confident'].includes(stage)) masteredCount += 1;
      });

      acc[subject.id] = {
        progress: tasks.length > 0 ? Math.round((masteredCount / tasks.length) * 100) : 0,
        topicsCount: topics.length,
        tasksCount: tasks.length,
        scheduledCount,
        inProgressCount,
        backlogCount,
        masteredCount,
      };
      return acc;
    }, {});
  }, [allMyTasks, childId, librarySubjects, mySubjects, taskProgress, topicsBySubject]);

  const filteredSubjects = (tab === 'mine' ? mySubjects : librarySubjects).filter(
    (s) => !search.trim() || s.name.toLowerCase().includes(search.toLowerCase()),
  );
  const visibleTasks = topicTasksWithProgress.filter((task) => {
    const query = search.trim().toLowerCase();
    if (query && !`${task.name} ${task.description ?? ''} ${task.learning_objective ?? ''}`.toLowerCase().includes(query)) return false;
    const stage = task.progress?.learning_stage ?? 'Not_Started';
    if (statusFilter === 'scheduled') return Boolean(task.progress?.is_scheduled_this_week);
    if (statusFilter === 'in_progress') return stage === 'Introduced' || stage === 'Practicing';
    if (statusFilter === 'backlog') return stage === 'Not_Started';
    if (statusFilter === 'mastered') return stage === 'Comfortable' || stage === 'Confident';
    return true;
  });
  const taskSearchResults = initialView === 'tasks' && !selectedSubjectId
    ? allFilteredTasks.filter((task) => {
      if (search.trim() && !`${task.name} ${task.description ?? ''} ${task.learning_objective ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())) return false;
      const stage = task.progress?.learning_stage ?? 'Not_Started';
      if (statusFilter === 'scheduled') return Boolean(task.progress?.is_scheduled_this_week);
      if (statusFilter === 'in_progress') return stage === 'Introduced' || stage === 'Practicing';
      if (statusFilter === 'backlog') return stage === 'Not_Started';
      if (statusFilter === 'mastered') return stage === 'Comfortable' || stage === 'Confident';
      return true;
    })
    : [];
  const currentDetailTask = detailTask ? allFilteredTasks.find(task => task.id === detailTask.id) ?? detailTask : null;


  // Compute task counts per topic for topics grid
  const topicTaskCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const task of allMyTasks) {
      map[task.topic_id] = (map[task.topic_id] || 0) + 1;
    }
    return map;
  }, [allMyTasks]);

  const topicFlowStats = useMemo(() => {
    return allFilteredTasks.reduce<Record<string, { scheduled: number; inProgress: number; backlog: number; mastered: number }>>((acc, task) => {
      const stage = task.progress?.learning_stage ?? 'Not_Started';
      if (!acc[task.topic_id]) acc[task.topic_id] = { scheduled: 0, inProgress: 0, backlog: 0, mastered: 0 };
      if (task.progress?.is_scheduled_this_week) acc[task.topic_id].scheduled += 1;
      if (stage === 'Introduced' || stage === 'Practicing') acc[task.topic_id].inProgress += 1;
      if (stage === 'Not_Started' && !task.progress?.is_scheduled_this_week) acc[task.topic_id].backlog += 1;
      if (['Comfortable', 'Confident'].includes(stage)) acc[task.topic_id].mastered += 1;
      return acc;
    }, {});
  }, [allFilteredTasks]);

  // Helper: select a subject and auto-load its topics
  function handleSelectSubject(subjectId: string) {
    navigateHierarchy(subjectId, null);
    loadTopicsFor(subjectId, tab === 'library');
  }

  useEffect(() => {
    if (selectedSubjectId && !topicsBySubject[selectedSubjectId]) {
      void loadTopicsFor(selectedSubjectId, tab === 'library');
    }
  }, [selectedSubjectId, tab, childId, topicsBySubject]);

  // Determine current drill-down level
  const level: 1 | 2 | 3 = selectedTopicId ? 3 : selectedSubjectId ? 2 : 1;

  return (
    <div className="animate-fade-in min-w-0 min-h-full bg-[#f4f6f8] py-2 pb-8">
      <header className="mb-5 rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-800 p-5 text-white shadow-lg sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-200">Learning workspace</p><h1 className="mt-2 text-2xl font-bold sm:text-3xl">{initialView === 'tasks' && level === 1 ? 'Learning tasks' : 'Curriculum Builder'}</h1><p className="mt-2 max-w-xl text-sm text-violet-100">Review what is ready, find gaps, and plan the next learning step.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => setAiBuildOpen(true)} className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/20"><Wand2 size={16} /> Build with AI</button><button onClick={() => setSubjectModal({ open: true })} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-indigo-900 hover:bg-violet-50"><Plus size={16} /> Add subject</button></div></div>
        <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(180px,1fr)_2fr]"><label className="text-xs font-bold text-violet-100">Child<select aria-label="Select child" value={childId} onChange={(event) => { setSelectedChildId(event.target.value); setDetailTask(null); }} className="mt-1 block w-full rounded-xl border border-white/20 bg-white px-3 py-2.5 text-sm font-medium text-slate-900">{rawChildren.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}</select></label><label className="text-xs font-bold text-violet-100">Search<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={level === 1 && initialView !== 'tasks' ? 'Find a subject' : 'Find a task'} className="mt-1 block w-full rounded-xl border border-white/20 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-violet-300" /></label></div>
        {(level === 3 || initialView === 'tasks') && <div className="mt-4 flex flex-wrap items-center gap-2"><Filter size={15} className="text-violet-200" />{(['all', 'scheduled', 'in_progress', 'backlog', 'mastered'] as const).map(value => <button key={value} onClick={() => setStatusFilter(value)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${statusFilter === value ? 'bg-white text-indigo-950' : 'border border-white/20 text-white hover:bg-white/10'}`}>{value === 'all' ? 'All' : value === 'in_progress' ? 'In progress' : value[0].toUpperCase() + value.slice(1)}</button>)}</div>}
        {schedulingTopicId && <p role="status" className="mt-3 text-xs text-violet-100">Scheduling topic tasks…</p>}
      </header>
      {/* ═══════════════════════════════════════════════════════════
          BREADCRUMB NAVIGATION
         ═══════════════════════════════════════════════════════════ */}
      {level > 1 && (
        <nav className="flex items-center gap-1.5 text-sm mb-4 flex-wrap" aria-label="Breadcrumb">
          <button
            onClick={() => navigateHierarchy(null, null)}
            className="font-bold text-violet-600 transition-colors hover:text-violet-700"
          >
            All subjects
          </button>
          {selectedSubject && (
            <>
              <ChevronRight size={14} className="text-gray-300 flex-shrink-0" />
              <button
                onClick={() => navigateHierarchy(selectedSubjectId, null)}
                className={`font-bold transition-colors truncate max-w-[200px] ${level === 2 ? 'text-gray-900' : 'text-violet-600 hover:text-violet-700'}`}
              >
                {selectedSubject.name}
              </button>
            </>
          )}
          {selectedTopic && (
            <>
              <ChevronRight size={14} className="text-gray-300 flex-shrink-0" />
              <span className="font-bold text-gray-900 truncate max-w-[200px]">{selectedTopic.title}</span>
            </>
          )}
        </nav>
      )}

      {/* ═══════════════════════════════════════════════════════════
          LEVEL 1 — SUBJECTS GRID
         ═══════════════════════════════════════════════════════════ */}
      {level === 1 && initialView !== 'tasks' && (
        <div className="space-y-5">
          {/* Header bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Tab toggle */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
              <button onClick={() => navigateHierarchy(null, null, 'mine')} className={`px-3 min-h-11 rounded-lg text-xs font-bold transition-colors ${tab === 'mine' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>
                My Curriculum
              </button>
              <button onClick={() => navigateHierarchy(null, null, 'library')} className={`px-3 min-h-11 rounded-lg text-xs font-bold transition-colors ${tab === 'library' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>
                Browse Library
              </button>
            </div>
            {tab === 'mine' && (
              <button
                onClick={() => setSubjectModal({ open: true })}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-accent-pink to-accent-coral rounded-xl hover:opacity-90 transition-opacity shadow-sm"
              >
                <Plus size={14} /> Add Subject
              </button>
            )}
          </div>

          {/* Subject cards grid */}
          {subjectsLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {[...Array(6)].map((_, i) => <div key={i} className="h-48 bg-white rounded-2xl animate-pulse border border-gray-100" />)}
            </div>
          ) : filteredSubjects.length === 0 ? (
            search.trim() ? (
              <div className="text-center py-16">
                <p className="text-gray-400 text-sm">No subjects match &ldquo;{search}&rdquo;</p>
                <button onClick={() => setSearch('')} className="mt-2 text-violet-600 text-sm font-medium">Clear search</button>
              </div>
            ) : (
              <EmptyState
                icon={BookOpen}
                title={tab === 'mine' ? 'No subjects yet' : 'No unenrolled subjects found'}
                description={tab === 'mine' ? 'Add your first subject to start building the curriculum, or use AI to generate one.' : 'Everything matching this parent profile is already enrolled, or no library subjects match the current filters.'}
                actionLabel={tab === 'mine' ? 'Add Subject' : undefined}
                onAction={tab === 'mine' ? () => setSubjectModal({ open: true }) : undefined}
              />
            )
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSubjects.map((s) => {
                const isLibrary = tab === 'library';
                const stats = isLibrary
                  ? { progress: 0, topicsCount: librarySubjectCounts[s.id]?.topicsCount ?? 0, tasksCount: librarySubjectCounts[s.id]?.tasksCount ?? 0, scheduledCount: 0, inProgressCount: 0, backlogCount: 0, masteredCount: 0 }
                  : subjectStats[s.id] ?? { progress: 0, topicsCount: 0, tasksCount: 0, scheduledCount: 0, inProgressCount: 0, backlogCount: 0, masteredCount: 0 };
                return <article key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-violet-300 hover:shadow-md"><div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-xl">{subjectEmoji(s.name)}</div><div className="min-w-0 flex-1"><h3 className="text-lg font-bold text-slate-950">{s.name}</h3><p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-500">{s.description || 'Add a short subject description.'}</p></div></div><div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-slate-600"><span className="rounded-full bg-slate-100 px-2.5 py-1">{getSubjectPlacementLabel(s)}</span><span className="rounded-full bg-slate-100 px-2.5 py-1">{stats.topicsCount} topics</span><span className="rounded-full bg-slate-100 px-2.5 py-1">{stats.tasksCount} tasks</span>{s.estimated_weeks && <span className="rounded-full bg-slate-100 px-2.5 py-1">~{s.estimated_weeks} weeks</span>}</div>{!isLibrary && <div className="mt-4"><div className="flex justify-between text-xs font-semibold text-slate-600"><span>{stats.masteredCount} mastered · {stats.inProgressCount} active · {stats.scheduledCount} scheduled</span><span>{stats.progress}%</span></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-violet-500" style={{ width: `${stats.progress}%` }} /></div></div>}<div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4"><button onClick={() => handleSelectSubject(s.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">{isLibrary ? 'Explore topics' : stats.tasksCount === 0 ? 'Build this subject' : 'Review topics'} <ArrowUpRight size={13} /></button>{isLibrary ? <button onClick={() => handleEnroll(s as SubjectWithEnrollment)} className="rounded-lg border border-violet-200 px-3 py-2 text-xs font-bold text-violet-700">Enroll</button> : <button onClick={() => setSubjectModal({ open: true, editing: s })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600">Edit</button>}</div></article>;
              })}
            </div>
          )}
        </div>
      )}

      {level === 1 && initialView === 'tasks' && <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-bold text-slate-900">All tasks</h2><p className="text-sm text-slate-500">{taskSearchResults.length} tasks for {selectedChild?.name || 'this child'}</p></div><button onClick={() => router.push('/subjects')} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700">Browse subjects</button></div>{taskSearchResults.length ? <div className="grid gap-3 md:grid-cols-2">{taskSearchResults.map(task => <CurriculumTaskRow key={task.id} task={task} onOpen={() => setDetailTask(task)} onSchedule={!task.progress?.is_scheduled_this_week ? () => handleToggleSchedule(task) : undefined} />)}</div> : <EmptyState icon={Layers} title="No matching tasks" description="Try another search or browse a subject." />}</section>}

      {/* ═══════════════════════════════════════════════════════════
          LEVEL 2 — TOPICS GRID (subject selected)
         ═══════════════════════════════════════════════════════════ */}
      {level === 2 && selectedSubject && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-violet-100 bg-white p-5"><div className="flex items-start gap-3"><span className="text-2xl">{subjectEmoji(selectedSubject.name)}</span><div><h2 className="text-xl font-bold text-slate-900">{selectedSubject.name}</h2><p className="mt-1 text-sm text-slate-600">{selectedSubject.description || 'Add a description to explain what this subject covers.'}</p><p className="mt-2 text-xs font-semibold text-violet-700">{getSubjectPlacementLabel(selectedSubject)}{selectedSubject.estimated_weeks ? ` · About ${selectedSubject.estimated_weeks} weeks` : ''}</p></div></div></div>
          {/* Compact actions: breadcrumb carries subject context, keeping more topic cards above the fold. */}
          <div className="flex flex-wrap items-center justify-end gap-2">
              {tab === 'library' ? (
                <>
                  <button
                    onClick={() => setPickerSubjectId(selectedSubject.id)}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-accent-pink border border-accent-pink/30 rounded-xl hover:bg-accent-pink/5"
                  >
                    Pick individual topics
                  </button>
                  <button
                    onClick={() => handleEnroll(selectedSubject as SubjectWithEnrollment)}
                    disabled={(selectedSubject as SubjectWithEnrollment).isEnrolled}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-accent-pink to-accent-coral rounded-xl disabled:opacity-50"
                  >
                    {(selectedSubject as SubjectWithEnrollment).isEnrolled ? 'Already enrolled' : 'Enroll All Topics'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => handleGenerateForSubject(selectedSubject)}
                    disabled={aiGenerating === selectedSubject.id}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-accent-pink border border-accent-pink/30 rounded-xl hover:bg-accent-pink/5"
                  >
                    {aiGenerating === selectedSubject.id ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    Generate with AI
                  </button>
                  <button
                    onClick={() => setTopicModal({ open: true })}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-accent-pink to-accent-coral rounded-xl hover:opacity-90 shadow-sm"
                  >
                    <Plus size={14} /> Add Topic
                  </button>
                </>
              )}
          </div>

          {/* Topic cards grid */}
          {(topicsBySubject[selectedSubject.id] ?? []).length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No topics in this subject"
              description="Create topics to break this subject into manageable learning units, or generate them with AI."
              actionLabel={tab === 'mine' ? 'Add Topic' : undefined}
              onAction={tab === 'mine' ? () => setTopicModal({ open: true }) : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {(topicsBySubject[selectedSubject.id] ?? []).map((topic) => {
                const taskCount = tab === 'library' ? (libraryTopicTaskCounts[topic.id] ?? 0) : (topicTaskCounts[topic.id] || 0);
                return (
                  <HierarchicalCard
                    key={topic.id}
                    title={topic.title}
                    description={topic.description ?? undefined}
                    icon={<BookOpen size={18} />}
                    accent={cardAccent(topic.id || topic.title)}
                    badge={<div className="flex flex-wrap gap-1">
                      <span className="text-[10px] px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full font-bold">{normalizeDifficulty(topic.difficulty_level)}</span>
                      <span title={isTopicAppropriateForChild(topic, selectedChild).reason} className="text-[10px] px-2 py-0.5 bg-violet-50 text-violet-700 rounded-full font-bold">{getTopicPlacementLabel(topic)}</span>
                    </div>}
                    statusItems={tab === 'library' ? undefined : [
                      { label: 'Scheduled', value: topicFlowStats[topic.id]?.scheduled ?? 0, tone: 'scheduled', icon: <CalendarClock size={11} /> },
                      { label: 'Progress', value: topicFlowStats[topic.id]?.inProgress ?? 0, tone: 'inProgress', icon: <Clock3 size={11} /> },
                      { label: 'Backlog', value: topicFlowStats[topic.id]?.backlog ?? 0, tone: 'backlog', icon: <Archive size={11} /> },
                      { label: 'Mastered', value: topicFlowStats[topic.id]?.mastered ?? 0, tone: 'mastered', icon: <Trophy size={11} /> },
                    ]}
                    footerItems={[
                      { label: 'Tasks', value: taskCount, icon: <BarChart3 size={12} /> },
                    ]}
                    onSchedule={tab === 'mine' ? () => handleScheduleTopic(topic) : undefined}
                    onAssign={tab === 'library' && !libraryAssignedTopics[topic.id] ? () => handleAssignTopic(topic) : undefined}
                    assignLabel={libraryAssignedTopics[topic.id] ? 'Assigned' : 'Assign'}
                    onEdit={tab === 'mine' ? () => setTopicModal({ open: true, editing: topic }) : undefined}
                    onDelete={tab === 'mine' ? () => setConfirmDelete({ table: 'topics', id: topic.id, label: topic.title }) : undefined}
                    onClick={() => navigateHierarchy(selectedSubjectId, topic.id)}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
          LEVEL 3 — TASKS LIST (topic selected)
         ═══════════════════════════════════════════════════════════ */}
      {level === 3 && selectedSubject && selectedTopic && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-violet-100 bg-white p-5"><h2 className="text-xl font-bold text-slate-900">{selectedTopic.title}</h2><p className="mt-1 text-sm text-slate-600">{selectedTopic.description || 'Explore the tasks in this topic.'}</p><div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-slate-600"><span className="rounded-full bg-slate-100 px-3 py-1">{normalizeDifficulty(selectedTopic.difficulty_level)}</span>{selectedTopic.estimated_hours && <span className="rounded-full bg-slate-100 px-3 py-1">~{selectedTopic.estimated_hours} hours</span>}{selectedTopic.prerequisites?.length ? <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">Prerequisites: {selectedTopic.prerequisites.join(', ')}</span> : null}</div>{!!selectedTopic.learning_objectives?.length && <p className="mt-3 text-sm text-slate-700"><strong>Goals:</strong> {selectedTopic.learning_objectives.join(' · ')}</p>}</div>
          {/* Compact task actions only; breadcrumb already carries topic context. */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              onClick={() => handleGenerateForTopic(selectedTopic)}
              disabled={aiGenerating === selectedTopicId}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-accent-pink border border-accent-pink/30 rounded-xl hover:bg-accent-pink/5"
            >
              {aiGenerating === selectedTopicId ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              Generate Tasks
            </button>
            <button
              onClick={() => setTaskModal({ open: true })}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-accent-pink to-accent-coral rounded-xl hover:opacity-90 shadow-sm"
            >
              <Plus size={14} /> Add Task
            </button>
          </div>

          {/* Task content */}
          {/* ── Tree view: Task cards ─────────────────────────── */}
          {tasksLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(3)].map((_, i) => <div key={i} className="h-32 bg-white rounded-2xl animate-pulse border border-gray-100" />)}
            </div>
          ) : selectedTopicTasks.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No tasks yet"
              description="Add a task manually or generate them with AI."
              actionLabel="Add Task"
              onAction={() => setTaskModal({ open: true })}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleTasks.map((task) => <CurriculumTaskRow key={task.id} task={task} activityCount={activitiesMap[task.id]?.length ?? 0} onOpen={() => setDetailTask(task)} onAssign={tab === 'library' && !task.progress && assigningTaskId !== task.id ? () => handleAssignTask(task) : undefined} onSchedule={tab === 'mine' && !task.progress?.is_scheduled_this_week ? () => handleToggleSchedule(task) : undefined} />)}
              {visibleTasks.length === 0 && <p className="rounded-xl bg-white p-6 text-sm text-slate-500 md:col-span-2">No tasks match this search or filter.</p>}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
          MODALS (preserved from original)
         ═══════════════════════════════════════════════════════════ */}
      <CurriculumFormModal isOpen={subjectModal.open} onClose={() => setSubjectModal({ open: false })} title={subjectModal.editing ? 'Edit Subject' : 'Add Subject'} fields={SUBJECT_FIELDS} initialData={subjectModal.editing} onSubmit={handleSubjectSubmit} />
      <CurriculumFormModal isOpen={topicModal.open} onClose={() => setTopicModal({ open: false })} title={topicModal.editing ? 'Edit Topic' : 'Add Topic'} fields={TOPIC_FIELDS} initialData={topicModal.editing} onSubmit={handleTopicSubmit} />
      <CurriculumFormModal isOpen={taskModal.open} onClose={() => setTaskModal({ open: false })} title={taskModal.editing ? 'Edit Task' : 'Add Task'} fields={TASK_FIELDS} initialData={taskModal.editing} onSubmit={handleTaskSubmit} />
      {currentDetailTask && <TaskDetailPanel
        task={currentDetailTask}
        activities={activitiesMap[currentDetailTask.id] ?? []}
        onClose={() => setDetailTask(null)}
        onEdit={tab === 'mine' ? () => { setTaskModal({ open: true, editing: (selectedTopicTasks.find(task => task.id === currentDetailTask.id) ?? allMyTasks.find(task => task.id === currentDetailTask.id) ?? currentDetailTask as unknown as DbTask) }); setDetailTask(null); } : undefined}
        onOpenActivities={() => router.push(`/tasks/${currentDetailTask.id}/activities`)}
        onPractice={currentDetailTask.progress && tab === 'mine' ? () => handleMarkPracticed(currentDetailTask) : undefined}
        onStage={currentDetailTask.progress && tab === 'mine' ? stage => handleUpdateStage(currentDetailTask, stage) : undefined}
        onInterest={currentDetailTask.progress && tab === 'mine' ? level => handleUpdateInterest(currentDetailTask, level) : undefined}
        onSchedule={currentDetailTask.progress && tab === 'mine' ? () => handleToggleSchedule(currentDetailTask) : undefined}
        onStart={currentDetailTask.progress && tab === 'mine' ? () => handleStartAndOpen(currentDetailTask) : undefined}
        onArchive={tab === 'mine' ? () => { handleArchive(currentDetailTask.id); setDetailTask(null); } : undefined}
        onDelete={tab === 'mine' ? () => { setConfirmDelete({ table: 'tasks', id: currentDetailTask.id, label: currentDetailTask.name }); setDetailTask(null); } : undefined}
      />}
      <ConfirmModal isOpen={!!confirmDelete} onClose={() => setConfirmDelete(null)} onConfirm={handleConfirmDelete} title={`Delete ${confirmDelete?.label ?? ''}?`} message="This action cannot be undone." confirmLabel="Delete" danger />

      {pickerSubjectId && childId && (
        <TopicPickerDrawer subjectId={pickerSubjectId} childId={childId} onClose={() => setPickerSubjectId(null)} onEnrolled={() => { loadSubjects(); refresh(); }} />
      )}

      {/* ── Build with AI (new subject from a prompt) ──────────── */}
      {aiBuildOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6">
            {aiDraft ? (
              <SyllabusReviewPanel draft={aiDraft} saving={aiCommitting} onSave={handleAiCommit} onDiscard={() => setAiDraft(null)} />
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-gray-900 flex items-center gap-2"><Wand2 size={18} className="text-accent-pink" /> Build with AI</h2>
                  <button onClick={() => setAiBuildOpen(false)} className="p-2 text-gray-400 hover:text-gray-700"><X size={18} /></button>
                </div>
                <p className="text-sm text-gray-500">Describe the subject you want — a topic, a grade level, anything. AI will draft topics and tasks for you to review before saving.</p>
                <textarea
                  value={aiSourceText}
                  onChange={(e) => setAiSourceText(e.target.value)}
                  rows={5}
                  placeholder="e.g. Ancient Egypt for a 9-year-old — pyramids, hieroglyphs, daily life…"
                  className="w-full px-4 py-3 text-sm bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-accent-pink resize-none"
                />
                {aiStreaming && <p className="text-xs text-gray-400">{aiMessage || 'Generating…'}</p>}
                <button
                  onClick={handleAiBuild}
                  disabled={aiStreaming || !aiSourceText.trim()}
                  className="w-full py-3 bg-gradient-to-r from-accent-pink to-accent-coral text-white text-sm font-bold rounded-2xl disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {aiStreaming ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
                  {aiStreaming ? 'Generating…' : 'Generate'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
