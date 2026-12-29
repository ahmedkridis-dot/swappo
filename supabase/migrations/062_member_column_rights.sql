-- ============================================================
-- 062_member_column_rights.sql — applied 2026-12-29
-- RLS says which rows a member may write; these grants say which columns.
-- RPCs, triggers marked SECURITY DEFINER, cron and webhooks are unaffected.
-- ============================================================

-- ── users: profile, contact and email preferences only ─────
revoke insert, update, delete, truncate on public.users from anon, authenticated;
grant update (pseudo, avatar, name, city, phone, recovery_email, recovery_phone, badge_last_activity_at,
  notif_email_enabled, notif_email_swap_proposed, notif_email_swap_accepted, notif_email_swap_declined,
  notif_email_counter_offer, notif_email_quota_low, notif_email_new_message)
  on public.users to authenticated;

-- The email follows the login email once it is confirmed; the browser
-- used to copy it before confirmation.
create or replace function public.sync_user_email()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  begin
    update public.users set email = nullif(new.email, '') where id = new.id;
  exception when others then
    raise warning 'sync_user_email: %', sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.sync_user_email() from public, anon, authenticated;
drop trigger if exists zz_sync_user_email on auth.users;
create trigger zz_sync_user_email after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_user_email();

-- ── reviews: written by rate_swap only (completed deal) ────
drop policy if exists reviews_insert on public.reviews;
revoke insert, update, delete, truncate on public.reviews from anon, authenticated;

-- ── messages: a member marks as read, never rewrites ───────
revoke update, truncate on public.messages from anon, authenticated;
grant update (read_by_other) on public.messages to authenticated;
drop policy if exists msg_no_fake_system on public.messages;
create policy msg_no_fake_system on public.messages as restrictive for insert to authenticated
  with check (coalesce(is_system, false) = false);

-- ── items: listing fields; boosts, Pro flag and counters are not ──
-- The favorites counter ran with the visitor's rights.
alter function public.bump_favorites_count() security definer;
alter function public.bump_favorites_count() set search_path = public, pg_temp;
revoke insert, update, truncate on public.items from anon, authenticated;
grant insert (user_id, category, subcategory, type, brand, model, condition, year, size, color, photos,
  is_giveaway, price, lat, lng, city, emirate, description, specs, needs_review, status) on public.items to authenticated;
grant update (category, subcategory, type, brand, model, condition, year, size, color, photos,
  is_giveaway, price, lat, lng, city, emirate, description, specs, needs_review, status,
  auto_decline_enabled, auto_decline_pct) on public.items to authenticated;
alter policy items_update_owner on public.items
  with check (auth.uid() = user_id and not public.current_user_is_banned());
