-- Daily backups of everything the Command Center keeps (see server/command/backup.mjs). Run once in Supabase → SQL Editor (safe to run again).
create table if not exists public.command_backups (
  key         text primary key,               -- daily-YYYY-MM-DD (India date) | manual-YYYYMMDDHHMMSS
  kind        text not null,                  -- daily | manual
  created_at  bigint not null,                -- epoch milliseconds
  created_by  text,                           -- the administrator, or "scheduler"
  size_bytes  bigint not null,                -- size of the compressed file
  sha256      text not null,                  -- checksum of the compressed file
  counts      jsonb not null default '{}',    -- rows per table
  complete    boolean not null default true,  -- false when a table could not be read
  errors      jsonb not null default '{}',    -- tables that failed: { table: message }
  skipped     jsonb not null default '[]',    -- tables that are not set up in this project
  data        text not null                   -- the gzip-compressed JSON file, base64
);
alter table public.command_backups enable row level security;
revoke all on public.command_backups from anon, authenticated;
-- (no policies on purpose: only the server's service-role key can reach this table)
notify pgrst, 'reload schema';
