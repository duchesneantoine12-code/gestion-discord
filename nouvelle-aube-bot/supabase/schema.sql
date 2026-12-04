-- =====================================================================
--  Nouvelle-Aube — Bot Discord + site de gestion
--  À coller dans Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ID Discord de l'utilisateur connecté (via la connexion Discord de Supabase)
create or replace function public.my_discord_id()
returns text
language sql stable
as $$
  select coalesce(
    auth.jwt() -> 'user_metadata' ->> 'provider_id',
    auth.jwt() -> 'user_metadata' ->> 'sub'
  );
$$;

-- ---------------------------------------------------------------------
-- Serveurs Discord (rempli par le bot : nom, icône, salons, rôles)
-- ---------------------------------------------------------------------
create table if not exists public.guilds (
  guild_id     text primary key,
  name         text not null,
  icon         text,
  member_count int  default 0,
  channels     jsonb not null default '[]'::jsonb,  -- [{id,name,type,parent_id,position}]
  roles        jsonb not null default '[]'::jsonb,  -- [{id,name,color,position,managed}]
  bot_online   boolean default true,
  updated_at   timestamptz default now()
);

-- ---------------------------------------------------------------------
-- Qui peut gérer quel serveur (rempli par le bot :
-- membres avec « Gérer le serveur » / Admin + rôles autorisés sur le site)
-- ---------------------------------------------------------------------
create table if not exists public.guild_admins (
  guild_id   text not null references public.guilds(guild_id) on delete cascade,
  discord_id text not null,
  username   text,
  primary key (guild_id, discord_id)
);

create or replace function public.is_guild_admin(gid text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.guild_admins
    where guild_id = gid and discord_id = public.my_discord_id()
  );
$$;

-- ---------------------------------------------------------------------
-- Configuration de chaque serveur (1 ligne par Discord)
-- ---------------------------------------------------------------------
create table if not exists public.guild_configs (
  guild_id   text primary key references public.guilds(guild_id) on delete cascade,
  config     jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now(),
  updated_by text
);

-- ---------------------------------------------------------------------
-- Actions demandées par le site (publier un embed, un panneau…)
-- ---------------------------------------------------------------------
create table if not exists public.bot_actions (
  id         bigserial primary key,
  guild_id   text not null references public.guilds(guild_id) on delete cascade,
  type       text not null,     -- publish_embed | publish_ticket_panel | publish_role_panel | apply_identity | test_welcome | test_goodbye
  payload    jsonb not null default '{}'::jsonb,
  status     text not null default 'pending',  -- pending | done | error
  result     jsonb,
  error      text,
  created_by text default public.my_discord_id(),
  created_at timestamptz default now(),
  done_at    timestamptz
);

-- ---------------------------------------------------------------------
-- Tickets (historique visible sur le site)
-- ---------------------------------------------------------------------
create table if not exists public.tickets (
  id          bigserial primary key,
  guild_id    text not null references public.guilds(guild_id) on delete cascade,
  channel_id  text,
  user_id     text not null,
  username    text,
  type_id     text,
  type_label  text,
  status      text not null default 'open',   -- open | closed
  claimed_by  text,
  closed_by   text,
  transcript  text,
  opened_at   timestamptz default now(),
  closed_at   timestamptz
);
create index if not exists tickets_guild_idx on public.tickets (guild_id, status);

-- ---------------------------------------------------------------------
-- Sécurité (RLS) : un admin ne voit / modifie que SES serveurs
-- Le bot utilise la clé service_role et passe outre.
-- ---------------------------------------------------------------------
alter table public.guilds        enable row level security;
alter table public.guild_admins  enable row level security;
alter table public.guild_configs enable row level security;
alter table public.bot_actions   enable row level security;
alter table public.tickets       enable row level security;

drop policy if exists "guilds_read"   on public.guilds;
create policy "guilds_read" on public.guilds
  for select to authenticated using (public.is_guild_admin(guild_id));

drop policy if exists "admins_read"   on public.guild_admins;
create policy "admins_read" on public.guild_admins
  for select to authenticated using (public.is_guild_admin(guild_id));

drop policy if exists "configs_read"  on public.guild_configs;
create policy "configs_read" on public.guild_configs
  for select to authenticated using (public.is_guild_admin(guild_id));
drop policy if exists "configs_write" on public.guild_configs;
create policy "configs_write" on public.guild_configs
  for update to authenticated
  using (public.is_guild_admin(guild_id)) with check (public.is_guild_admin(guild_id));
drop policy if exists "configs_insert" on public.guild_configs;
create policy "configs_insert" on public.guild_configs
  for insert to authenticated with check (public.is_guild_admin(guild_id));

drop policy if exists "actions_read"  on public.bot_actions;
create policy "actions_read" on public.bot_actions
  for select to authenticated using (public.is_guild_admin(guild_id));
drop policy if exists "actions_insert" on public.bot_actions;
create policy "actions_insert" on public.bot_actions
  for insert to authenticated
  with check (public.is_guild_admin(guild_id) and status = 'pending');

drop policy if exists "tickets_read"  on public.tickets;
create policy "tickets_read" on public.tickets
  for select to authenticated using (public.is_guild_admin(guild_id));

-- ---------------------------------------------------------------------
-- Temps réel : le bot reçoit les modifs du site instantanément
-- ---------------------------------------------------------------------
do $$
begin
  begin alter publication supabase_realtime add table public.guild_configs; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.bot_actions;   exception when duplicate_object then null; end;
end $$;
