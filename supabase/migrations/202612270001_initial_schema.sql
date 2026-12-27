-- Goal OS initial schema. Apply with: supabase db push
create extension if not exists pgcrypto;

create type public.goal_status as enum ('active', 'paused', 'completed', 'archived');
create type public.goal_kind as enum ('numeric', 'boolean', 'milestone');
create type public.recurrence_frequency as enum ('daily', 'weekly', 'monthly', 'yearly');
create type public.occurrence_status as enum ('pending', 'completed', 'skipped', 'missed', 'rescheduled');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'Africa/Lagos',
  currency_code char(3) not null default 'NGN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_goal_id uuid references public.goals(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text,
  category text not null default 'personal',
  kind public.goal_kind not null default 'numeric',
  unit text not null default 'units',
  target_value numeric(20,4) not null default 1 check (target_value > 0),
  starting_value numeric(20,4) not null default 0 check (starting_value >= 0),
  status public.goal_status not null default 'active',
  priority smallint not null default 2 check (priority between 1 and 3),
  start_date date not null default current_date,
  due_date date,
  color text not null default '#6258E8',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint goals_due_after_start check (due_date is null or due_date >= start_date),
  constraint goals_not_own_parent check (parent_goal_id is null or parent_goal_id <> id)
);
create index goals_user_status_idx on public.goals(user_id, status, due_date);
create index goals_parent_idx on public.goals(parent_goal_id);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  target_value numeric(20,4),
  due_date date,
  position integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index milestones_goal_idx on public.milestones(goal_id, position);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text,
  status public.goal_status not null default 'active',
  start_date date,
  due_date date,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete cascade,
  milestone_id uuid references public.milestones(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  notes text,
  due_at timestamptz,
  completed_at timestamptz,
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes > 0),
  created_at timestamptz not null default now()
);
create index tasks_user_due_idx on public.tasks(user_id, due_at) where completed_at is null;

create table public.recurrence_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  frequency public.recurrence_frequency not null,
  interval integer not null default 1 check (interval > 0),
  weekdays smallint[] not null default '{}',
  start_date date not null,
  end_date date,
  target_per_occurrence numeric(20,4),
  redistribution_policy text not null default 'show_deficit' check (redistribution_policy in ('redistribute', 'show_deficit')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurrence_end_after_start check (end_date is null or end_date >= start_date),
  constraint recurrence_weekdays_valid check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);
create index recurrence_goal_active_idx on public.recurrence_rules(goal_id, is_active);

create table public.scheduled_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  recurrence_rule_id uuid references public.recurrence_rules(id) on delete set null,
  due_at timestamptz not null,
  planned_value numeric(20,4),
  status public.occurrence_status not null default 'pending',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (recurrence_rule_id, due_at)
);
create index occurrences_user_due_idx on public.scheduled_occurrences(user_id, due_at, status);

create table public.progress_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  occurrence_id uuid references public.scheduled_occurrences(id) on delete set null,
  value numeric(20,4) not null check (value >= 0),
  note text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index progress_goal_time_idx on public.progress_entries(goal_id, occurred_at desc);

create table public.goal_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  snapshot_date date not null,
  actual_value numeric(20,4) not null default 0,
  target_value numeric(20,4) not null,
  created_at timestamptz not null default now(),
  unique(goal_id, snapshot_date)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_type text not null check (period_type in ('weekly', 'monthly')),
  period_start date not null,
  period_end date not null,
  wins text,
  blockers text,
  next_actions text,
  created_at timestamptz not null default now(),
  unique(user_id, period_type, period_start),
  check (period_end >= period_start)
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index activity_user_time_idx on public.activity_logs(user_id, created_at desc);

-- Keep updated_at consistent for mutable records.
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger goals_updated_at before update on public.goals for each row execute function public.set_updated_at();
create trigger recurrence_rules_updated_at before update on public.recurrence_rules for each row execute function public.set_updated_at();

-- Create a profile for every new auth user.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email));
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- RLS: every row is private to its owner.
alter table public.profiles enable row level security;
alter table public.goals enable row level security;
alter table public.milestones enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.recurrence_rules enable row level security;
alter table public.scheduled_occurrences enable row level security;
alter table public.progress_entries enable row level security;
alter table public.goal_snapshots enable row level security;
alter table public.reviews enable row level security;
alter table public.activity_logs enable row level security;

create policy "profile owner access" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "goals owner access" on public.goals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "milestones owner access" on public.milestones for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "projects owner access" on public.projects for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "tasks owner access" on public.tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "recurrence owner access" on public.recurrence_rules for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "occurrences owner access" on public.scheduled_occurrences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "progress owner access" on public.progress_entries for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "snapshots owner access" on public.goal_snapshots for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "reviews owner access" on public.reviews for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "activity owner access" on public.activity_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
