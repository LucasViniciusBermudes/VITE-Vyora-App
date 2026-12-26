create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  version integer not null check (version > 0),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  workout_data jsonb not null,
  adjustment_request text,
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  constraint workout_plans_user_version_key unique (user_id, version)
);

create unique index if not exists workout_plans_one_active_per_user
  on public.workout_plans(user_id) where status = 'active';

create index if not exists workout_plans_user_created_at_idx
  on public.workout_plans(user_id, created_at desc);

alter table public.workout_plans enable row level security;

create policy "Users read their own workout plans"
  on public.workout_plans for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users create their own workout plans"
  on public.workout_plans for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'draft');

create policy "Users update their own workout plans"
  on public.workout_plans for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete their own draft workout plans"
  on public.workout_plans for delete to authenticated
  using ((select auth.uid()) = user_id and status = 'draft');

grant select, insert, update, delete on public.workout_plans to authenticated;

create or replace function public.activate_workout(p_workout_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.workout_plans
    where id = p_workout_id and user_id = auth.uid() and status = 'draft'
  ) then
    raise exception 'Draft workout not found';
  end if;

  update public.workout_plans
    set status = 'archived'
    where user_id = auth.uid() and status = 'active';

  update public.workout_plans
    set status = 'active', activated_at = now()
    where id = p_workout_id and user_id = auth.uid() and status = 'draft';
end;
$$;

revoke all on function public.activate_workout(uuid) from public;
grant execute on function public.activate_workout(uuid) to authenticated;