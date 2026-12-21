-- Wompi billing for El Salvador studios (backlog 007, phase 4).
--
-- A studio's market ('us' | 'sv') is fixed when it's created. 'us'
-- studios keep paying RitmoPass through Stripe (tenant_billing,
-- apply_stripe_subscription — unchanged). 'sv' studios pay through Wompi,
-- which only offers payment links: there is no card on file and nothing
-- charges by itself, so a studio *prepays* a month or a year at a time.
--
--   wompi_billing   one row per studio that has paid: plan, interval and
--                   paid_through. Written only by the functions below.
--   wompi_payment   one row per payment link we create. Its id is the
--                   reference Wompi sends back (identificadorEnlaceComercio)
--                   so the webhook knows what was paid for.
--
-- After paid_through:
--   +0 … +10 days        grace: full access, banners ask to pay
--   +10 days … +1 month  read-only: the studio's data can't be changed
--   after that           Starter (sweep_wompi_billing); data is kept
-- A cancelled membership skips grace and goes to Starter at paid_through.
--
-- Upgrades apply at once; the prorated difference ("test period") is
-- added to the next renewal's link. Downgrades and interval changes
-- apply at the next renewal.

-- ── Market ──────────────────────────────────────────────────────────

alter table public.tenant
    add column market text not null default 'us'
    constraint tenant_market_check check (market in ('us', 'sv'));

comment on column public.tenant.market is
    'us = English + Stripe, sv = Spanish + Wompi. Set at creation from the domain; users can''t change it (no column UPDATE grant).';

-- create_tenant_and_admin gains p_market (default 'us').
drop function public.create_tenant_and_admin(text, text, boolean, text);

create function public.create_tenant_and_admin(
    p_name text,
    p_plan text default 'starter',
    p_trial boolean default false,
    p_trial_code text default null,
    p_market text default 'us'
) returns public.tenant
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    new_tenant public.tenant;
    v_trial_days integer := 14;
    v_code text := nullif(upper(btrim(coalesce(p_trial_code, ''))), '');
    v_market text := coalesce(p_market, 'us');
begin
    if auth.uid() is null then
        raise exception 'must be authenticated to create a tenant';
    end if;

    if p_name is null or btrim(p_name) = '' then
        raise exception 'tenant name is required';
    end if;

    if v_market not in ('us', 'sv') then
        raise exception 'invalid market: %', v_market;
    end if;

    if not p_trial then
        if p_plan not in ('starter', 'studio', 'pro studio') then
            raise exception 'invalid plan: %', p_plan;
        end if;

        -- Paid plans start once the first payment lands; until then, Starter.
        insert into public.tenant (name, plan, market)
        values (btrim(p_name), 'starter', v_market)
        returning * into new_tenant;
    else
        if exists (select 1 from public.trial_usage where user_id = auth.uid()) then
            raise exception 'trial_already_used';
        end if;

        if v_code is not null then
            v_trial_days := public.consume_trial_code(v_code);
        end if;

        insert into public.tenant (name, plan, trial_status, trial_started_at, trial_ends_at, trial_code, market)
        values (
            btrim(p_name),
            'pro studio',
            'active',
            now(),
            now() + make_interval(days => v_trial_days),
            v_code,
            v_market
        )
        returning * into new_tenant;

        insert into public.trial_usage (user_id, tenant_id)
        values (auth.uid(), new_tenant.id);
    end if;

    insert into public.user_tenant (user_id, tenant_id, role)
    values (auth.uid(), new_tenant.id, 'admin');

    return new_tenant;
end;
$$;

comment on function public.create_tenant_and_admin(text, text, boolean, text, text) is
    'Atomically creates a tenant and makes the calling user its admin. p_trial starts a 14-day Pro Studio trial (one per user); otherwise the studio starts on Starter whatever p_plan says — paid plans come from Stripe Checkout (us) or a Wompi payment (sv). p_market comes from the domain the studio was created on.';

revoke execute on function public.create_tenant_and_admin(text, text, boolean, text, text) from public, anon;
grant execute on function public.create_tenant_and_admin(text, text, boolean, text, text) to authenticated;

-- ── Tables ──────────────────────────────────────────────────────────

create table public.wompi_billing (
    tenant_id uuid primary key references public.tenant (id) on delete cascade,
    plan text not null check (plan in ('studio', 'pro studio')),
    billing_interval text not null check (billing_interval in ('month', 'year')),
    period_started_at timestamptz not null,
    paid_through timestamptz not null,
    test_period_amount numeric(10, 2) not null default 0 check (test_period_amount >= 0),
    scheduled_plan text check (scheduled_plan in ('studio', 'pro studio')),
    scheduled_interval text check (scheduled_interval in ('month', 'year')),
    cancel_at_period_end boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

comment on table public.wompi_billing is
    'sv studios: what they have prepaid through Wompi. test_period_amount = upgrade differences owed, added to the next renewal. Service role / functions only; admins can read their own.';

create table public.wompi_payment (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    plan text not null check (plan in ('studio', 'pro studio')),
    billing_interval text not null check (billing_interval in ('month', 'year')),
    plan_amount numeric(10, 2) not null,
    test_period_amount numeric(10, 2) not null default 0,
    amount numeric(10, 2) not null check (amount > 0),
    link_id text,
    link_url text,
    created_by uuid references auth.users (id) on delete set null,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    paid_at timestamptz,
    transaction_id text unique,
    paid_amount numeric(10, 2),
    paid_through_after timestamptz
);

create index wompi_payment_tenant_idx on public.wompi_payment (tenant_id, created_at desc);

comment on table public.wompi_payment is
    'One Wompi payment link we created (id = identificadorEnlaceComercio). paid_at is set by apply_wompi_payment once Wompi confirms it.';

alter table public.wompi_billing enable row level security;
alter table public.wompi_payment enable row level security;

create policy "tenant admins can select wompi billing" on public.wompi_billing
    for select using (public.has_tenant_role(tenant_id, array['admin']));
create policy "tenant admins can select wompi payments" on public.wompi_payment
    for select using (public.has_tenant_role(tenant_id, array['admin']));

revoke all on table public.wompi_billing from anon, authenticated;
revoke all on table public.wompi_payment from anon, authenticated;
grant select on table public.wompi_billing to authenticated;
grant select on table public.wompi_payment to authenticated;
grant all on table public.wompi_billing to service_role;
grant all on table public.wompi_payment to service_role;

-- ── State ───────────────────────────────────────────────────────────

-- 'active' | 'grace' | 'read_only' | 'lapsed' for a billing row at p_now.
create function public.wompi_billing_state(b public.wompi_billing, p_now timestamptz default now())
    returns text
    language sql stable
    set search_path to 'public', 'pg_temp'
as $$
    select case
        when p_now < b.paid_through then 'active'
        when b.cancel_at_period_end then 'lapsed'
        when p_now < b.paid_through + interval '10 days' then 'grace'
        when p_now < b.paid_through + interval '10 days' + interval '1 month' then 'read_only'
        else 'lapsed'
    end;
$$;

create function public.tenant_is_read_only(p_tenant_id uuid)
    returns boolean
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select exists (
        select 1 from public.wompi_billing b
        where b.tenant_id = p_tenant_id
          and public.wompi_billing_state(b) = 'read_only'
    );
$$;

revoke execute on function public.tenant_is_read_only(uuid) from public, anon;
grant execute on function public.tenant_is_read_only(uuid) to authenticated;

-- What every member of the studio (staff too) sees in the payment
-- banners: state and dates, no amounts. Null for non-members and for
-- studios without Wompi billing.
create function public.studio_billing_notice(p_tenant_id uuid)
    returns table (state text, paid_through timestamptz, read_only_from timestamptz, starter_from timestamptz, cancel_at_period_end boolean)
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select public.wompi_billing_state(b),
           b.paid_through,
           b.paid_through + interval '10 days',
           case when b.cancel_at_period_end then b.paid_through
                else b.paid_through + interval '10 days' + interval '1 month' end,
           b.cancel_at_period_end
    from public.wompi_billing b
    where b.tenant_id = p_tenant_id
      and public.is_tenant_member(p_tenant_id);
$$;

revoke execute on function public.studio_billing_notice(uuid) from public, anon;
grant execute on function public.studio_billing_notice(uuid) to authenticated;

-- ── Read-only guard ─────────────────────────────────────────────────
-- A trigger rather than RLS so it also covers SECURITY DEFINER RPCs
-- (record_punch, the check-in functions). Only requests from signed-in
-- users are blocked; the service role and jobs (no JWT) still write.

create function public.guard_read_only_tenant()
    returns trigger
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
begin
    if coalesce(auth.jwt() ->> 'role', '') not in ('authenticated', 'anon') then
        return coalesce(new, old);
    end if;

    v_tenant := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;
    if v_tenant is null or not public.tenant_is_read_only(v_tenant) then
        return coalesce(new, old);
    end if;

    -- A student signing in links their record (link_student_account):
    -- that only sets profile_id and must keep working.
    if tg_table_name = 'student' and tg_op = 'UPDATE'
       and (to_jsonb(new) - 'profile_id') = (to_jsonb(old) - 'profile_id') then
        return new;
    end if;

    raise exception 'studio_read_only' using errcode = 'P0001',
        hint = 'The studio''s Wompi payment is overdue; pay to unlock it.';
end;
$$;

do $$
declare
    t text;
begin
    foreach t in array array[
        'class', 'class_type', 'event_payment', 'events', 'instructors', 'location',
        'notes', 'payment', 'period', 'period_location_class', 'private_lesson_logs',
        'private_lessons', 'punch_pass', 'punch_pass_entry', 'punch_pass_type',
        'settings', 'student', 'tenant_invite', 'user_credit_balances'
    ] loop
        execute format(
            'create trigger guard_read_only before insert or update or delete on public.%I
             for each row execute function public.guard_read_only_tenant()', t);
    end loop;
end;
$$;

-- ── Writers (service role only) ─────────────────────────────────────

-- The webhook (or the return-page check) confirmed a payment: extend
-- paid_through by its interval. Counted from the current paid_through
-- while the studio is active or in grace, so an early renewal loses no
-- days; from now once it reached read-only or Starter (those days
-- aren't charged). Idempotent per transaction.
create function public.apply_wompi_payment(p_payment_id uuid, p_transaction_id text, p_amount numeric)
    returns public.wompi_billing
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    p public.wompi_payment;
    t public.tenant;
    b public.wompi_billing;
    v_base timestamptz;
    v_through timestamptz;
begin
    select * into p from public.wompi_payment where id = p_payment_id for update;
    if not found then
        raise exception 'payment_not_found';
    end if;

    if p.paid_at is not null then
        if p.transaction_id = p_transaction_id then
            select * into b from public.wompi_billing where tenant_id = p.tenant_id;
            return b;
        end if;
        raise exception 'payment_already_applied';
    end if;

    if p_amount is null or p_amount < p.amount then
        raise exception 'amount_mismatch';
    end if;

    select * into t from public.tenant where id = p.tenant_id for update;
    if t.billing_exempt then
        raise exception 'billing_exempt';
    end if;

    select * into b from public.wompi_billing where tenant_id = p.tenant_id for update;

    v_base := case
        when b.tenant_id is null then now()
        when public.wompi_billing_state(b) in ('active', 'grace') then b.paid_through
        else now()
    end;
    v_through := v_base + case when p.billing_interval = 'year' then interval '1 year' else interval '1 month' end;

    insert into public.wompi_billing (
        tenant_id, plan, billing_interval, period_started_at, paid_through,
        test_period_amount, scheduled_plan, scheduled_interval, cancel_at_period_end
    ) values (
        p.tenant_id, p.plan, p.billing_interval, v_base, v_through, 0, null, null, false
    )
    on conflict (tenant_id) do update set
        plan = excluded.plan,
        billing_interval = excluded.billing_interval,
        period_started_at = excluded.period_started_at,
        paid_through = excluded.paid_through,
        -- Upgrades made after this link was created are still owed.
        test_period_amount = greatest(0, wompi_billing.test_period_amount - p.test_period_amount),
        scheduled_plan = null,
        scheduled_interval = null,
        cancel_at_period_end = false,
        updated_at = now()
    returning * into b;

    update public.wompi_payment
    set paid_at = now(), transaction_id = p_transaction_id, paid_amount = p_amount, paid_through_after = v_through
    where id = p.id;

    update public.tenant
    set plan = p.plan,
        trial_status = case when trial_status = 'active' then 'converted' else trial_status end,
        updated_at = now()
    where id = p.tenant_id;

    return b;
end;
$$;

-- An upgrade: the plan changes now and the prorated difference is owed
-- with the next renewal.
create function public.apply_wompi_upgrade(p_tenant_id uuid, p_plan text, p_difference numeric)
    returns public.wompi_billing
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    b public.wompi_billing;
begin
    if p_plan not in ('studio', 'pro studio') then
        raise exception 'invalid plan: %', p_plan;
    end if;

    update public.wompi_billing
    set plan = p_plan,
        test_period_amount = test_period_amount + greatest(0, coalesce(p_difference, 0)),
        scheduled_plan = null,
        cancel_at_period_end = false,
        updated_at = now()
    where tenant_id = p_tenant_id
    returning * into b;
    if not found then
        raise exception 'no_wompi_billing';
    end if;

    update public.tenant set plan = p_plan, updated_at = now() where id = p_tenant_id;
    return b;
end;
$$;

-- Daily: studios past their read-only month (or a cancelled membership
-- past paid_through) move to Starter. Their data stays.
create function public.sweep_wompi_billing()
    returns integer
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    swept integer;
begin
    with lapsed as (
        delete from public.wompi_billing b
        where public.wompi_billing_state(b) = 'lapsed'
        returning b.tenant_id
    )
    update public.tenant t
    set plan = 'starter', updated_at = now()
    from lapsed
    where t.id = lapsed.tenant_id and not t.billing_exempt;

    get diagnostics swept = row_count;
    return swept;
end;
$$;

revoke execute on function public.apply_wompi_payment(uuid, text, numeric) from public, anon, authenticated;
revoke execute on function public.apply_wompi_upgrade(uuid, text, numeric) from public, anon, authenticated;
revoke execute on function public.sweep_wompi_billing() from public, anon, authenticated;
revoke execute on function public.guard_read_only_tenant() from public, anon, authenticated;
grant execute on function public.apply_wompi_payment(uuid, text, numeric) to service_role;
grant execute on function public.apply_wompi_upgrade(uuid, text, numeric) to service_role;
grant execute on function public.sweep_wompi_billing() to service_role;
