alter function public.set_updated_at() set search_path = public, pg_temp;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop policy if exists "profile owner access" on public.profiles;
create policy "profile owner access" on public.profiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "goals owner access" on public.goals;
create policy "goals owner access" on public.goals for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "milestones owner access" on public.milestones;
create policy "milestones owner access" on public.milestones for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "projects owner access" on public.projects;
create policy "projects owner access" on public.projects for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "tasks owner access" on public.tasks;
create policy "tasks owner access" on public.tasks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "recurrence owner access" on public.recurrence_rules;
create policy "recurrence owner access" on public.recurrence_rules for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "occurrences owner access" on public.scheduled_occurrences;
create policy "occurrences owner access" on public.scheduled_occurrences for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "progress owner access" on public.progress_entries;
create policy "progress owner access" on public.progress_entries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "snapshots owner access" on public.goal_snapshots;
create policy "snapshots owner access" on public.goal_snapshots for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "reviews owner access" on public.reviews;
create policy "reviews owner access" on public.reviews for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "activity owner access" on public.activity_logs;
create policy "activity owner access" on public.activity_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "monthly plans owner access" on public.monthly_goal_plans;
create policy "monthly plans owner access" on public.monthly_goal_plans for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "monthly plan occurrences owner access" on public.monthly_plan_occurrences;
create policy "monthly plan occurrences owner access" on public.monthly_plan_occurrences for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
