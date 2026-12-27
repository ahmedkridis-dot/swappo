-- ============================================================
-- 057_delete_account.sql
-- "Delete my account" really deletes (Ahmed, 2026-12-27).
--
-- Until now the button only set users.is_deleted = true: listings, photos
-- and messages stayed, Pro kept being billed and the member could sign in
-- again. The help page, the privacy policy and App Store guideline 5.1.1(v)
-- all require the account and its data to be erased.
--
-- Who does what:
--   · Edge Function delete-account (called by the button): checks the
--     session, cancels Pro on Stripe, calls delete_member_account(), then
--     deletes the photos (Storage files cannot be deleted from SQL).
--   · delete_member_account(uid): everything in the database, in ONE
--     transaction — all or nothing. Open deals are cancelled first so the
--     other member's items go back on the market, and they are told.
--   · account_deletions: what is left. No name, email or phone: the old
--     user id (to finish deleting the photo folder if Storage was down) and
--     the Stripe customer id (payment records are kept 5 years, on Stripe).
--   · admin_delete_user(email): same thing for a request received by email.
--     See docs/ACCOUNT-DELETION.md.
-- ============================================================

create table if not exists public.account_deletions (
  user_id            uuid primary key,
  deleted_at         timestamptz not null default now(),
  stripe_customer_id text,
  files_purged_at    timestamptz            -- null = photo folder still to delete
);
create index if not exists idx_account_deletions_pending
  on public.account_deletions (deleted_at) where files_purged_at is null;
alter table public.account_deletions enable row level security;  -- no policy: service role / SQL editor only
revoke all on public.account_deletions from anon, authenticated;

-- The impact counters (CO2, gifts given, items sold) must survive: an event
-- is detached from the deleted swap instead of disappearing with it.
alter table public.swap_events alter column swap_id drop not null;

create or replace function public.delete_member_account(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email    text;
  v_customer text;
  v_swaps    uuid[];
  v_items    uuid[];
  v_convs    uuid[];
  v_notify   uuid[] := '{}';
  v_other    uuid;
  s          public.swaps%rowtype;
begin
  select email into v_email from auth.users where id = p_uid for update;
  if not found then
    return jsonb_build_object('success', true, 'already', true);
  end if;
  select stripe_customer_id into v_customer from public.users where id = p_uid;

  select coalesce(array_agg(id), '{}') into v_items from public.items where user_id = p_uid;
  select coalesce(array_agg(id), '{}') into v_swaps from public.swaps
   where proposer_id = p_uid or receiver_id = p_uid
      or proposer_item_id = any (v_items) or receiver_item_id = any (v_items);
  select coalesce(array_agg(id), '{}') into v_convs from public.conversations
   where user1_id = p_uid or user2_id = p_uid or swap_id = any (v_swaps);

  -- ── 1. Open deals: free the other member (same rules as cancel_swap_deal, 054) ──
  for s in select * from public.swaps
            where id = any (v_swaps) and status in ('pending', 'accepted') for update
  loop
    update public.swaps set status = 'cancelled' where id = s.id;

    if s.status = 'accepted' then
      update public.items set status = 'available'
       where id in (s.receiver_item_id, s.proposer_item_id) and status = 'reserved';
      if s.receiver_box_id is not null then
        update public.items set status = 'available'
         where id in (select item_id from public.box_items where box_id = s.receiver_box_id) and status = 'reserved';
        update public.boxes set status = 'listed' where id = s.receiver_box_id and status = 'reserved';
      end if;
    end if;
    -- The Swap Box built for this offer has no other use.
    if s.proposer_box_id is not null then
      update public.items set status = 'available' where box_id = s.proposer_box_id and status = 'reserved';
      update public.items set box_id = null where box_id = s.proposer_box_id;
      delete from public.box_items where box_id = s.proposer_box_id;
      update public.boxes set status = 'cancelled' where id = s.proposer_box_id;
    end if;

    v_other := case when s.proposer_id = p_uid then s.receiver_id else s.proposer_id end;
    -- An offer the leaver had merely sent just disappears; a deal, or an
    -- offer somebody is waiting on, deserves an explanation.
    if s.status = 'accepted' or s.proposer_id = v_other then
      v_notify := v_notify || v_other;
    end if;
  end loop;

  -- ── 2. What other members' bells say about this member ──
  delete from public.notifications n
   where n.user_id <> p_uid
     and (n.payload->>'swap_id'         = any (v_swaps::text[])
       or n.payload->>'conversation_id' = any (v_convs::text[])
       or n.payload->>'item_id'         = any (v_items::text[])
       or n.payload->>'seller_id'       = p_uid::text
       or n.payload->>'claimer_id'      = p_uid::text
       or n.payload->>'proposer_id'     = p_uid::text
       or n.payload->>'cancelled_by'    = p_uid::text);

  insert into public.notifications (user_id, kind, type, title, message, url, payload)
  select distinct o, 'swap_cancelled', 'swap', 'Deal cancelled',
         'The other member closed their Swappo account, so your deal or offer with them was cancelled. Your own items are available again.',
         '/pages/catalogue.html',
         jsonb_build_object('reason', 'account_closed')
    from unnest(v_notify) as o
   where o <> p_uid;

  -- ── 3. Content. Explicit order: items cannot go before the swaps that
  --       reference them (056: SET NULL on a NOT NULL column). ──
  update public.swap_events set swap_id = null where swap_id = any (v_swaps);
  delete from public.conversations where id = any (v_convs);          -- + messages
  delete from public.reviews where reviewer_id = p_uid or target_id = p_uid;
  delete from public.swaps where id = any (v_swaps);
  delete from public.items where user_id = p_uid;                     -- + favorites, stories, boosts
  delete from public.boxes where owner_id = p_uid;
  if v_email is not null and v_email <> '' then
    delete from public.email_events where lower(recipient) = lower(v_email);
  end if;

  -- ── 4. The account: profile, sessions, push tokens, reports, notifications… cascade ──
  insert into public.account_deletions (user_id, stripe_customer_id)
  values (p_uid, v_customer)
  on conflict (user_id) do nothing;
  delete from auth.users where id = p_uid;

  return jsonb_build_object('success', true, 'items', cardinality(v_items),
                            'swaps', cardinality(v_swaps), 'conversations', cardinality(v_convs));
end;
$$;
revoke all on function public.delete_member_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_member_account(uuid) to service_role;

-- ── Photo folders left to delete ────────────────────────────
-- Asks the Edge Function to empty them. Does nothing when there are none.
create or replace function public.purge_deleted_account_files()
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_url text := replace(public._swappo_email_fn_url(), 'send-swap-email', 'delete-account');
  v_key text := coalesce(public._swappo_service_role_key(), public._swappo_anon_key());
begin
  if v_url is null or v_key is null then return; end if;
  if not exists (select 1 from public.account_deletions where files_purged_at is null) then return; end if;
  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body    := jsonb_build_object('sweep', true)
  );
end;
$$;
revoke all on function public.purge_deleted_account_files() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'purge-deleted-account-files') then
    perform cron.unschedule('purge-deleted-account-files');
  end if;
  perform cron.schedule('purge-deleted-account-files', '23 * * * *', 'select public.purge_deleted_account_files();');
end $$;

-- ── Request received by email ───────────────────────────────
create or replace function public.admin_delete_user(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid;
  v_sub text;
  v_res jsonb;
begin
  select id into v_uid from auth.users where lower(email) = lower(p_email);
  if v_uid is null then raise exception 'user_not_found: %', p_email; end if;
  select stripe_subscription_id into v_sub from public.users where id = v_uid;
  if v_sub is not null then
    raise exception 'active_subscription: cancel % on Stripe first', v_sub;
  end if;
  v_res := public.delete_member_account(v_uid);
  perform public.purge_deleted_account_files();
  return v_res;
end;
$$;
revoke all on function public.admin_delete_user(text) from public, anon, authenticated;
