# UnBoxed Learning Project Document

## 1. Project Overview

UnBoxed Learning is a parent-focused homeschool curriculum and learning-progress management platform. It helps parents create or discover curriculum content, organize learning into subjects and topics, schedule tasks, record daily progress, and review long-term development.

The primary product experience is designed for a parent or administrator managing one or more children. A `child_id` is used internally to keep curriculum, progress, notes, schedules, and reports separate for each learner.

The main learning hierarchy is:

```text
Family
  -> Child
    -> Subject
      -> Topic
        -> Task
          -> Activity
```

The parent can work from three connected areas:

```text
Curriculum Builder -> create, assign, edit, and schedule learning
Week Plan          -> organize weekly sessions
Dashboard          -> complete daily work and update progress
```

## 2. Product Goals

- Give parents one clear place to manage learning for each child.
- Make curriculum creation practical for both manual and AI-assisted workflows.
- Keep scheduling separate from learning mastery so a completed session does not automatically mean mastery.
- Capture useful evidence over time through practice counts, learning stages, and parent observations.
- Provide a calm, responsive experience that works on desktop and mobile devices.
- Reduce planning effort with AI while keeping the parent in control of final decisions.

## 3. Main Features

### 3.1 Authentication and onboarding

- Email/password registration and login.
- Google OAuth callback support.
- Password reset flow.
- Account approval flow for managed accounts.
- Parent onboarding wizard.
- Family creation and joining through invite codes.
- Optional co-parent invitations.
- Child profile creation with grade level, date of birth, interests, and learning style.
- Middleware-based access control for authenticated, approved, onboarded, parent, and admin routes.

### 3.2 Parent dashboard

The dashboard is the parent’s daily command center.

- Selected child context.
- Today’s scheduled learning sessions.
- Needs-attention tasks such as overdue or due-today work.
- Curriculum gap indicators.
- Overall progress and consistency summaries.
- Average interest and mastery information.
- Per-subject progress bars.
- Recent task activity.
- Quick actions for marking practice and reviewing task details.

### 3.3 Curriculum Builder

Curriculum Builder is the main content-management workflow:

`My Curriculum -> Subject -> Topic -> Task -> Activities`

Parents can:

- View enrolled subjects.
- Browse library subjects that are not yet assigned.
- Add and edit subjects, topics, tasks, and activities.
- Generate topics or tasks with AI.
- Review AI-generated content before saving it.
- Assign a full subject, one topic, or an individual task from the library.
- Schedule eligible tasks for the current week.
- Archive and restore tasks.
- Open task details and manage learning content.
- Preview activities directly inside expandable task cards.
- Add dated parent observations to active tasks.

Library content is enrollment-focused and read-only for progress management. Scheduling, practice, stage changes, and mastery updates belong in My Curriculum, Dashboard, or Week Plan after assignment.

### 3.4 Browse Library and assignment

The library lets a parent discover reusable curriculum content without mixing it with already enrolled content.

- Show subjects that are not assigned to the current family/child.
- Preview subject descriptions, topic counts, task counts, difficulty, age range, and estimated scope.
- Preview topics and their task counts.
- Assign an entire subject.
- Assign a topic while preserving the parent subject context.
- Assign an individual task while creating the required subject and topic context.
- Show immediate `Assigned` or `In My Curriculum` feedback.
- Keep library task cards free from schedule, progress, stage, and mastery controls.

### 3.5 Task progress management

Each assigned task has progress scoped to a child.

Learning stages include:

- `Not_Started`
- `Introduced`
- `Practicing`
- `Needs_Practice`
- `Comfortable`
- `Confident`

Task progress includes:

- Learned count and target count.
- Practice history.
- Interest level.
- Last practiced timestamp.
- Next due date.
- Repeat interval.
- Scheduled-this-week state.
- Parent notes summary compatibility for older data.

The UI keeps learning stage and session state independent:

| State | Meaning |
| --- | --- |
| Learning stage | The child’s current level of understanding or mastery. |
| Session state | What happened to a particular planned learning session. |

### 3.6 Week Plan and daily sessions

Week Plan organizes scheduled tasks across dates and supports daily execution.

- Monday-to-Friday planning view.
- Generate or regenerate a weekly plan.
- Choose tasks manually.
- Schedule tasks for specific days.
- Start a planned session.
- Mark a session completed.
- Skip or plan a session again.
- Keep session completion separate from mastery or practice count.
- Show learning stage and progress alongside session status.
- Group active sessions before completed or skipped sessions.

Session statuses are:

- `planned`
- `in_progress`
- `completed`
- `skipped`

### 3.7 Parent notes and observation history

Parents can record findings directly on an active task card.

- Notes are stored as dated observations instead of overwriting one text field.
- Observations are scoped by `child_id` and `task_id`.
- The current learning stage and interest level are copied into the observation for historical context.
- The latest two or three observations can be shown inline in the expandable task area.
- Notes are available in Curriculum, Dashboard, and Week Plan for assigned tasks.
- Library preview cards do not show notes because those tasks are not assigned yet.
- Notes are evidence for later reporting and AI analysis; they do not automatically change progress.

### 3.8 Learning roadmap and development views

- Skill roadmap with completed, current, next, and locked skills.
- Recommended next skills based on prerequisites.
- Practice count and mastery timeline signals.
- Whole-child development overview across development domains.
- Skill-gap and mastery visualizations.
- Support for a skill graph layered on top of the subject/topic/task structure.

### 3.9 Reports and analytics

Parent-facing reporting includes:

- Learning-stage distribution.
- Subject mastery.
- Subject engagement.
- Weekly workload.
- Interest versus difficulty.
- Task bottlenecks.
- Consistency heatmap.
- Skill-gap radar.
- Activity and progress summaries.
- Optional natural-language report narration.

### 3.10 Notifications and automation

- Daily agenda email and push notification.
- Evening progress summary.
- Weekly progress report.
- Weekly plan notification.
- Adaptive review sweep for spaced practice.
- Email delivery logging.
- Web Push subscription management.
- Cron-driven server jobs deployed with the application.

### 3.11 Offline and installable app support

- Progressive Web App install flow.
- Service worker registration.
- IndexedDB caching for previously visited data.
- Offline mutation queue for actions such as marking practice.
- Automatic synchronization when connectivity returns.
- Online/offline status awareness.
- New-version refresh prompt.

### 3.12 Video Library administration

The app also contains an admin video-library area for managing learning media.

- Manage categories.
- Manage approved YouTube videos.
- Extract YouTube IDs from pasted URLs.
- Maintain thumbnails, duration, approval, and active state.
- Manage playlists and playlist-video ordering.
- Maintain the Today's Learning collection.

## 4. AI Use Cases

### 4.1 AI curriculum generation

Parents can describe a subject or learning goal in natural language and receive a draft curriculum containing topics, tasks, activities, objectives, and supporting details.

Supported workflow:

1. Parent enters a prompt or provides source material.
2. AI extracts or generates structured curriculum content.
3. The parent reviews the generated result.
4. The parent edits or removes content as needed.
5. The parent explicitly commits the approved result.

The review-before-save design prevents AI output from silently changing the curriculum.

### 4.2 Source extraction

The AI can extract curriculum structure from source material such as uploaded documents, images, or text input. This supports creating a subject from existing educational material instead of entering every topic manually.

### 4.3 Topic and task generation

AI routes generate topics and tasks using the parent’s subject context, age range, interests, learning style, and existing curriculum information. Generated content can be reviewed before it is persisted.

### 4.4 Weekly planning assistant

The weekly planner uses a candidate pool of skills and learning signals to rank and arrange sessions.

- Considers urgency and due dates.
- Balances subjects across the week.
- Uses interest and prior progress signals.
- Produces a preview before saving when requested.
- Falls back to deterministic scheduling rules if AI is unavailable.
- Does not invent content outside the available candidate pool.

### 4.5 Parent chat assistant

The chat assistant can work with curriculum context and use tools to:

- Search curriculum by meaning.
- Find due or overdue tasks.
- Read task progress.
- Read family and child context.
- Remember useful family preferences.
- Update a task’s learning stage when explicitly requested.
- Chain read and write tools in one conversation.

The assistant is designed to help parents operate the app through natural language while preserving child selection and authorization boundaries.

### 4.6 Semantic curriculum search and de-duplication

Gemini embeddings and Supabase `pgvector` support semantic matching for:

- Similar tasks.
- Similar topics.
- Similar skills.
- User memories.

This can reduce duplicate content during AI generation and make meaning-based curriculum search possible.

### 4.7 Stage and pacing suggestions

An advisory AI feature can review practice count, interest, last practice date, and current stage to suggest:

- Advancing to the next stage.
- Holding the current stage.
- Adding more practice.
- Adjusting repeat pacing.

The suggestion is not an automatic mutation. The parent reviews it and chooses whether to apply and save the change.

### 4.8 Standards coverage and assessment support

- AI-assisted standards coverage analysis for a selected framework, grade, and subject.
- AI grading support for submitted work.
- Suggested learning stage after an assessment.
- Parent-controlled confirmation before progress is changed.

### 4.9 Report narration and family insight

AI can turn structured progress data into readable weekly or evening summaries. The factual report remains available even when narration fails.

### 4.10 AI observability and safety

AI requests are tracked by operation, model, token usage, latency, status, and errors.

- AI keys remain server-only.
- API routes authenticate the user before processing requests.
- Rate and usage tracking are stored in `ai_usage`.
- AI failures fall back to a working non-AI path where possible.
- Generated curriculum requires parent review before persistence.

## 5. Technology Stack

### Frontend and application framework

- Next.js 15 with App Router.
- React 18.
- TypeScript with strict type checking.
- Tailwind CSS for styling and responsive layouts.
- Framer Motion for page transitions, expandable details, and restrained interaction animation.
- Lucide React for interface icons.
- Recharts for progress and analytics visualizations.
- React Markdown and remark-gfm for formatted AI responses and content.

### Backend and data

- Supabase Postgres as the primary database.
- Supabase Auth for account and session management.
- Supabase Row Level Security for parent/family/child data boundaries.
- Supabase RPC functions for transactional operations, semantic matching, roadmap calculations, and recommendations.
- `pgvector` for embedding storage and cosine-similarity search.
- Supabase Storage and signed access patterns where media storage is required.

### AI and server logic

- Google Gemini through `@google/genai` is the active AI provider.
- Server-only AI gateway and prompt modules.
- Structured JSON generation for curriculum and planning features.
- Tool-calling agents for chat and weekly planning.
- Zod for request and structured-output validation.
- OpenAI is present as a legacy dependency, but Gemini is the preferred provider in the current architecture.

### State, caching, and offline support

- Zustand for client-side settings and UI state.
- IndexedDB through `idb` for offline cache and mutation queues.
- Shared cache invalidation after curriculum and progress mutations.
- Online/offline hooks and background synchronization.
- Custom service worker and Web Push integration.

### Server operations and delivery

- Next.js Route Handlers for task, family, sync, AI, push, and planner APIs.
- Vercel deployment target.
- Vercel cron jobs for daily agenda, evening reports, weekly planning, weekly reports, and adaptive review.
- Nodemailer for email delivery.
- Web Push with VAPID keys for browser notifications.
- Pino for server logging.

### Testing and quality

- Vitest for unit and service tests.
- Testing Library with jsdom for component behavior.
- TypeScript type checking.
- ESLint with the project’s Next.js configuration.
- Test coverage for scheduling, task actions, observations, chat behavior, utilities, and planner behavior.

## 6. Core Data Model

The main relational model is:

```text
profiles
  -> children
    -> subjects
      -> topics
        -> tasks
          -> activities
          -> task_progress
          -> task_observations

children
  -> lesson_plans
    -> scheduled_sessions

subjects/topics/tasks
  -> embeddings for semantic search

topics/tasks
  -> skills
    -> learning_objectives
    -> skill_prerequisites
    -> skill_progress
```

Important data boundaries:

- Curriculum ownership is scoped through the parent, family, and child relationships.
- `task_progress` is unique per child and task.
- `task_observations` is historical and unique by observation row, not by task.
- `scheduled_sessions` stores a dated session separately from learning mastery.
- RLS policies protect parent and family access in Supabase.

## 7. Typical Parent Workflow

### Build and assign

1. Open Curriculum Builder.
2. Create a subject manually or generate a draft with AI.
3. Review topics, tasks, and activities.
4. Browse the shared library when existing content is more useful.
5. Assign a subject, topic, or task.
6. Confirm the item appears in My Curriculum.

### Plan the week

1. Open Week Plan.
2. Preview or generate a weekly plan.
3. Choose or adjust tasks for specific days.
4. Start a planned session when learning begins.
5. Complete, skip, or plan the session again.

### Record learning evidence

1. Update learning stage after observing the child.
2. Mark practice when a learning attempt occurs.
3. Add a parent note such as a finding, difficulty, interest signal, or breakthrough.
4. Review progress and observations in reports over time.

## 8. Design and UX Direction

- Parent workflows should be operational, calm, and easy to scan.
- Curriculum cards use color to distinguish subjects and states without overwhelming the parent.
- Library cards emphasize preview and assignment, not progress controls.
- Dashboard and Week Plan reuse the Curriculum task-card structure so the same task behaves consistently everywhere.
- Mobile layouts collapse multi-column views into a clear single-level flow.
- Buttons provide visible loading and success states.
- Expandable task details reveal activities, objectives, materials, parent guidance, and observations without forcing navigation.
- Motion is short and purposeful, with reduced-motion support preserved.

## 9. Current Architecture Notes

- The app is in a Next.js migration from an older React/Vite structure; active route ownership is in `app/`, while reusable UI and services remain in `src/`.
- Server-only AI logic lives in `server/ai/` and should not be imported into client components.
- Database changes are additive SQL migrations in `supabase/`.
- Normal user requests use the RLS-enforced Supabase server client.
- Service-role access is reserved for trusted server jobs such as cron and administrative operations.
- AI and scheduling features are designed to degrade gracefully when an external model or service is unavailable.

## 10. Future Opportunities

- Add richer observation analysis across repeated parent notes.
- Build AI summaries that cite the exact observations and dates used.
- Add calendar integrations for scheduled sessions.
- Improve bulk assignment and multi-child planning workflows.
- Add task-level reminders and overdue recovery suggestions.
- Consolidate remaining legacy navigation and views after the Next.js migration is complete.
- Add end-to-end browser tests for parent flows across Curriculum Builder, Week Plan, Dashboard, and library assignment.

