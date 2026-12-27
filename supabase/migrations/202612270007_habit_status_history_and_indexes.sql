-- Add explicit outcomes for each scheduled habit day.
-- Existing check-ins remain completed through the default value.
alter table public.habit_completions
  add column status text not null default 'completed'
  check (status in ('completed', 'missed', 'skipped'));

create index habit_completions_habit_date_idx
  on public.habit_completions(habit_id, completed_date desc);

create index habits_user_status_idx
  on public.habits(user_id, is_active, created_at desc);
