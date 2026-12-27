-- Goal OS relational integrity migration.
-- Composite foreign keys ensure child records cannot be attached to another user's rows.

create unique index if not exists goals_id_user_id_uq on public.goals(id, user_id);
create unique index if not exists milestones_id_user_id_uq on public.milestones(id, user_id);
create unique index if not exists projects_id_user_id_uq on public.projects(id, user_id);

alter table public.goals drop constraint if exists goals_parent_owner_fk;
alter table public.goals add constraint goals_parent_owner_fk
  foreign key (parent_goal_id, user_id) references public.goals(id, user_id)
  on delete set null (parent_goal_id);

alter table public.milestones drop constraint if exists milestones_goal_owner_fk;
alter table public.milestones add constraint milestones_goal_owner_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete cascade;

alter table public.projects drop constraint if exists projects_goal_owner_fk;
alter table public.projects add constraint projects_goal_owner_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id)
  on delete set null (goal_id);

alter table public.tasks drop constraint if exists tasks_goal_owner_fk;
alter table public.tasks add constraint tasks_goal_owner_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete cascade;

alter table public.tasks drop constraint if exists tasks_milestone_owner_fk;
alter table public.tasks add constraint tasks_milestone_owner_fk
  foreign key (milestone_id, user_id) references public.milestones(id, user_id)
  on delete set null (milestone_id);

alter table public.tasks drop constraint if exists tasks_project_owner_fk;
alter table public.tasks add constraint tasks_project_owner_fk
  foreign key (project_id, user_id) references public.projects(id, user_id)
  on delete set null (project_id);

alter table public.recurrence_rules drop constraint if exists recurrence_goal_owner_fk;
alter table public.recurrence_rules add constraint recurrence_goal_owner_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete cascade;

alter table public.scheduled_occurrences drop constraint if exists occurrences_goal_owner_fk;
alter table public.scheduled_occurrences add constraint occurrences_goal_owner_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete cascade;

alter table public.progress_entries drop constraint if exists progress_goal_owner_fk;
alter table public.progress_entries add constraint progress_goal_owner_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete cascade;

alter table public.goal_snapshots drop constraint if exists snapshots_goal_owner_fk;
alter table public.goal_snapshots add constraint snapshots_goal_owner_fk
  foreign key (goal_id, user_id) references public.goals(id, user_id) on delete cascade;

alter table public.recurrence_rules drop constraint if exists recurrence_target_nonnegative;
alter table public.recurrence_rules add constraint recurrence_target_nonnegative
  check (target_per_occurrence is null or target_per_occurrence >= 0);

create index if not exists progress_user_occurred_idx
  on public.progress_entries(user_id, occurred_at desc);
create index if not exists recurrence_active_start_idx
  on public.recurrence_rules(is_active, start_date);
