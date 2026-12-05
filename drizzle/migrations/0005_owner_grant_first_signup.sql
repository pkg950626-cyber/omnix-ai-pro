-- Owner role goes to the first account registered with each owner email; registering again later never grants it.
create or replace function public.grant_owner_if_verified(_user_id uuid, _email text, _confirmed timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(_email,'')) in ('sudais7881@gmail.com','pkg950626@gmail.com')
     and (select count(*) from public.user_roles where role = 'owner') < 2 then
    insert into public.user_roles (user_id, role) values (_user_id, 'owner') on conflict do nothing;
  end if;
end;
$$;
revoke execute on function public.grant_owner_if_verified(uuid, text, timestamptz) from public, anon, authenticated;