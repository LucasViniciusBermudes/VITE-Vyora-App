create table if not exists public.nutrition_professionals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  professional_name text not null check (char_length(trim(professional_name)) between 2 and 120),
  crn text,
  phone text,
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.nutrition_professionals enable row level security;
create policy "Users manage own nutrition professional" on public.nutrition_professionals
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.nutrition_professionals to authenticated;