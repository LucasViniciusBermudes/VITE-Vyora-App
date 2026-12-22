-- VYORA authentication and authorization foundation
-- Apply after the initial profiles table and on_auth_user_created trigger exist.

begin;

alter table public.profiles
  alter column account_type set default 'student';

update public.profiles
set account_type = 'student'
where account_type is null;

-- Prevent clients from changing role, identifiers, or timestamps through profile updates.
revoke update on table public.profiles from authenticated;
grant update (full_name) on table public.profiles to authenticated;

-- The trigger function is only for the auth.users trigger, not a client-callable API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin')),
  created_at timestamptz not null default now()
);

alter table private.user_roles enable row level security;
revoke all on table private.user_roles from public, anon, authenticated;

-- Returns only the caller's own effective application role.
create or replace function public.current_app_role()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  resolved_role text;
begin
  if current_user_id is null then
    return null;
  end if;

  select r.role into resolved_role
  from private.user_roles r
  where r.user_id = current_user_id;

  if resolved_role = 'admin' then
    return resolved_role;
  end if;

  select coalesce(p.account_type, 'student') into resolved_role
  from public.profiles p
  where p.id = current_user_id;

  return coalesce(resolved_role, 'student');
end;
$$;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

commit;
