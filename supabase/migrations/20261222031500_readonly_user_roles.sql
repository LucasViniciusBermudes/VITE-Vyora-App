-- Expose only the caller's own role through RLS; clients cannot write roles.
begin;

drop function if exists public.current_app_role();
drop table if exists private.user_roles;

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin')),
  created_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;
revoke all on table public.user_roles from public, anon, authenticated;
grant select on table public.user_roles to authenticated;

drop policy if exists "Users can view own application role" on public.user_roles;
create policy "Users can view own application role"
on public.user_roles
for select
to authenticated
using ((select auth.uid()) = user_id);

commit;
