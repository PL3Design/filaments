-- Résumé de stock bas, tous les jours à 18 h (heure de Toronto), s'il y a du nouveau.
create extension if not exists pg_cron;

alter table public.push_subs
  add column stock_fil boolean not null default true,
  add column stock_elec boolean not null default true;

-- Ce qui a déjà été signalé et qui est encore bas
create table public.stock_vu (
  user_id uuid primary key references auth.users(id) on delete cascade,
  fil text[] not null default '{}',
  elec text[] not null default '{}',
  maj timestamptz not null default now()
);
alter table public.stock_vu enable row level security;
revoke all on public.stock_vu from anon, authenticated;
grant select, insert, update on public.stock_vu to service_role;
grant select on public.spools, public.electronics, public.quotes to service_role;

create function public.stock_resume() returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- la tâche passe à 22 h et 23 h UTC : une seule des deux tombe à 18 h à Toronto, été comme hiver
  if extract(hour from now() at time zone 'America/Toronto') <> 18 then return; end if;
  perform net.http_post(
    url := c.url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notif-secret', c.secret),
    body := '{"type":"stock"}'::jsonb,
    timeout_milliseconds := 30000) from public.push_config c where c.id = 1;
end $$;
revoke all on function public.stock_resume() from public, anon, authenticated;

select cron.schedule('resume-stock', '0 22,23 * * *', 'select public.stock_resume()');
