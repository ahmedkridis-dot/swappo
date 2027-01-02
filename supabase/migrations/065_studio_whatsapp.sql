-- ============================================
-- Swappo — Migration 065: Swappo Studio on WhatsApp
--
-- The "studio-whatsapp" Edge Function (service role) is the only reader and
-- writer: these tables hold what parents write to us. RLS on, NO policy.
-- Apply after 063 and 064. Safe to re-run.
-- ============================================

-- One conversation per order.
create table if not exists public.studio_wa (
  order_id     uuid primary key references public.studio_orders(id) on delete cascade,
  wa_id        text,                          -- phone number, as WhatsApp writes it
  user_id      text,                          -- WhatsApp's own id: the number is missing for some usernames
  agreed       boolean not null default false, -- the consent was accepted from this WhatsApp account
  step         text not null default '',      -- '' | 'name' | 'note': what the next text means
  last_in_at   timestamptz,                   -- free replies are allowed for 24 hours after this
  sent_status  text,                          -- last order status announced here
  off          boolean not null default false, -- the parent wrote STOP
  sim          boolean not null default false, -- test page: nothing leaves for WhatsApp
  test         boolean not null default false, -- created by the test page, removed after 2 days
  created_at   timestamptz not null default now()
);
create index if not exists idx_studio_wa_user on public.studio_wa (user_id) where user_id is not null;

-- Every message, both ways. id = WhatsApp's message id: a message delivered
-- twice by Meta is handled once.
create table if not exists public.studio_wa_log (
  id         text primary key,
  order_id   uuid not null references public.studio_orders(id) on delete cascade,
  dir        text not null check (dir in ('in','out')),
  kind       text not null,
  payload    jsonb not null,
  at         timestamptz not null default clock_timestamp()
);
create index if not exists idx_studio_wa_log_order on public.studio_wa_log (order_id, at desc);

alter table public.studio_wa     enable row level security;
alter table public.studio_wa_log enable row level security;
revoke all on public.studio_wa, public.studio_wa_log from public, anon, authenticated;
grant select, insert, update, delete on public.studio_wa, public.studio_wa_log to service_role;

-- A status change is announced on WhatsApp, next to the email (063). The
-- function re-reads the order and claims sent_status: two calls, one message.
create or replace function public.studio_order_status_wa()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_url text;
begin
  if new.status is not distinct from old.status then return new; end if;
  v_url := replace(public._swappo_email_fn_url(), 'send-swap-email', 'studio-whatsapp');
  if v_url is null then return new; end if;
  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body    := jsonb_build_object('action', 'notify', 'id', new.id)
  );
  return new;
exception when others then
  raise warning 'studio whatsapp: %', sqlerrm;   -- a message must never block an order
  return new;
end $$;
revoke all on function public.studio_order_status_wa() from public, anon, authenticated;
drop trigger if exists trg_studio_order_status_wa on public.studio_orders;
create trigger trg_studio_order_status_wa after update of status on public.studio_orders
  for each row execute function public.studio_order_status_wa();

-- Conversations are not kept longer than needed.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('studio-wa-purge', '50 3 * * *',
      $c$delete from public.studio_wa_log where at < now() - interval '60 days'$c$);
  end if;
end $$;
