-- add_task_observations.sql
-- Dated parent observations for per-child task progress analysis.

create table if not exists public.task_observations (
  id uuid primary key default uuid_generate_v4(),
  child_id uuid not null references public.children(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  note text not null,
  learning_stage text null,
  interest_level integer null,
  created_by uuid null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists task_observations_child_task_created_idx
  on public.task_observations(child_id, task_id, created_at desc);

create index if not exists task_observations_created_by_idx
  on public.task_observations(created_by);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_task_observations_updated_at on public.task_observations;
create trigger set_task_observations_updated_at before update on public.task_observations for each row execute procedure public.set_updated_at();

alter table public.task_observations enable row level security;

drop policy if exists "Family members manage task observations for children" on public.task_observations;
create policy "Family members manage task observations for children"
on public.task_observations for all
using (
  exists (
    select 1
    from public.children
    where children.id = task_observations.child_id
      and (children.user_id = (select auth.uid()) or children.family_id = (select user_family_id()))
  )
)
with check (
  exists (
    select 1
    from public.children
    where children.id = task_observations.child_id
      and (children.user_id = (select auth.uid()) or children.family_id = (select user_family_id()))
  )
);
