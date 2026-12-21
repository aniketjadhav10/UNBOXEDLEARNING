-- ============================================================
-- add_daily_learning_log.sql
-- Parent-facing daily learning log. Keeps daily evidence separate from the
-- current task_progress snapshot while linking scheduled and unscheduled work.
-- ============================================================
begin;

create table if not exists public.daily_learning_logs (
  id           uuid primary key default gen_random_uuid(),
  child_id     uuid not null references public.children(id) on delete cascade,
  log_date     date not null,
  mood         smallint check (mood between 1 and 5),
  focus        smallint check (focus between 1 and 5),
  parent_note  text,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (child_id, log_date)
);

create table if not exists public.daily_learning_log_items (
  id                    uuid primary key default gen_random_uuid(),
  daily_log_id          uuid not null references public.daily_learning_logs(id) on delete cascade,
  child_id              uuid not null references public.children(id) on delete cascade,
  session_id            uuid references public.scheduled_sessions(id) on delete set null,
  task_id               uuid references public.tasks(id) on delete set null,
  custom_title          text,
  status                text not null default 'planned'
                        check (status in ('planned', 'in_progress', 'completed', 'skipped')),
  outcome               text
                        check (outcome in ('understood', 'practicing', 'needs_help')),
  duration_minutes      integer check (duration_minutes is null or duration_minutes between 1 and 1440),
  interest_level        smallint check (interest_level is null or interest_level between 1 and 5),
  note                  text,
  progress_applied_at   timestamptz,
  created_by            uuid references public.profiles(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (task_id is not null or custom_title is not null)
);

create unique index if not exists daily_log_items_session_idx
  on public.daily_learning_log_items(daily_log_id, session_id)
  where session_id is not null;
create index if not exists daily_logs_child_date_idx
  on public.daily_learning_logs(child_id, log_date desc);
create index if not exists daily_log_items_log_idx
  on public.daily_learning_log_items(daily_log_id);
create index if not exists daily_log_items_child_idx
  on public.daily_learning_log_items(child_id, created_at desc);

drop trigger if exists set_daily_learning_logs_updated_at on public.daily_learning_logs;
create trigger set_daily_learning_logs_updated_at
  before update on public.daily_learning_logs
  for each row execute function public.set_updated_at();

drop trigger if exists set_daily_learning_log_items_updated_at on public.daily_learning_log_items;
create trigger set_daily_learning_log_items_updated_at
  before update on public.daily_learning_log_items
  for each row execute function public.set_updated_at();

alter table public.daily_learning_logs enable row level security;
alter table public.daily_learning_log_items enable row level security;

drop policy if exists "Family members manage daily learning logs" on public.daily_learning_logs;
create policy "Family members manage daily learning logs"
on public.daily_learning_logs for all
using (
  exists (
    select 1 from public.children c
    where c.id = daily_learning_logs.child_id
      and (c.user_id = (select auth.uid()) or c.family_id = (select user_family_id()))
  )
)
with check (
  exists (
    select 1 from public.children c
    where c.id = daily_learning_logs.child_id
      and (c.user_id = (select auth.uid()) or c.family_id = (select user_family_id()))
  )
);

drop policy if exists "Family members manage daily learning log items" on public.daily_learning_log_items;
create policy "Family members manage daily learning log items"
on public.daily_learning_log_items for all
using (
  exists (
    select 1 from public.children c
    where c.id = daily_learning_log_items.child_id
      and (c.user_id = (select auth.uid()) or c.family_id = (select user_family_id()))
  )
)
with check (
  exists (
    select 1 from public.children c
    where c.id = daily_learning_log_items.child_id
      and (c.user_id = (select auth.uid()) or c.family_id = (select user_family_id()))
  )
);

commit;
