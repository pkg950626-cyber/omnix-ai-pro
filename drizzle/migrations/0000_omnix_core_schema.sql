
create type public.app_role as enum ('owner', 'user');

-- PLANS
create table public.plans (
  id text primary key,
  name text not null,
  description text not null default '',
  price_cents integer not null default 0,
  credits integer not null default 0,
  max_video_seconds integer not null default 5,
  daily_image_limit integer not null default 10,
  daily_video_limit integer not null default 2,
  daily_gif_limit integer not null default 5,
  daily_chat_limit integer not null default 100,
  tier integer not null default 0,
  priority text not null default 'standard',
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.plans to anon, authenticated;
grant all on public.plans to service_role;
alter table public.plans enable row level security;

insert into public.plans (id, name, description, price_cents, credits, max_video_seconds, daily_image_limit, daily_video_limit, daily_gif_limit, daily_chat_limit, tier, priority, features, sort_order) values
('free','Free','Start creating with the essentials.',0,100,5,5,2,3,50,0,'standard','["100 starting credits","Basic AI chat","Limited image generations","AI videos up to 5 seconds","Basic GIF generation","Basic models"]',0),
('starter','Starter','More power for regular creators.',500,1000,10,40,8,20,300,1,'faster','["1,000 credits","Better AI models","AI videos up to 10 seconds","More images and GIFs","Faster queue"]',1),
('pro','Pro','Premium models and priority generation.',1900,5000,15,150,25,60,1000,2,'priority','["5,000 credits","Premium AI models","AI videos up to 15 seconds","Premium image generation","Priority queue","Advanced AI tools"]',2),
('ultra','Ultra','The highest user plan with every premium model.',4900,15000,25,400,60,150,3000,3,'highest','["15,000 credits","All premium models","AI videos up to 25 seconds","Highest generation limits","Priority generation","Premium AI tools"]',3);

-- CREDIT COSTS
create table public.credit_costs (
  key text primary key,
  label text not null,
  credits integer not null check (credits >= 0),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);
grant select on public.credit_costs to anon, authenticated;
grant all on public.credit_costs to service_role;
alter table public.credit_costs enable row level security;
insert into public.credit_costs (key,label,credits,sort_order) values
('chat','AI chat message',1,0),
('tool','AI tool run',1,1),
('image','Image',10,2),
('gif','GIF',20,3),
('voice','Voice generation',5,4),
('video_5','Video up to 5s',30,5),
('video_10','Video up to 10s',50,6),
('video_15','Video up to 15s',70,7),
('video_25','Video up to 25s',120,8),
('video_extra_10s','Each extra 10s beyond 25s',50,9);

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  username text unique,
  display_name text,
  avatar_url text,
  bio text,
  plan_id text not null default 'free' references public.plans(id) on update cascade,
  subscription_status text not null default 'active',
  credits integer not null default 0 check (credits >= 0),
  status text not null default 'active' check (status in ('active','suspended','banned')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url, bio, last_seen_at) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- ROLES
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_owner(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(_user_id, 'owner')
$$;

create policy "Users read own roles" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_owner(auth.uid()));

create policy "Users read own profile" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_owner(auth.uid()));
create policy "Users update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "Plans readable" on public.plans for select to anon, authenticated
  using (is_active or public.is_owner(auth.uid()));
create policy "Costs readable" on public.credit_costs for select to anon, authenticated using (true);

-- CREDIT TRANSACTIONS
create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  amount integer not null,
  balance_after integer not null,
  kind text not null,
  description text not null default '',
  ref_id uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);
create unique index credit_tx_ref_kind_unique on public.credit_transactions (ref_id, kind) where ref_id is not null;
create index credit_tx_user_idx on public.credit_transactions (user_id, created_at desc);
grant select on public.credit_transactions to authenticated;
grant all on public.credit_transactions to service_role;
alter table public.credit_transactions enable row level security;
create policy "Users read own transactions" on public.credit_transactions for select to authenticated
  using (user_id = auth.uid() or public.is_owner(auth.uid()));

-- Atomic, idempotent credit change. Server-only.
create or replace function public.apply_credit_change(
  _user_id uuid, _delta integer, _kind text, _description text, _ref_id uuid default null, _created_by uuid default null
) returns integer language plpgsql security definer set search_path = public as $$
declare
  _balance integer;
begin
  if _ref_id is not null and exists (select 1 from public.credit_transactions where ref_id = _ref_id and kind = _kind) then
    select credits into _balance from public.profiles where id = _user_id;
    return _balance;
  end if;
  update public.profiles set credits = credits + _delta, updated_at = now()
    where id = _user_id and credits + _delta >= 0
    returning credits into _balance;
  if _balance is null then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;
  insert into public.credit_transactions (user_id, amount, balance_after, kind, description, ref_id, created_by)
    values (_user_id, _delta, _balance, _kind, coalesce(_description, ''), _ref_id, _created_by);
  return _balance;
end;
$$;
revoke execute on function public.apply_credit_change(uuid, integer, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.apply_credit_change(uuid, integer, text, text, uuid, uuid) to service_role;

-- AI MODELS
create table public.ai_models (
  id text primary key,
  display_name text not null,
  kind text not null check (kind in ('chat','image','video','voice')),
  provider text not null default 'Lovable AI',
  description text not null default '',
  is_enabled boolean not null default true,
  is_default boolean not null default false,
  min_plan_tier integer not null default 0,
  credit_cost integer,
  max_clip_seconds integer,
  fallback_model_id text,
  supports_images boolean not null default false,
  sort_order integer not null default 0,
  last_test_at timestamptz,
  last_test_ok boolean,
  last_test_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.ai_models to authenticated;
grant all on public.ai_models to service_role;
alter table public.ai_models enable row level security;
create policy "Models readable" on public.ai_models for select to authenticated
  using (is_enabled or public.is_owner(auth.uid()));

insert into public.ai_models (id, display_name, kind, provider, description, is_default, min_plan_tier, supports_images, max_clip_seconds, sort_order) values
('openai/gpt-6-astra','OMNIX Core','chat','OpenAI','Fast, capable everyday assistant.',true,0,true,null,0),
('google/gemini-3.8-flash','OMNIX Flash','chat','Google','Quick answers with strong reasoning.',false,0,true,null,1),
('openai/gpt-6.1-terra','OMNIX Advanced','chat','OpenAI','Deeper reasoning for complex work.',false,1,true,null,2),
('google/gemini-3.1-pro-preview','OMNIX Pro','chat','Google','Premium long-form reasoning.',false,2,true,null,3),
('openai/gpt-image-2.5-sunburst','OMNIX Vision','image','OpenAI','High-fidelity image generation.',true,0,false,null,0),
('google/gemini-3-pro-image','OMNIX Vision Pro','image','Google','Premium image generation.',false,2,false,null,1),
('google/gemini-omni-1.1-flash','OMNIX Motion','video','Google','Text and image to video.',true,0,false,8,0),
('google/veo-3.1-fast','OMNIX Motion Fast','video','Google','Fast cinematic clips with audio.',false,1,false,8,1),
('google/veo-3.1','OMNIX Motion Cinema','video','Google','Premium cinematic clips with audio.',false,2,false,8,2),
('google/gemini-3.1-flash-tts-preview','OMNIX Voice','voice','Google','Natural text to speech.',true,0,false,null,0);

-- GENERATIONS
create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null check (kind in ('image','video','gif','voice')),
  status text not null default 'queued' check (status in ('queued','processing','completed','failed','cancelled')),
  prompt text not null default '',
  enhanced_prompt text,
  style text,
  model_id text,
  params jsonb not null default '{}'::jsonb,
  provider_job_ids text[] not null default '{}',
  progress integer not null default 0,
  output_paths text[] not null default '{}',
  error text,
  credits_charged integer not null default 0,
  is_saved boolean not null default true,
  parent_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index generations_user_idx on public.generations (user_id, created_at desc);
grant select, delete on public.generations to authenticated;
grant update (is_saved) on public.generations to authenticated;
grant all on public.generations to service_role;
alter table public.generations enable row level security;
create policy "Users read own generations" on public.generations for select to authenticated
  using (user_id = auth.uid() or public.is_owner(auth.uid()));
create policy "Users update own generations" on public.generations for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users delete own generations" on public.generations for delete to authenticated
  using (user_id = auth.uid());

-- CHAT
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null default 'New conversation',
  model_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_user_idx on public.conversations (user_id, updated_at desc);
grant select, insert, update, delete on public.conversations to authenticated;
grant all on public.conversations to service_role;
alter table public.conversations enable row level security;
create policy "Own conversations select" on public.conversations for select to authenticated using (user_id = auth.uid() or public.is_owner(auth.uid()));
create policy "Own conversations insert" on public.conversations for insert to authenticated with check (user_id = auth.uid());
create policy "Own conversations update" on public.conversations for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Own conversations delete" on public.conversations for delete to authenticated using (user_id = auth.uid());

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null,
  client_id text,
  role text not null check (role in ('user','assistant','system')),
  parts jsonb not null default '[]'::jsonb,
  model_id text,
  created_at timestamptz not null default now()
);
create index chat_messages_conv_idx on public.chat_messages (conversation_id, created_at);
grant select, insert, delete on public.chat_messages to authenticated;
grant all on public.chat_messages to service_role;
alter table public.chat_messages enable row level security;
create policy "Own messages select" on public.chat_messages for select to authenticated using (user_id = auth.uid() or public.is_owner(auth.uid()));
create policy "Own messages insert" on public.chat_messages for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy "Own messages delete" on public.chat_messages for delete to authenticated using (user_id = auth.uid());

-- ACTIVITY + ADMIN LOGS
create table public.user_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index user_activity_user_idx on public.user_activity (user_id, created_at desc);
grant select on public.user_activity to authenticated;
grant all on public.user_activity to service_role;
alter table public.user_activity enable row level security;
create policy "Activity select" on public.user_activity for select to authenticated using (user_id = auth.uid() or public.is_owner(auth.uid()));

create table public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null,
  target_user_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant select on public.admin_logs to authenticated;
grant all on public.admin_logs to service_role;
alter table public.admin_logs enable row level security;
create policy "Owners read admin logs" on public.admin_logs for select to authenticated using (public.is_owner(auth.uid()));

-- WEBSITE SETTINGS
create table public.site_settings (
  id integer primary key default 1 check (id = 1),
  site_name text not null default 'OMNIX AI',
  tagline text not null default 'One intelligence. Every medium.',
  logo_url text,
  hero_title text not null default 'Create anything with OMNIX AI',
  hero_subtitle text not null default 'Chat, images, video, GIFs and a full toolkit of AI tools in one premium studio.',
  banner_text text not null default '',
  banner_enabled boolean not null default false,
  footer_text text not null default '© OMNIX AI. All rights reserved.',
  support_email text not null default '',
  support_links jsonb not null default '[]'::jsonb,
  accent_hue integer not null default 250,
  starting_credits integer not null default 100,
  maintenance_mode boolean not null default false,
  maintenance_message text not null default 'OMNIX AI is undergoing scheduled maintenance. Please check back soon.',
  tools_enabled jsonb not null default '{"chat":true,"image":true,"video":true,"gif":true,"writer":true,"story":true,"code":true,"translate":true,"summarize":true,"prompt":true,"enhance":true,"voice":true}'::jsonb,
  rate_limit_per_minute integer not null default 10,
  updated_at timestamptz not null default now()
);
grant select on public.site_settings to anon, authenticated;
grant all on public.site_settings to service_role;
alter table public.site_settings enable row level security;
create policy "Settings readable" on public.site_settings for select to anon, authenticated using (true);
insert into public.site_settings (id) values (1);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select on public.announcements to anon, authenticated;
grant all on public.announcements to service_role;
alter table public.announcements enable row level security;
create policy "Active announcements readable" on public.announcements for select to anon, authenticated using (is_active or public.is_owner(auth.uid()));

-- SIGNUP + OWNER ASSIGNMENT
create or replace function public.grant_owner_if_verified(_user_id uuid, _email text, _confirmed timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  if _confirmed is not null and lower(coalesce(_email,'')) in ('sudais7881@gmail.com','pkg950626@gmail.com') then
    insert into public.user_roles (user_id, role) values (_user_id, 'owner') on conflict do nothing;
  end if;
end;
$$;
revoke execute on function public.grant_owner_if_verified(uuid, text, timestamptz) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _start integer;
  _base text;
  _uname text;
begin
  select starting_credits into _start from public.site_settings where id = 1;
  _start := coalesce(_start, 100);
  _base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'user'), '[^a-zA-Z0-9_]', '', 'g'));
  if length(_base) < 3 then _base := 'user' || _base; end if;
  _uname := left(_base, 20);
  if exists (select 1 from public.profiles where username = _uname) then
    _uname := left(_base, 14) || '_' || substr(replace(new.id::text, '-', ''), 1, 5);
  end if;
  insert into public.profiles (id, email, username, display_name, avatar_url, credits)
  values (
    new.id, new.email, _uname,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', _uname),
    new.raw_user_meta_data->>'avatar_url',
    _start
  );
  insert into public.credit_transactions (user_id, amount, balance_after, kind, description)
  values (new.id, _start, _start, 'signup', 'Welcome credits');
  insert into public.user_roles (user_id, role) values (new.id, 'user') on conflict do nothing;
  perform public.grant_owner_if_verified(new.id, new.email, new.email_confirmed_at);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_confirmed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null and (old.email_confirmed_at is null or old.email is distinct from new.email) then
    perform public.grant_owner_if_verified(new.id, new.email, new.email_confirmed_at);
  end if;
  if old.email is distinct from new.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update on auth.users
  for each row execute function public.handle_user_confirmed();

-- updated_at helper
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger touch_profiles before update on public.profiles for each row execute function public.touch_updated_at();
create trigger touch_plans before update on public.plans for each row execute function public.touch_updated_at();
create trigger touch_generations before update on public.generations for each row execute function public.touch_updated_at();
create trigger touch_conversations before update on public.conversations for each row execute function public.touch_updated_at();
create trigger touch_models before update on public.ai_models for each row execute function public.touch_updated_at();
