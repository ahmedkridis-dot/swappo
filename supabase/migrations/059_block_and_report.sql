-- ============================================================
-- 059_block_and_report.sql — applied 2026-12-29
-- Real member blocking and real listing reports (App Store guideline 1.2:
-- report + block + timely answer are mandatory for user content).
-- Until now "Block" only wrote to localStorage (and nothing read it), and
-- "Report" on a listing showed a thank-you message without storing anything.
--
--   · user_blocks: who blocked whom.
--   · The blocker no longer sees the blocked member's available listings
--     (restrictive RLS policy: it covers every page that reads items).
--   · Neither side can send the other an offer, a gift claim or a message.
--   · Pending offers between the two are cancelled when the block is set.
--   · Reports: one member counts once per reported member (three reports by
--     the same person used to suspend an account), and the moderators are
--     notified by bell + email.
-- ============================================================

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks(blocked_id);
alter table public.user_blocks enable row level security;
-- No policy on purpose: read and written only through the functions below.
revoke all on public.user_blocks from anon, authenticated;

create or replace function public.my_blocked_ids()
returns setof uuid
language sql stable security definer
set search_path = public, pg_temp
as $$ select blocked_id from public.user_blocks where blocker_id = auth.uid() $$;
revoke all on function public.my_blocked_ids() from public;
grant execute on function public.my_blocked_ids() to anon, authenticated;

create or replace function public.is_block_between(a uuid, b uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.user_blocks
                  where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
revoke all on function public.is_block_between(uuid, uuid) from public, anon, authenticated;

create or replace function public.block_user(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_user_id = auth.uid() then raise exception 'cannot_block_self'; end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (auth.uid(), p_user_id)
    on conflict do nothing;
  update public.swaps set status = 'cancelled'
   where status = 'pending'
     and ((proposer_id = auth.uid() and receiver_id = p_user_id)
       or (proposer_id = p_user_id and receiver_id = auth.uid()));
end $$;

create or replace function public.unblock_user(p_user_id uuid)
returns void
language sql security definer
set search_path = public, pg_temp
as $$ delete from public.user_blocks where blocker_id = auth.uid() and blocked_id = p_user_id $$;

create or replace function public.my_blocked_members()
returns table (id uuid, pseudo text, blocked_at timestamptz)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select b.blocked_id, u.pseudo, b.created_at
    from public.user_blocks b join public.users u on u.id = b.blocked_id
   where b.blocker_id = auth.uid()
   order by b.created_at desc
$$;
revoke all on function public.block_user(uuid), public.unblock_user(uuid), public.my_blocked_members() from public, anon;
grant execute on function public.block_user(uuid), public.unblock_user(uuid), public.my_blocked_members() to authenticated;

-- Hide the blocked member's live listings from the blocker. Only 'available'
-- ones: past deals keep showing their items. The sub-select runs once per query.
drop policy if exists items_hide_blocked on public.items;
create policy items_hide_blocked on public.items
  as restrictive for select
  using (status <> 'available' or user_id not in (select public.my_blocked_ids()));

-- No offer, claim or message in either direction, whatever path inserts it.
create or replace function public.swaps_refuse_blocked()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_block_between(new.proposer_id, new.receiver_id) then
    raise exception 'This member is not available.';
  end if;
  return new;
end $$;
drop trigger if exists swaps_refuse_blocked on public.swaps;
create trigger swaps_refuse_blocked before insert on public.swaps
  for each row execute function public.swaps_refuse_blocked();

create or replace function public.messages_refuse_blocked()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if new.sender_id is not null and exists (
    select 1 from public.conversations c
     where c.id = new.conversation_id and public.is_block_between(c.user1_id, c.user2_id)
  ) then
    raise exception 'This member is not available.';
  end if;
  return new;
end $$;
drop trigger if exists messages_refuse_blocked on public.messages;
create trigger messages_refuse_blocked before insert on public.messages
  for each row execute function public.messages_refuse_blocked();
revoke all on function public.swaps_refuse_blocked(), public.messages_refuse_blocked() from public, anon, authenticated;

-- ── Reports ─────────────────────────────────────────────────
create table if not exists public.moderators (
  user_id uuid primary key references public.users(id) on delete cascade
);
alter table public.moderators enable row level security;
revoke all on public.moderators from anon, authenticated;

create or replace function public.apply_report_to_user()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_reporters int;
begin
  if new.target_user is not null then
    select count(distinct reporter_id) into v_reporters from public.reports where target_user = new.target_user;
    update public.users
       set reports_count = v_reporters,
           is_suspended = is_suspended or v_reporters >= 3
     where id = new.target_user;
  end if;

  insert into public.notifications (user_id, kind, type, title, message, url, payload)
  select m.user_id, 'report', 'system',
         case when new.target_item is not null then 'A listing was reported' else 'A member was reported' end,
         'Reason: ' || left(new.reason, 80),
         case when new.target_item is not null then '/pages/product.html?id=' || new.target_item
              else '/pages/profile-public.html?id=' || new.target_user end,
         jsonb_build_object('report_id', new.id, 'item_id', new.target_item, 'target_user', new.target_user)
    from public.moderators m;
  return new;
end $$;
revoke all on function public.apply_report_to_user() from public, anon, authenticated;

-- After applying, once: name who receives the reports.
--   insert into public.moderators select id from public.users where email = '<moderator email>';
