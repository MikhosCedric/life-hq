-- Life HQ initial schema. DRAFT: not applied yet.
-- Every row belongs to one user. Money is stored as integer centavos.

create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind text not null check (kind in ('cash', 'bank', 'ewallet')),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  kind text not null check (kind in ('expense', 'income')),
  keywords text[] not null default '{}',  -- quick-capture matching, e.g. {lunch,jollibee}
  unique (user_id, name, kind)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  amount_cents bigint not null check (amount_cents > 0),
  category_id uuid references categories on delete set null,
  account_id uuid references accounts on delete set null,
  note text not null default '',
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on transactions (user_id, occurred_at desc);

create table budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category_id uuid references categories on delete cascade,  -- null = overall budget
  period text not null check (period in ('weekly', 'monthly')),
  amount_cents bigint not null check (amount_cents > 0),
  unique nulls not distinct (user_id, category_id, period)
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  amount_cents bigint not null check (amount_cents > 0),
  cadence text not null check (cadence in ('weekly', 'monthly', 'yearly')),
  next_due date not null,
  category_id uuid references categories on delete set null,
  active boolean not null default true
);

create table savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  target_cents bigint not null check (target_cents > 0),
  saved_cents bigint not null default 0 check (saved_cents >= 0),
  deadline date,
  created_at timestamptz not null default now()
);

create table exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  unique (user_id, name)
);

-- One row per performed set; "bench 60x5x3" inserts three rows.
create table workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  exercise_id uuid not null references exercises on delete cascade,
  weight_kg numeric(6,2) not null check (weight_kg >= 0),
  reps smallint not null check (reps > 0),
  performed_at timestamptz not null default now()
);
create index on workout_sets (user_id, exercise_id, performed_at desc);

-- One check-in per user per day; capture upserts, so repeats converge.
create table checkins (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  sleep_hours numeric(3,1) check (sleep_hours between 0 and 24),
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5),
  primary key (user_id, day)
);

-- Row-level security: each user reads and writes only their own rows.
do $$
declare t text;
begin
  foreach t in array array['accounts','categories','transactions','budgets','subscriptions',
                           'savings_goals','exercises','workout_sets','checkins'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I for all to authenticated
                    using (user_id = (select auth.uid()))
                    with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
