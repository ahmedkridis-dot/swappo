-- ============================================================
-- 058_lock_internal_functions.sql
-- Internal SECURITY DEFINER helpers were callable by anyone through
-- /rest/v1/rpc with the public key (EXECUTE is granted to PUBLIC, and by
-- Supabase to anon / authenticated, unless it is revoked).
--
-- seed_create_user (010, demo seed) is the serious one: for an email that
-- already exists it REPLACES the password, so it allowed an account takeover.
-- It has had no use since the demo accounts were removed.
--
-- The site calls none of these. Their real callers are pg_cron and
-- SECURITY DEFINER functions, which run as postgres and keep working.
-- ============================================================

revoke execute on function
  public.seed_create_user(text, text, text, text, text, text, boolean, numeric, integer, integer, text, text, text),
  public.toggle_email_trigger(boolean),
  public.bump_swap_count(uuid),
  public.expire_boosts(),
  public.expire_lapsed_pro(),
  public._swappo_service_role_key(),
  public._swappo_anon_key(),
  public._swappo_email_fn_url()
from public, anon, authenticated;
