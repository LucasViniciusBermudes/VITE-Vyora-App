-- Student onboarding answers and self-service profile summary.
-- Each authenticated student can read and edit only their own record.

begin;

create table if not exists public.student_onboarding (
  user_id uuid primary key references auth.users(id) on delete cascade,
  training_status text not null check (training_status in ('regular', 'returning', 'beginner', 'never')),
  has_personal boolean not null,
  goal text not null check (goal in ('muscle_gain', 'weight_loss', 'conditioning', 'health', 'other')),
  training_days smallint not null check (training_days between 1 and 7),
  training_location text not null check (training_location in ('gym', 'home', 'outdoors', 'other')),
  wants_ai boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.student_onboarding enable row level security;

revoke all on table public.student_onboarding from public, anon, authenticated;
grant select, insert on table public.student_onboarding to authenticated;
grant update (training_status, has_personal, goal, training_days, training_location, wants_ai, updated_at)
  on table public.student_onboarding to authenticated;

create policy "Students can view own onboarding"
  on public.student_onboarding
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Students can create own onboarding"
  on public.student_onboarding
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Students can update own onboarding"
  on public.student_onboarding
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
