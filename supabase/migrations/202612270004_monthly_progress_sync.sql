-- Keep month-plan session scores and the canonical goal progress history in sync.
-- This means score edits on the monthly planner also update goal totals/charts,
-- while edits/deletions from a goal's progress history flow back to the session.

alter table public.progress_entries
  add column monthly_plan_occurrence_id uuid;

alter table public.progress_entries
  add constraint progress_monthly_occurrence_fk
  foreign key (monthly_plan_occurrence_id)
  references public.monthly_plan_occurrences(id)
  on delete set null;

alter table public.progress_entries
  add constraint progress_one_occurrence_link
  check (num_nonnulls(occurrence_id, monthly_plan_occurrence_id) <= 1);

alter table public.progress_entries
  add constraint progress_monthly_occurrence_unique
  unique (monthly_plan_occurrence_id);

create index progress_monthly_occurrence_idx
  on public.progress_entries(monthly_plan_occurrence_id)
  where monthly_plan_occurrence_id is not null;

create or replace function public.sync_monthly_occurrence_to_progress()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_timezone text;
  v_occurred_at timestamptz;
begin
  if new.actual_value > 0 then
    select coalesce(nullif(timezone, ''), 'Africa/Lagos')
      into v_timezone
      from public.profiles
      where id = new.user_id;
    v_timezone := coalesce(v_timezone, 'Africa/Lagos');
    v_occurred_at := new.due_date::timestamp at time zone v_timezone;

    insert into public.progress_entries
      (user_id, goal_id, monthly_plan_occurrence_id, value, note, occurred_at)
    values
      (new.user_id, new.goal_id, new.id, new.actual_value, new.note, v_occurred_at)
    on conflict (monthly_plan_occurrence_id) do update
      set user_id = excluded.user_id,
          goal_id = excluded.goal_id,
          value = excluded.value,
          note = excluded.note,
          occurred_at = excluded.occurred_at
      where progress_entries.user_id is distinct from excluded.user_id
         or progress_entries.goal_id is distinct from excluded.goal_id
         or progress_entries.value is distinct from excluded.value
         or progress_entries.note is distinct from excluded.note
         or progress_entries.occurred_at is distinct from excluded.occurred_at;
  else
    delete from public.progress_entries
    where monthly_plan_occurrence_id = new.id;
  end if;

  return new;
end;
$$;

create trigger monthly_occurrence_progress_sync
  after insert or update of actual_value, note, due_date
  on public.monthly_plan_occurrences
  for each row execute function public.sync_monthly_occurrence_to_progress();

create or replace function public.sync_progress_to_monthly_occurrence()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if old.monthly_plan_occurrence_id is not null then
      update public.monthly_plan_occurrences
      set actual_value = 0,
          note = null,
          status = 'pending',
          completed_at = null
      where id = old.monthly_plan_occurrence_id
        and user_id = old.user_id
        and (actual_value is distinct from 0 or note is not null or status <> 'pending' or completed_at is not null);
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE'
     and old.monthly_plan_occurrence_id is not null
     and old.monthly_plan_occurrence_id is distinct from new.monthly_plan_occurrence_id then
    update public.monthly_plan_occurrences
    set actual_value = 0,
        note = null,
        status = 'pending',
        completed_at = null
    where id = old.monthly_plan_occurrence_id
      and user_id = old.user_id
      and (actual_value is distinct from 0 or note is not null or status <> 'pending' or completed_at is not null);
  end if;

  if new.monthly_plan_occurrence_id is not null then
    update public.monthly_plan_occurrences
    set actual_value = new.value,
        note = new.note,
        status = case when new.value > 0 then 'completed'::public.occurrence_status else 'pending'::public.occurrence_status end,
        completed_at = case when new.value > 0 then coalesce(completed_at, now()) else null end
    where id = new.monthly_plan_occurrence_id
      and user_id = new.user_id
      and (actual_value is distinct from new.value
        or note is distinct from new.note
        or status is distinct from case when new.value > 0 then 'completed'::public.occurrence_status else 'pending'::public.occurrence_status end);
  end if;

  return new;
end;
$$;

create trigger progress_entry_monthly_sync_insert_update
  after insert or update on public.progress_entries
  for each row execute function public.sync_progress_to_monthly_occurrence();

create trigger progress_entry_monthly_sync_delete
  after delete on public.progress_entries
  for each row execute function public.sync_progress_to_monthly_occurrence();
