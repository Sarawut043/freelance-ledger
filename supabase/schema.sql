-- Freelance Flow — Supabase setup
-- Run this whole file in Supabase Dashboard > SQL Editor.
-- All ledger rows and uploaded receipt files are private to their owner.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username = lower(username) and username ~ '^[a-z0-9_-]{3,24}$'),
  display_name text not null default 'Freelancer',
  bio text not null default '',
  public_enabled boolean not null default false,
  public_show_income boolean not null default true,
  public_show_expense boolean not null default false,
  public_show_work boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  title text not null,
  category text not null,
  amount numeric(14,2) not null check (amount > 0),
  entry_date date not null default current_date,
  client_name text not null default '',
  project_name text not null default '',
  payment_method text not null default 'โอนเงิน',
  notes text not null default '',
  receipt_number text not null default '',
  receipt_path text,
  receipt_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ledger_entries_user_date_idx on public.ledger_entries(user_id, entry_date desc);
create index if not exists ledger_entries_user_kind_idx on public.ledger_entries(user_id, kind);

-- Automatically create a private profile for each new auth account.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_base text;
begin
  v_name := coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(coalesce(new.email, 'freelancer'), '@', 1));
  v_base := lower(regexp_replace(v_name, '[^a-zA-Z0-9_-]', '', 'g'));
  if length(v_base) < 3 then v_base := 'freelancer'; end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, left(v_base, 16) || '-' || substr(new.id::text, 1, 6), v_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_freelanceflow on auth.users;
create trigger on_auth_user_created_freelanceflow
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.ledger_entries enable row level security;

-- Profiles can be read and changed only by their owner.
drop policy if exists "profile owner select" on public.profiles;
create policy "profile owner select" on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists "profile owner insert" on public.profiles;
create policy "profile owner insert" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "profile owner update" on public.profiles;
create policy "profile owner update" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Ledger data is fully private to the account owner.
drop policy if exists "ledger owner select" on public.ledger_entries;
create policy "ledger owner select" on public.ledger_entries for select to authenticated using (auth.uid() = user_id);
drop policy if exists "ledger owner insert" on public.ledger_entries;
create policy "ledger owner insert" on public.ledger_entries for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "ledger owner update" on public.ledger_entries;
create policy "ledger owner update" on public.ledger_entries for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "ledger owner delete" on public.ledger_entries;
create policy "ledger owner delete" on public.ledger_entries for delete to authenticated using (auth.uid() = user_id);

-- A private Storage bucket for receipts and payment slips.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "receipt owner read" on storage.objects;
create policy "receipt owner read" on storage.objects for select to authenticated
using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "receipt owner insert" on storage.objects;
create policy "receipt owner insert" on storage.objects for insert to authenticated
with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "receipt owner update" on storage.objects;
create policy "receipt owner update" on storage.objects for update to authenticated
using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "receipt owner delete" on storage.objects;
create policy "receipt owner delete" on storage.objects for delete to authenticated
using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Public profile API: returns only aggregate totals and the fields the owner has enabled.
-- It never returns transaction-by-transaction expense details or receipt storage paths.
create or replace function public.get_public_profile(p_username text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  p public.profiles%rowtype;
  v_income numeric(14,2) := 0;
  v_expense numeric(14,2) := 0;
  v_work jsonb := '[]'::jsonb;
  v_monthly jsonb := '[]'::jsonb;
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_daily jsonb := '[]'::jsonb;
  v_yearly jsonb := '[]'::jsonb;
begin
  select * into p
  from public.profiles
  where username = lower(trim(p_username)) and public_enabled = true
  limit 1;

  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  if p.public_show_income then
    select coalesce(sum(amount), 0) into v_income
    from public.ledger_entries where user_id = p.id and kind = 'income';
  end if;

  if p.public_show_expense then
    select coalesce(sum(amount), 0) into v_expense
    from public.ledger_entries where user_id = p.id and kind = 'expense';
  end if;

  if p.public_show_work then
    select coalesce(jsonb_agg(item order by item->>'entry_date' desc), '[]'::jsonb) into v_work
    from (
      select jsonb_build_object(
        'project_name', project_name,
        'title', title,
        'entry_date', entry_date,
        'client_name', nullif(client_name, ''),
        'amount', case when p.public_show_income then amount else null end
      ) as item
      from public.ledger_entries
      where user_id = p.id and kind = 'income' and (project_name <> '' or title <> '')
      order by entry_date desc
      limit 30
    ) works;
  end if;

  if p.public_show_income or p.public_show_expense then
    select coalesce(jsonb_agg(jsonb_build_object(
      'month', to_char(month_start, 'YYYY-MM'),
      'label', to_char(month_start, 'Mon'),
      'income', case when p.public_show_income then coalesce(mi.total, 0) else 0 end,
      'expense', case when p.public_show_expense then coalesce(me.total, 0) else 0 end
    ) order by month_start), '[]'::jsonb)
    into v_monthly
    from generate_series(
      date_trunc('year', v_today)::timestamp,
      date_trunc('month', v_today)::timestamp,
      interval '1 month'
    ) as g(month_start)
    left join (
      select date_trunc('month', entry_date)::date as m, sum(amount) as total
      from public.ledger_entries where user_id = p.id and kind = 'income'
      group by 1
    ) mi on mi.m = g.month_start::date
    left join (
      select date_trunc('month', entry_date)::date as m, sum(amount) as total
      from public.ledger_entries where user_id = p.id and kind = 'expense'
      group by 1
    ) me on me.m = g.month_start::date;

    select coalesce(jsonb_agg(jsonb_build_object(
      'day', day_start::date,
      'label', to_char(day_start, 'DD'),
      'income', case when p.public_show_income then coalesce(d.income, 0) else 0 end,
      'expense', case when p.public_show_expense then coalesce(d.expense, 0) else 0 end
    ) order by day_start), '[]'::jsonb)
    into v_daily
    from generate_series(
      date_trunc('month', v_today)::timestamp,
      v_today::timestamp,
      interval '1 day'
    ) as g(day_start)
    left join (
      select entry_date, sum(amount) filter (where kind = 'income') as income,
             sum(amount) filter (where kind = 'expense') as expense
      from public.ledger_entries
      where user_id = p.id and entry_date >= date_trunc('month', v_today)::date and entry_date <= v_today
      group by entry_date
    ) d on d.entry_date = g.day_start::date;

    select coalesce(jsonb_agg(jsonb_build_object(
      'year', y.year_key,
      'label', y.year_key,
      'income', case when p.public_show_income then coalesce(y.income, 0) else 0 end,
      'expense', case when p.public_show_expense then coalesce(y.expense, 0) else 0 end
    ) order by y.year_key), '[]'::jsonb)
    into v_yearly
    from (
      select extract(year from entry_date)::integer as year_key,
             sum(amount) filter (where kind = 'income') as income,
             sum(amount) filter (where kind = 'expense') as expense
      from public.ledger_entries
      where user_id = p.id
      group by extract(year from entry_date)
    ) y;
  end if;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'username', p.username,
      'display_name', p.display_name,
      'bio', p.bio,
      'public_show_income', p.public_show_income,
      'public_show_expense', p.public_show_expense,
      'public_show_work', p.public_show_work
    ),
    'totals', jsonb_build_object(
      'income', case when p.public_show_income then v_income else null end,
      'expense', case when p.public_show_expense then v_expense else null end,
      'net', case when p.public_show_income and p.public_show_expense then v_income - v_expense else null end
    ),
    'daily', v_daily,
    'monthly', v_monthly,
    'yearly', v_yearly,
    'work', v_work
  );
end;
$$;

revoke all on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to anon, authenticated;

-- Keep PostgREST access limited to the intended app tables.
grant select, insert, update, delete on public.ledger_entries to authenticated;
grant select, insert, update on public.profiles to authenticated;


-- Business identity fields used on receipts and VAT invoices.
alter table public.profiles add column if not exists business_name text not null default '';
alter table public.profiles add column if not exists business_tax_id text not null default '';
alter table public.profiles add column if not exists business_address text not null default '';
alter table public.profiles add column if not exists business_branch text not null default 'สำนักงานใหญ่';
alter table public.profiles add column if not exists business_phone text not null default '';
alter table public.profiles add column if not exists business_email text not null default '';
alter table public.profiles add column if not exists vat_registered boolean not null default false;
