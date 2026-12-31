-- Website scoring (IOCF 2.0): umpire accounts, scored matches, availability. Run once in the Supabase SQL editor.
create table if not exists public.command_score (
  key         text primary key,   -- umpire-<username> | match-<id> | avail-<date>-<who>
  kind        text not null,
  data        jsonb not null default '{}',
  updated_at  bigint not null,
  updated_by  text
);
alter table public.command_score enable row level security;
revoke all on public.command_score from anon, authenticated;
-- (no policies on purpose: only the server's service-role key can reach this table)
notify pgrst, 'reload schema';
