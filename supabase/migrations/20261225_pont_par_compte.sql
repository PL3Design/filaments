-- Un pont par compte : chaque personne a son code et ses imprimantes. Le code existant ne change pas.
-- Avant, une seule ligne de code (id = 1) et un seul « p1s » pour toute la base.
alter table public.printer_status drop constraint printer_status_pkey, add primary key (user_id, id);
alter table public.print_watch drop constraint print_watch_pkey, add primary key (user_id, id);
alter table public.bridge_secret drop constraint one_row, drop constraint bridge_secret_pkey;
alter table public.bridge_secret alter column id drop default, alter column id drop not null;
alter table public.bridge_secret add primary key (user_id), add constraint bridge_secret_unique unique (secret);

-- Le pont envoie l'état d'une imprimante : le code dit à quel compte elle appartient
create or replace function public.bridge_push(p_secret text, p_id text, p_data jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid;
begin
  select user_id into uid from public.bridge_secret where secret = p_secret;
  if uid is null then raise exception 'non autorisé'; end if;
  if p_id is null or p_id !~ '^[a-z0-9_-]{1,20}$' then raise exception 'id invalide'; end if;
  if (select count(*) from public.printer_status s where s.user_id = uid and s.id <> p_id) >= 10 then raise exception 'trop d''imprimantes'; end if;
  insert into public.printer_status (id, user_id, data, updated_at)
  values (p_id, uid, p_data, now())
  on conflict (user_id, id) do update set data = excluded.data, updated_at = now();
end $$;

-- L'app demande le code du compte connecté ; il est créé la première fois
create function public.pont_code() returns text
language plpgsql security definer set search_path to '' as $$
declare uid uuid := auth.uid(); s text;
begin
  if uid is null then raise exception 'connexion requise'; end if;
  insert into public.bridge_secret (user_id, secret)
  values (uid, encode(extensions.gen_random_bytes(24), 'hex')) on conflict (user_id) do nothing;
  select secret into s from public.bridge_secret where user_id = uid;
  return s;
end $$;
revoke all on function public.pont_code() from public, anon;
grant execute on function public.pont_code() to authenticated;

-- Même déclencheur qu'avant, mais l'imprimante est cherchée dans le bon compte
create or replace function public.print_watch_maj() returns trigger
language plpgsql security definer set search_path to '' as $$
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
  select * into w from public.print_watch where user_id = new.user_id and id = new.id;
  if not found then
    insert into public.print_watch (id, user_id, etat, tache) values (new.id, new.user_id, n, t);
    return null;
  end if;
  if w.etat = n and w.tache = t then return null; end if;
  update public.print_watch set etat = n, tache = t, maj = now() where user_id = new.user_id and id = new.id;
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
  raise warning 'print_watch_maj : %', sqlerrm;
  return null;
end $$;
