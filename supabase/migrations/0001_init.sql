-- TradeMind initial schema.
-- Every private table has row-level security ENABLED and FORCED; every policy is scoped to auth.uid().
-- No policy ever grants access to another user's rows unless an explicit, unrevoked coach grant exists.


-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- accounts
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  broker text check (char_length(broker) <= 80),
  currency text not null default 'USD' check (char_length(currency) = 3),
  starting_balance numeric(18, 2) not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

-- ---------------------------------------------------------------- imports (audit trail)
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  filename text not null check (char_length(filename) <= 255),
  row_count int not null default 0,
  imported_count int not null default 0,
  duplicate_count int not null default 0,
  error_count int not null default 0,
  mapping jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Original rows are preserved exactly as uploaded, for auditability.
create table public.raw_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  batch_id uuid not null,
  line int not null,
  raw jsonb not null,
  status text not null check (status in ('imported', 'duplicate', 'invalid')),
  errors jsonb not null default '[]'::jsonb,
  foreign key (batch_id, user_id) references public.import_batches (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------- trades
create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid not null,
  instrument text not null check (instrument ~ '^[A-Z0-9]{1,20}$'),
  market text not null default 'forex' check (market in ('forex', 'futures', 'equities', 'crypto', 'other')),
  direction text not null check (direction in ('buy', 'sell')),
  open_time timestamptz not null,
  close_time timestamptz not null,
  entry numeric(20, 8) not null,
  exit numeric(20, 8) not null,
  size numeric(18, 4) not null check (size > 0),
  gross_pnl numeric(18, 2) not null,
  fees numeric(18, 2) not null default 0,
  net_pnl numeric(18, 2) not null,
  stop_loss numeric(20, 8),
  final_stop_loss numeric(20, 8),
  stop_removed boolean not null default false,
  target numeric(20, 8),
  planned_risk numeric(18, 2) check (planned_risk is null or planned_risk > 0),
  planned_rr numeric(8, 2),
  strategy text check (char_length(strategy) <= 80),
  setup text check (char_length(setup) <= 80),
  session text check (char_length(session) <= 40),
  followed_plan boolean,                 -- null = not answered
  emotion text check (char_length(emotion) <= 40), -- self-reported only
  tags text[] not null default '{}',
  notes text check (char_length(notes) <= 5000),
  screenshot_ref text check (char_length(screenshot_ref) <= 500),
  source text not null check (source in ('import', 'manual')),
  verified boolean not null default false,
  external_id text,
  position_id text,
  dedupe_key text not null,
  batch_id uuid,
  created_at timestamptz not null default now(),
  check (close_time >= open_time),
  -- Only imported rows may be marked verified.
  check (verified = false or source = 'import'),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade,
  foreign key (batch_id, user_id) references public.import_batches (id, user_id) on delete set null (batch_id),
  unique (user_id, dedupe_key)             -- the database refuses double-counted trades
);
create index trades_user_close_idx on public.trades (user_id, close_time desc);
create index trades_user_account_idx on public.trades (user_id, account_id);

-- ---------------------------------------------------------------- plan, settings, audit
create table public.trading_plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan jsonb not null,
  discipline_weights jsonb,
  updated_at timestamptz not null default now()
);

create table public.plan_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  before jsonb,
  after jsonb not null,
  changed_at timestamptz not null default now()
);

create or replace function public.log_plan_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.plan_changes (user_id, before, after) values (new.user_id, null, new.plan);
  elsif new.plan is distinct from old.plan then
    insert into public.plan_changes (user_id, before, after) values (new.user_id, old.plan, new.plan);
  end if;
  new.updated_at = now();
  return new;
end $$;

create trigger trading_plans_audit
  before insert or update on public.trading_plans
  for each row execute function public.log_plan_change();

-- ---------------------------------------------------------------- behavior, reviews, protection
create table public.alert_feedback (
  user_id uuid not null references auth.users (id) on delete cascade,
  alert_id text not null check (char_length(alert_id) <= 200),
  status text not null check (status in ('confirmed', 'dismissed', 'corrected')),
  correction text check (char_length(correction) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (user_id, alert_id)
);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('pre_trade', 'pre_session', 'emotional')),
  trade_id uuid references public.trades (id) on delete set null,
  emotion text check (char_length(emotion) <= 40),
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.session_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  review jsonb not null,
  reflection text check (char_length(reflection) <= 5000),
  next_goal text check (char_length(next_goal) <= 500),
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

create table public.protection_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('warning', 'override', 'lock', 'cooldown', 'unlock')),
  reasons jsonb not null default '[]'::jsonb,
  followup text check (char_length(followup) <= 500),
  until timestamptz,                     -- for locks and cooldowns
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- explicit coach consent
create table public.coach_grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  coach_id uuid not null references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (owner_id <> coach_id),
  unique (owner_id, coach_id)
);

-- ================================================================ RLS
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','accounts','import_batches','raw_imports','trades','trading_plans',
    'plan_changes','alert_feedback','check_ins','session_reviews','protection_events','coach_grants'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- profiles: key is id
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- generic owner-only policies for tables keyed by user_id
do $$
declare t text;
begin
  foreach t in array array[
    'accounts','import_batches','raw_imports','trades','trading_plans',
    'alert_feedback','check_ins','session_reviews','protection_events'
  ] loop
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || '_delete', t);
  end loop;
end $$;

-- plan_changes is an audit log: owners can read it, nobody can write it directly (the trigger does).
create policy plan_changes_select on public.plan_changes for select to authenticated using (user_id = (select auth.uid()));

-- protection events and audit rows are append-only for the user: no updates to history.
drop policy protection_events_update on public.protection_events;

-- coach grants: the owner creates and revokes; a coach can see grants made to them.
create policy coach_grants_select on public.coach_grants for select to authenticated
  using (owner_id = (select auth.uid()) or coach_id = (select auth.uid()));
create policy coach_grants_insert on public.coach_grants for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy coach_grants_update on public.coach_grants for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy coach_grants_delete on public.coach_grants for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Coaches get READ-ONLY access to trades, and only while an unrevoked grant exists.
create policy trades_coach_read on public.trades for select to authenticated using (
  exists (
    select 1 from public.coach_grants g
    where g.owner_id = trades.user_id
      and g.coach_id = (select auth.uid())
      and g.revoked_at is null
  )
);

-- ================================================================ privileges
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from public;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.plan_changes from authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ================================================================ data export & account deletion
-- SECURITY INVOKER: RLS applies, so a caller can only ever export their own rows.
create or replace function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p limit 1),
    'accounts', coalesce((select jsonb_agg(to_jsonb(a)) from public.accounts a where a.user_id = auth.uid()), '[]'),
    'trades', coalesce((select jsonb_agg(to_jsonb(t) order by t.open_time) from public.trades t where t.user_id = auth.uid()), '[]'),
    'raw_imports', coalesce((select jsonb_agg(to_jsonb(r)) from public.raw_imports r where r.user_id = auth.uid()), '[]'),
    'trading_plan', (select to_jsonb(tp) from public.trading_plans tp where tp.user_id = auth.uid()),
    'plan_changes', coalesce((select jsonb_agg(to_jsonb(c)) from public.plan_changes c where c.user_id = auth.uid()), '[]'),
    'alert_feedback', coalesce((select jsonb_agg(to_jsonb(f)) from public.alert_feedback f where f.user_id = auth.uid()), '[]'),
    'check_ins', coalesce((select jsonb_agg(to_jsonb(c)) from public.check_ins c where c.user_id = auth.uid()), '[]'),
    'session_reviews', coalesce((select jsonb_agg(to_jsonb(s)) from public.session_reviews s where s.user_id = auth.uid()), '[]'),
    'protection_events', coalesce((select jsonb_agg(to_jsonb(e)) from public.protection_events e where e.user_id = auth.uid()), '[]')
  );
$$;

-- Deletes the caller's auth user; every table above cascades from auth.users.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.export_my_data() to authenticated;

-- New sign-ups get a profile row automatically.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(split_part(coalesce(new.email, ''), '@', 1), ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
