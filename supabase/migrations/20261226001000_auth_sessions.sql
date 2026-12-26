alter table public.users
  add column if not exists is_eval boolean not null default false;

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_user_expiry_idx
  on public.sessions(user_id, expires_at);

alter table public.sessions enable row level security;

grant all privileges on table public.sessions to service_role;
