-- ============================================================
-- 061_server_side_notifications.sql — applied 2026-12-29
-- Notifications are written by the database only, never by the browser.
--
--   1. swaps INSERT creates the receiver's notification (offer, swap, gift
--      claim). Same texts and payload as the three pages used to send.
--   2. Members can no longer insert into notifications. Pages still in a
--      visitor's cache try, get an error they already ignore, and the
--      notification above is the only one: no duplicate, no gap.
--   3. swaps: a new offer is always pending, on an item of the receiver;
--      afterwards a member can only decline, expire, choose the payment
--      method or rate. Accept / cancel / complete go through their RPCs.
--   4. conversations are only opened by accept_swap (rule: no chat before
--      mutual acceptance).
--   5. EXECUTE removed where nobody needs it.
-- ============================================================

-- ── 1. Notification for a new offer ────────────────────────
create or replace function public.swaps_notify_proposed()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  MAX_PER_HOUR constant int := 10;   -- same proposer → same receiver
  v_recent  int;
  v_u       record;
  v_it      record;
  v_item    jsonb;
  v_line    text;
  v_boxes   int := 0;
begin
  if new.status <> 'pending' then return new; end if;

  -- Anti-flood: the offer exists, but stops ringing and emailing.
  select count(*) into v_recent from public.swaps
   where proposer_id = new.proposer_id and receiver_id = new.receiver_id
     and id <> new.id and created_at > now() - interval '1 hour';
  if v_recent >= MAX_PER_HOUR then return new; end if;

  if coalesce(new.is_giveaway_claim, false) then
    -- The giver sees who is asking (badge, seniority, latest listing), never a name.
    select badge, created_at into v_u from public.users where id = new.proposer_id;
    select id, photos[1] as photo,
           coalesce(nullif(trim(
             (case when trim(coalesce(brand, '')) ~* '^(other|n/a)$' then '' else trim(coalesce(brand, '')) end)
             || ' ' || coalesce(model, '')), ''), nullif(type, ''), nullif(category, ''), 'Item') as title
      into v_it
      from public.items
     where user_id = new.proposer_id and status in ('available', 'reserved', 'swapped', 'sold')
     order by created_at desc limit 1;
    if found then
      v_item := jsonb_build_object('id', v_it.id, 'title', v_it.title, 'photo', coalesce(v_it.photo, ''));
    end if;
    v_line := concat_ws(' · ',
      case v_u.badge
        when 'newcomer' then '🌱 Newcomer' when 'swapper' then '⭐ Swapper'
        when 'active'   then '🔥 Active'   when 'pro'     then '💎 Pro'
        when 'elite'    then '🏆 Elite'    when 'legend'  then '👑 Legend' end,
      'member since ' || to_char(v_u.created_at, 'Mon YYYY'),
      'Latest listing: ' || (v_item->>'title'));

    insert into public.notifications (user_id, kind, type, title, message, url, payload)
    values (new.receiver_id, 'gift_claimed', 'gift', 'Someone claimed your gift',
      case when v_line <> '' then v_line || ' — ' else '' end
        || 'Accept it to open the chat and arrange the hand-off.',
      '/pages/profile.html?tab=swap-dashboard&sub=received',
      jsonb_build_object('swap_id', new.id, 'item_id', new.receiver_item_id,
        'claimer_id', new.proposer_id, 'claimer_badge', coalesce(v_u.badge, ''),
        'claimer_joined', v_u.created_at, 'claimer_item', v_item));
    return new;
  end if;

  if new.proposer_box_id is not null then
    select count(*) into v_boxes from public.box_items where box_id = new.proposer_box_id;
  end if;

  insert into public.notifications (user_id, kind, type, title, message, url, payload)
  values (new.receiver_id,
    case when new.is_purchase then 'offer_received' else 'swap_proposed' end,
    case when new.is_purchase then 'offer' else 'swap' end,
    case when new.is_purchase then 'New purchase offer'
         when new.proposer_box_id is not null then 'New Swap Box offer'
         else 'New swap offer' end,
    case when new.is_purchase then 'Someone wants to buy your item'
              || case when coalesce(new.cash_amount, 0) > 0 then ' for ' || trim_scale(new.cash_amount) || ' AED' else '' end || '.'
         when new.proposer_box_id is not null then 'Someone proposed a Swap Box of ' || v_boxes || ' items for your item.'
         else 'Someone proposed a swap on your item.' end,
    '/pages/profile.html?tab=swap-dashboard&sub=received',
    jsonb_build_object('swap_id', new.id, 'item_id', new.receiver_item_id, 'proposer_id', new.proposer_id,
      'proposer_box_id', new.proposer_box_id, 'proposer_box_count', v_boxes, 'receiver_box_id', new.receiver_box_id,
      'cash_amount', coalesce(new.cash_amount, 0), 'cash_direction', new.cash_direction));
  return new;
exception when others then
  -- A notification must never make an offer fail.
  raise warning 'swaps_notify_proposed: %', sqlerrm;
  return new;
end $$;

drop trigger if exists swaps_notify_proposed on public.swaps;
create trigger swaps_notify_proposed after insert on public.swaps
  for each row execute function public.swaps_notify_proposed();

-- ── 2. The browser no longer writes notifications ──────────
drop policy if exists notif_insert_authenticated on public.notifications;
revoke insert, truncate on public.notifications from anon, authenticated;

-- ── 3. What a member may write on an offer ─────────────────
-- SECURITY INVOKER on purpose: current_user tells a direct write from the
-- browser apart from the RPCs, cron and service_role.
create or replace function public.swaps_guard_client_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  FREE constant text[] := array['status', 'payment_method', 'proposer_rating', 'receiver_rating'];
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'offer_must_be_pending' using errcode = '42501';
    end if;
    if new.receiver_item_id is not null and not exists (
         select 1 from public.items where id = new.receiver_item_id and user_id = new.receiver_id) then
      raise exception 'item_not_from_receiver' using errcode = '42501';
    end if;
    if new.proposer_item_id is not null and not exists (
         select 1 from public.items where id = new.proposer_item_id and user_id = new.proposer_id) then
      raise exception 'item_not_yours' using errcode = '42501';
    end if;
    new.created_at := now();
    new.expires_at := now() + interval '7 days';
    new.accepted_at := null;            new.completed_at := null;
    new.proposer_confirmed := false;    new.receiver_confirmed := false;
    new.proposer_confirmed_at := null;  new.receiver_confirmed_at := null;
    new.payer_confirmed_at := null;     new.payee_confirmed_at := null;
    new.proposer_rating := null;        new.receiver_rating := null;
    new.qr_token := null; new.qr_expires_at := null; new.qr_issued_by := null;
    return new;
  end if;

  if (to_jsonb(new) - FREE) is distinct from (to_jsonb(old) - FREE) then
    raise exception 'swap_column_locked' using errcode = '42501';
  end if;
  if new.status is distinct from old.status and not (
       old.status = 'pending' and (
         (new.status = 'declined' and auth.uid() = old.receiver_id)
         or (new.status = 'expired' and old.expires_at < now()))) then
    raise exception 'swap_status_locked' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists swaps_guard_client_write on public.swaps;
create trigger swaps_guard_client_write before insert or update on public.swaps
  for each row execute function public.swaps_guard_client_write();

-- ── 4. Conversations are opened by accept_swap only ────────
-- The preview trigger ran with the sender's rights: it needs its own now.
alter function public.bump_conversation_preview() security definer;
alter function public.bump_conversation_preview() set search_path = public, pg_temp;
drop policy if exists conv_insert_party on public.conversations;
drop policy if exists conv_update_party on public.conversations;
revoke insert, update, truncate on public.conversations from anon, authenticated;

-- ── 5. EXECUTE nobody needs ────────────────────────────────
-- Trigger functions do not need it to fire.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype)
              and pg_get_userbyid(p.proowner) = current_user
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
revoke execute on function public.should_email_user(uuid, text) from public, anon, authenticated;
revoke execute on function public.confirm_phone_verified() from public, anon;
