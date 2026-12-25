-- TradeMind 0002: trade notebook (trades written down before they close).
-- Same owner-only, forced row-level security as every other table. Run after 0001_init.sql.

create table public.notebook_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account text not null check (char_length(account) between 1 and 80),
  instrument text not null check (char_length(instrument) between 1 and 20),
  direction text not null check (direction in ('buy', 'sell')),
  open_time timestamptz not null,
  entry numeric not null,
  size numeric not null check (size > 0),
  stop_loss numeric,
  target numeric,
  planned_risk numeric check (planned_risk is null or planned_risk > 0),
  strategy text check (char_length(strategy) <= 80),
  setup text check (char_length(setup) <= 80),
  thesis text check (char_length(thesis) <= 5000),
  emotion text check (char_length(emotion) <= 40),
  followed_plan boolean,
  tags text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  trade_id uuid references public.trades (id) on delete set null,
  close_note text check (char_length(close_note) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notebook_entries_user_status_idx on public.notebook_entries (user_id, status, open_time desc);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger notebook_entries_touch before update on public.notebook_entries
  for each row execute function public.touch_updated_at();

alter table public.notebook_entries enable row level security;
alter table public.notebook_entries force row level security;

create policy notebook_entries_select on public.notebook_entries for select to authenticated using (user_id = (select auth.uid()));
create policy notebook_entries_insert on public.notebook_entries for insert to authenticated with check (user_id = (select auth.uid()));
create policy notebook_entries_update on public.notebook_entries for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notebook_entries_delete on public.notebook_entries for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.notebook_entries from anon, public;
grant select, insert, update, delete on public.notebook_entries to authenticated;

-- Include notebook entries in the "download my data" export.
create or replace function public.export_my_data() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p limit 1),
    'accounts', coalesce((select jsonb_agg(to_jsonb(a)) from public.accounts a where a.user_id = auth.uid()), '[]'),
    'trades', coalesce((select jsonb_agg(to_jsonb(t) order by t.open_time) from public.trades t where t.user_id = auth.uid()), '[]'),
    'notebook_entries', coalesce((select jsonb_agg(to_jsonb(n) order by n.open_time) from public.notebook_entries n where n.user_id = auth.uid()), '[]'),
    'raw_imports', coalesce((select jsonb_agg(to_jsonb(r)) from public.raw_imports r where r.user_id = auth.uid()), '[]'),
    'trading_plan', (select to_jsonb(tp) from public.trading_plans tp where tp.user_id = auth.uid()),
    'plan_changes', coalesce((select jsonb_agg(to_jsonb(c)) from public.plan_changes c where c.user_id = auth.uid()), '[]'),
    'alert_feedback', coalesce((select jsonb_agg(to_jsonb(f)) from public.alert_feedback f where f.user_id = auth.uid()), '[]'),
    'check_ins', coalesce((select jsonb_agg(to_jsonb(c)) from public.check_ins c where c.user_id = auth.uid()), '[]'),
    'session_reviews', coalesce((select jsonb_agg(to_jsonb(s)) from public.session_reviews s where s.user_id = auth.uid()), '[]'),
    'protection_events', coalesce((select jsonb_agg(to_jsonb(e)) from public.protection_events e where e.user_id = auth.uid()), '[]')
  );
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
