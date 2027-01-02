-- ============================================
-- Swappo — Migration 063: Swappo Studio orders
--
-- Personalised films. Parents order without an account: the order is opened
-- with a secret link (studio_orders.token). Nobody but the "studio" Edge
-- Function (service role) reads or writes these tables and buckets: they hold
-- children's first names and photos. RLS is on and there is NO policy.
--
-- Safe to re-run.
-- ============================================

create table if not exists public.studio_orders (
  id                     uuid primary key default gen_random_uuid(),
  token                  text not null unique check (length(token) >= 40),
  status                 text not null default 'pending' check (status in
                           ('pending','expired','paid','photos','character','production','ready','delivered','refunded')),
  length                 text not null,
  with_frame             boolean not null default false,
  kid_name               text not null check (char_length(kid_name) between 1 and 14),
  kid_age                int  not null check (kid_age between 3 and 12),
  tel                    text not null check (tel ~ '^[0-9]{9,15}$'),
  email                  text,
  lang                   text not null default 'en',
  amount_aed             int  not null check (amount_aed > 0),
  livemode               boolean not null default false,
  stripe_session_id      text unique,
  stripe_payment_intent  text unique,
  shipping               jsonb,
  -- Parental consent: who, when, and which wording they accepted.
  consent_name           text,
  consent_version        text,
  consent_at             timestamptz,
  photos_deleted_at      timestamptz,
  character_path         text,           -- image in the studio-media bucket
  character_note         text,           -- change asked by the parent
  character_ok_at        timestamptz,
  mailed_status          text,           -- last status announced by email
  created_at             timestamptz not null default now(),
  paid_at                timestamptz,
  updated_at             timestamptz not null default now()
);
create index if not exists idx_studio_orders_tel on public.studio_orders (tel, created_at desc);
create index if not exists idx_studio_orders_status on public.studio_orders (status, created_at desc);

-- One row per film ordered. code = the address in the QR code (/f/<code>):
-- it is printed on posters, so it must never change.
create table if not exists public.studio_films (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.studio_orders(id) on delete restrict,
  film        text not null,
  code        text not null unique check (code ~ '^[a-z0-9]{10,}$'),
  video_path  text,                      -- file in studio-media, or an https:// address
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (order_id, film)
);

alter table public.studio_orders enable row level security;
alter table public.studio_films  enable row level security;
revoke all on public.studio_orders, public.studio_films from public, anon, authenticated;
grant select, insert, update, delete on public.studio_orders, public.studio_films to service_role;

-- The printed address is frozen.
create or replace function public.studio_film_code_frozen()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.code is distinct from old.code then
    raise exception 'studio_films.code is printed on posters and cannot change';
  end if;
  return new;
end $$;
drop trigger if exists trg_studio_film_code_frozen on public.studio_films;
create trigger trg_studio_film_code_frozen before update on public.studio_films
  for each row execute function public.studio_film_code_frozen();

-- Private buckets: reached only through signed links made by the function.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('studio-photos', 'studio-photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','image/heif']),
  ('studio-media',  'studio-media',  false, null,     array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict (id) do nothing;

-- Every status change is announced by email. The function re-reads the order
-- and claims mailed_status first, so calling it twice sends one email.
create or replace function public.studio_order_status_mail()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_url text;
begin
  if new.status is not distinct from old.status then return new; end if;
  v_url := replace(public._swappo_email_fn_url(), 'send-swap-email', 'studio');
  if v_url is null then return new; end if;
  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := jsonb_build_object('action', 'mail', 'id', new.id)
  );
  return new;
exception when others then
  raise warning 'studio mail: %', sqlerrm;   -- an email must never block an order
  return new;
end $$;
revoke all on function public.studio_order_status_mail() from public, anon, authenticated;
revoke all on function public.studio_film_code_frozen() from public, anon, authenticated;
drop trigger if exists trg_studio_order_status_mail on public.studio_orders;
create trigger trg_studio_order_status_mail after update of status on public.studio_orders
  for each row execute function public.studio_order_status_mail();

create or replace function public.studio_touch()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
revoke all on function public.studio_touch() from public, anon, authenticated;
drop trigger if exists trg_studio_touch on public.studio_orders;
create trigger trg_studio_touch before update on public.studio_orders
  for each row execute function public.studio_touch();

-- Orders that were never paid hold a child's first name: gone after 7 days.
create or replace function public.studio_purge_unpaid()
returns void language sql security definer set search_path = '' as $$
  delete from public.studio_films f using public.studio_orders o
   where f.order_id = o.id and o.status in ('pending','expired') and o.created_at < now() - interval '7 days';
  delete from public.studio_orders
   where status in ('pending','expired') and created_at < now() - interval '7 days';
$$;
revoke all on function public.studio_purge_unpaid() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('studio-purge-unpaid', '40 3 * * *', 'select public.studio_purge_unpaid();');
  end if;
end $$;
