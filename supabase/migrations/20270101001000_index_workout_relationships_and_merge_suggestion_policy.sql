
create index if not exists exercise_suggestions_user_id_idx on public.exercise_suggestions(user_id);
create index if not exists workout_sessions_workout_plan_id_idx on public.workout_sessions(workout_plan_id);
drop policy if exists "Users can view their exercise suggestions" on public.exercise_suggestions;
drop policy if exists "Admins can review exercise suggestions" on public.exercise_suggestions;
create policy "Users and admins can view exercise suggestions"
  on public.exercise_suggestions for select to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = (select auth.uid()) and ur.role = 'admin'
    )
  );
