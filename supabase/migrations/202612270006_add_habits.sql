-- Additive habit tracking. Existing goals, progress entries, and account data are untouched.
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  weekdays smallint[] not null default array[0,1,2,3,4,5,6]::smallint[]
    check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(weekdays) > 0),
  start_time time not null,
  end_time time not null,
  start_date date not null default current_date,
  end_date date,
  color text not null default '#6258E8',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habits_time_range check (end_time > start_time),
  constraint habits_date_range check (end_date is null or end_date >= start_date)
);
create index habits_user_active_idx on public.habits(user_id, is_active, start_date);
create table public.habit_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  completed_date date not null,
  completed_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  unique (habit_id, completed_date)
);
create index habit_completions_user_date_idx on public.habit_completions(user_id, completed_date desc);
alter table public.habits enable row level security;
alter table public.habit_completions enable row level security;
revoke all on public.habits, public.habit_completions from anon;
grant select, insert, update, delete on public.habits, public.habit_completions to authenticated;
create policy "habit owners manage their habits" on public.habits for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "habit owners manage their completions" on public.habit_completions for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create trigger habits_updated_at before update on public.habits
for each row execute function public.set_updated_at();