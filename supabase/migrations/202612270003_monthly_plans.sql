-- Independent month-by-month planning. A single goal may have a different
-- schedule, target and date range in every month without changing prior months.
create type public.monthly_plan_status as enum ('active', 'paused', 'completed', 'archived');

create table public.monthly_goal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null,
  year smallint not null check (year between 1970 and 9999),
  month smallint not null check (month between 1 and 12),
  title text not null check (char_length(trim(title)) between 1 and 140),
  start_date date not null,
  end_date date not null,
  weekdays smallint[] not null default '{}', -- [] = every day; 0=Sun ... 6=Sat
  target_total numeric(20,4) check (target_total is null or target_total >= 0),
  target_per_session numeric(20,4) check (target_per_session is null or target_per_session >= 0),
  status public.monthly_plan_status not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint monthly_plan_date_range check (end_date >= start_date),
  constraint monthly_plan_dates_match_month check (
    extract(year from start_date) = year and extract(month from start_date) = month and
    extract(year from end_date) = year and extract(month from end_date) = month
  ),
  constraint monthly_plan_weekdays_valid check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  constraint monthly_plan_goal_owner_fk foreign key (goal_id, user_id)
    references public.goals(id, user_id) on delete cascade,
  unique (goal_id, year, month),
  unique (id, user_id)
);

create index monthly_goal_plans_user_month_idx on public.monthly_goal_plans(user_id, year, month, status);

create table public.monthly_plan_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null,
  monthly_plan_id uuid not null,
  due_date date not null,
  planned_value numeric(20,4),
  actual_value numeric(20,4) not null default 0 check (actual_value >= 0),
  note text,
  status public.occurrence_status not null default 'pending',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint monthly_occurrence_goal_owner_fk foreign key (goal_id, user_id)
    references public.goals(id, user_id) on delete cascade,
  constraint monthly_occurrence_plan_owner_fk foreign key (monthly_plan_id, user_id)
    references public.monthly_goal_plans(id, user_id) on delete cascade,
  unique (monthly_plan_id, due_date)
);
create index monthly_plan_occurrences_user_date_idx on public.monthly_plan_occurrences(user_id, due_date, status);

create trigger monthly_goal_plans_updated_at before update on public.monthly_goal_plans
  for each row execute function public.set_updated_at();

alter table public.monthly_goal_plans enable row level security;
alter table public.monthly_plan_occurrences enable row level security;
create policy "monthly plans owner access" on public.monthly_goal_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "monthly plan occurrences owner access" on public.monthly_plan_occurrences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- Regenerate only pending monthly sessions. Completed/missed records are retained
-- so changing a future plan cannot rewrite historical performance.
create or replace function public.sync_monthly_plan_occurrences(p_plan_id uuid)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  p public.monthly_goal_plans%rowtype;
  inserted_count integer := 0;
  v_timezone text;
  v_today date;
begin
  select * into p
  from public.monthly_goal_plans
  where id = p_plan_id and user_id = auth.uid()
  for update;
  if not found then
    raise exception 'Monthly plan not found or access denied';
  end if;

  select coalesce(nullif(timezone, ''), 'Africa/Lagos')
    into v_timezone
    from public.profiles
    where id = auth.uid();
  v_timezone := coalesce(v_timezone, 'Africa/Lagos');
  v_today := (now() at time zone v_timezone)::date;

  -- Preserve past sessions by marking uncompleted ones missed. Only future/today
  -- pending rows are regenerated when the user edits the plan.
  update public.monthly_plan_occurrences
  set status = 'missed'
  where monthly_plan_id = p.id and user_id = auth.uid()
    and status = 'pending' and due_date < v_today;

  delete from public.monthly_plan_occurrences
  where monthly_plan_id = p.id and user_id = auth.uid()
    and status in ('pending', 'rescheduled') and due_date >= v_today;

  with all_days as (
    select d::date as due_date
    from generate_series(p.start_date::timestamp, p.end_date::timestamp, interval '1 day') as d
  ), selected_days as (
    select due_date from all_days
    where cardinality(p.weekdays) = 0
       or extract(dow from due_date)::integer = any(p.weekdays)
  ), counted as (
    select due_date, count(*) over () as session_count from selected_days
  )
  insert into public.monthly_plan_occurrences
    (user_id, goal_id, monthly_plan_id, due_date, planned_value)
  select p.user_id, p.goal_id, p.id, due_date,
    coalesce(p.target_per_session,
      case when p.target_total is not null and session_count > 0
        then p.target_total / session_count else 1 end)
  from counted
  on conflict (monthly_plan_id, due_date) do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

grant execute on function public.sync_monthly_plan_occurrences(uuid) to authenticated;
