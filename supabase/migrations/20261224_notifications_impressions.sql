-- Notifications des impressions. Aucun secret dans ce fichier : ils sont générés dans la base.
create extension if not exists pg_net with schema extensions;

-- Appareils inscrits et leurs choix
create table public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) < 2000 and endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  appareil text,
  fini boolean not null default true,
  arret boolean not null default true,
  cree_le timestamptz not null default now(),
  dernier_envoi timestamptz,
  derniere_erreur text
);
create index push_subs_user on public.push_subs(user_id);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;
grant select, insert, update, delete on public.push_subs to authenticated, service_role;
create policy push_subs_owner on public.push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Clés du serveur : aucune politique, donc illisible depuis l'app
create table public.push_config (
  id int primary key default 1 check (id = 1),
  url text not null,
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  vapid_public text,
  vapid_private text
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
grant select, update on public.push_config to service_role;
insert into public.push_config (url) values ('https://pptqioprphtbaqmjlmkn.supabase.co/functions/v1/notifier');

-- Dernier état connu de chaque imprimante, pour ne notifier qu'aux changements
create table public.print_watch (
  id text primary key,
  user_id uuid not null,
  etat text not null,
  tache text not null default '',
  maj timestamptz not null default now()
);
alter table public.print_watch enable row level security;
revoke all on public.print_watch from anon, authenticated;
insert into public.print_watch (id, user_id, etat, tache)
  select id, user_id, data->>'etat', coalesce(data->>'tache', '') from public.printer_status where coalesce(data->>'etat', '') <> '';

create function public.print_watch_maj() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n text := coalesce(new.data->>'etat', '');
  t text := coalesce(new.data->>'tache', '');
  err bigint := case when new.data->>'erreur' ~ '^\d{1,15}$' then (new.data->>'erreur')::bigint else 0 end;
  w public.print_watch;
  c public.push_config;
  typ text;
  retard int := 0;
begin
  if n = '' then return null; end if;   -- le pont démarre, état pas encore reçu
  select * into w from public.print_watch where id = new.id;
  if not found then
    insert into public.print_watch (id, user_id, etat, tache) values (new.id, new.user_id, n, t);
    return null;
  end if;
  if w.etat = n and w.tache = t then return null; end if;
  update public.print_watch set etat = n, tache = t, user_id = new.user_id, maj = now() where id = new.id;
  if w.etat = n then return null; end if;

  if n = 'FINISH' and w.etat in ('RUNNING', 'PAUSE', 'PREPARE', 'SLICING') then typ := 'fini';
  elsif n = 'PAUSE' and w.etat in ('RUNNING', 'PREPARE', 'SLICING') then typ := 'pause';
  elsif n = 'FAILED' and w.etat in ('RUNNING', 'PAUSE', 'PREPARE', 'SLICING')
    and err not in (50348044, 83902478) then typ := 'echec';   -- 0300-400C et 0500-400E : annulée à la main
  end if;
  if typ is null then return null; end if;

  if tg_op = 'UPDATE' then retard := floor(extract(epoch from now() - old.updated_at) / 60); end if;
  select * into c from public.push_config where id = 1;
  if not found then return null; end if;
  perform net.http_post(
    url := c.url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notif-secret', c.secret),
    body := jsonb_build_object('type', typ, 'user_id', new.user_id, 'imprimante', new.id, 'tache', t, 'erreur', err, 'retard_min', retard),
    timeout_milliseconds := 20000);
  return null;
exception when others then
  raise warning 'print_watch_maj : %', sqlerrm;   -- une notification ratée ne doit jamais bloquer le pont
  return null;
end $$;
revoke all on function public.print_watch_maj() from public, anon, authenticated;

create trigger print_watch_maj after insert or update on public.printer_status
  for each row execute function public.print_watch_maj();
