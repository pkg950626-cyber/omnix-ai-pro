-- Signups no longer need email verification, so owner status must never be granted at signup.
-- Both owner accounts already hold the owner role; no new owner can be created by registering.
create or replace function public.grant_owner_if_verified(_user_id uuid, _email text, _confirmed timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  return;
end;
$$;
revoke execute on function public.grant_owner_if_verified(uuid, text, timestamptz) from public, anon, authenticated;
update public.site_settings set site_name = 'OMNIX AI PRO' where id = 1 and site_name = 'OMNIX AI';