-- ============================================================
-- 060_push_dispatch.sql — applied 2026-12-29
-- Sends every bell notification to the member's phone as well.
-- push_tokens (025) was filled by the app but nothing ever read it.
--
--   · A device belongs to the member signed in on it: registering a token
--     removes it from any previous account, signing out removes it.
--   · notifications INSERT → pg_net → Edge Function push-fanout, only for
--     members who have a device. Same key as the emails (041); the URL is
--     the email function's with the function name replaced.
--   · Not pushed: price drops sent to every member and publish reminders —
--     Apple (4.5.4) wants an explicit opt-in for promotional pushes.
-- ============================================================

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if coalesce(length(p_token), 0) not between 16 and 4096 then raise exception 'bad_token'; end if;
  delete from public.push_tokens where token = p_token and user_id <> auth.uid();
  insert into public.push_tokens (user_id, token, platform) values (auth.uid(), p_token, p_platform)
    on conflict (user_id, token) do update set platform = excluded.platform, updated_at = now();
end $$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql security definer
set search_path = public, pg_temp
as $$ delete from public.push_tokens where token = p_token and user_id = auth.uid() $$;
revoke all on function public.register_push_token(text, text), public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text) to authenticated;

alter table public.notifications add column if not exists pushed_at timestamptz;

-- Atomic claim: a notification is pushed once, even if the function is called twice.
create or replace function public.claim_notification_push(p_notification_id uuid)
returns boolean
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  update public.notifications set pushed_at = now()
   where id = p_notification_id and pushed_at is null
     and created_at > now() - interval '1 hour'
   returning id into v_id;
  return v_id is not null;
end $$;
revoke all on function public.claim_notification_push(uuid) from public, anon, authenticated;
grant execute on function public.claim_notification_push(uuid) to service_role;

create or replace function public.notifications_push_dispatch()
returns trigger
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_url text;
  v_key text;
begin
  if new.kind = 'publish_nudge' then return new; end if;
  if new.kind = 'price_drop' and coalesce((new.payload->>'broadcast')::boolean, false) then return new; end if;
  if not exists (select 1 from public.push_tokens where user_id = new.user_id) then return new; end if;

  v_url := replace(public._swappo_email_fn_url(), 'send-swap-email', 'push-fanout');
  v_key := coalesce(public._swappo_service_role_key(), public._swappo_anon_key());
  if v_url is null or v_key is null then return new; end if;
  perform net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body    := jsonb_build_object('notification_id', new.id)
  );
  return new;
exception when others then
  -- A push problem must never block the notification itself.
  raise warning 'push dispatch: %', sqlerrm;
  return new;
end $$;
revoke all on function public.notifications_push_dispatch() from public, anon, authenticated;

drop trigger if exists notifications_push_dispatch on public.notifications;
create trigger notifications_push_dispatch after insert on public.notifications
  for each row execute function public.notifications_push_dispatch();
