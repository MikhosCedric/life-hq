-- Atomic server-side operations, so double clicks and network blips can't half-apply.
-- All functions are SECURITY INVOKER: RLS still limits them to the caller's rows.

-- Bills keep their day of month: a bill due on the 31st lands on the last day of short months.
alter table subscriptions add column due_day smallint check (due_day between 1 and 31);
update subscriptions set due_day = extract(day from next_due);
alter table subscriptions alter column due_day set not null;

create or replace function next_due_date(cur date, cadence text, due_day smallint)
returns date language sql immutable set search_path = public as $$
  select case cadence
    when 'weekly' then cur + 7
    else (
      with m as (
        select date_trunc('month', cur + case cadence when 'monthly' then interval '1 month' else interval '1 year' end)::date as first
      )
      select first + (least(due_day::int, extract(day from (first + interval '1 month - 1 day'))::int) - 1) from m
    )
  end
$$;

-- Logs the payment and moves the due date in one transaction. Returns the new transaction id.
create or replace function pay_subscription(sub_id uuid, category uuid)
returns uuid language plpgsql security invoker set search_path = public as $$
declare s subscriptions; txn uuid;
begin
  select * into s from subscriptions where id = sub_id for update;
  if not found then raise exception 'subscription not found'; end if;
  insert into transactions (kind, amount_cents, note, category_id)
  values ('expense', s.amount_cents, s.name, category) returning id into txn;
  update subscriptions set next_due = next_due_date(s.next_due, s.cadence, s.due_day) where id = sub_id;
  return txn;
end $$;

-- Undoes pay_subscription: removes the payment and restores the previous due date.
create or replace function unpay_subscription(sub_id uuid, txn uuid, prev_due date)
returns void language sql security invoker set search_path = public as $$
  delete from transactions where id = txn;
  update subscriptions set next_due = prev_due where id = sub_id;
$$;

-- Adds (or with a negative amount, withdraws) atomically. Returns how much actually moved.
create or replace function deposit_goal(goal_id uuid, amount bigint)
returns bigint language plpgsql security invoker set search_path = public as $$
declare before bigint; after bigint;
begin
  select saved_cents into before from savings_goals where id = goal_id for update;
  if not found then raise exception 'goal not found'; end if;
  after := greatest(0, before + amount);
  update savings_goals set saved_cents = after where id = goal_id;
  return after - before;
end $$;

-- Heaviest weight per exercise before a cutoff (the client passes local midnight).
create or replace function exercise_bests(before timestamptz)
returns table (exercise text, best numeric) language sql stable security invoker set search_path = public as $$
  select e.name, max(w.weight_kg)
  from workout_sets w join exercises e on e.id = w.exercise_id
  where w.performed_at < before
  group by e.name
$$;
