create table if not exists public.exercise_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  normalized_name text not null unique,
  muscle_group text not null default 'other',
  equipment text[] not null default '{}',
  instructions text,
  image_url text,
  video_url text,
  media_source text,
  media_license text,
  media_author text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists exercise_catalog_name_search_idx
  on public.exercise_catalog using gin (to_tsvector('simple', name));
alter table public.exercise_catalog enable row level security;
create policy "Anyone can read active exercises"
  on public.exercise_catalog for select to anon, authenticated using (is_active = true);
grant select on public.exercise_catalog to anon, authenticated;

create table if not exists public.exercise_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_name text not null check (char_length(trim(exercise_name)) between 2 and 100),
  muscle_group text,
  equipment text,
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'added', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists exercise_suggestions_status_created_idx on public.exercise_suggestions(status, created_at desc);
alter table public.exercise_suggestions enable row level security;
create policy "Users can submit exercise suggestions" on public.exercise_suggestions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can view their exercise suggestions" on public.exercise_suggestions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Admins can review exercise suggestions" on public.exercise_suggestions for select to authenticated using (exists (select 1 from public.user_roles ur where ur.user_id = (select auth.uid()) and ur.role = 'admin'));
grant select, insert on public.exercise_suggestions to authenticated;

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_plan_id uuid references public.workout_plans(id) on delete set null,
  workout_title text not null,
  session_day text not null,
  workout_snapshot jsonb not null,
  completed_exercises jsonb not null default '[]'::jsonb,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists workout_sessions_user_started_idx on public.workout_sessions(user_id, started_at desc);
alter table public.workout_sessions enable row level security;
create policy "Users can view own workout sessions" on public.workout_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can create own workout sessions" on public.workout_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own workout sessions" on public.workout_sessions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.workout_sessions to authenticated;
