-- Allow signed-in users to read profile fields required by the app.
-- Row Level Security remains responsible for restricting each user to their own row.
grant select on table public.profiles to authenticated;
