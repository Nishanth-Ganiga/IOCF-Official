-- Major League Cricket 2027 – the auction. Run once in Supabase → SQL Editor (safe to run again).
create table if not exists public.command_auction (
  key         text primary key,   -- config | franchise-<id> | player-<id> | signing-<franchise>-<category> | selection-<id> | announcement-<id>
  kind        text not null,
  data        jsonb not null default '{}',
  updated_at  bigint not null,
  updated_by  text
);
alter table public.command_auction enable row level security;
revoke all on public.command_auction from anon, authenticated;
-- (no policies on purpose: only the server's service-role key can reach this table)
notify pgrst, 'reload schema';
