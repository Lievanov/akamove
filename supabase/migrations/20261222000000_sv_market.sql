-- El Salvador market, the rest of backlog 007 phases 2–4 and 6.
--
-- 1. default_timezone(market): a studio with no `timezone` setting is on
--    its country's time (sv = America/El_Salvador). New sv studios get
--    the setting saved at creation.
-- 2. Automatic periods are named in the studio's language: "Noviembre
--    2026" for sv studios.
-- 3. One writer of a studio's plan, set_studio_plan(), used by Stripe and
--    Wompi alike. stripe_event becomes payment_event(provider, event_id).
-- 4. billing_details: who RitmoPass invoices (DTE). Copied onto each
--    wompi_payment, which also records the DTE once it's issued.
-- 5. email_log: one row per automatic email, so none is sent twice.
--
-- Deploy with the app: the Stripe webhook reads payment_event.

begin;

-- ── 1. Timezone per country ─────────────────────────────────────────

create function public.default_timezone(p_market text)
    returns text
    language sql immutable
as $$
    select case p_market when 'sv' then 'America/El_Salvador' else 'America/Indiana/Indianapolis' end;
$$;

create function public.studio_timezone(p_tenant_id uuid)
    returns text
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select coalesce(
        (select nullif(btrim(s.value #>> '{}'), '') from public.settings s
         where s.tenant_id = p_tenant_id and s.key = 'timezone'),
        public.default_timezone((select t.market from public.tenant t where t.id = p_tenant_id))
    );
$$;

create or replace function public.studio_today(p_tenant_id uuid)
    returns date
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select (now() at time zone public.studio_timezone(p_tenant_id))::date;
$$;

revoke execute on function public.studio_timezone(uuid) from public, anon, authenticated;
revoke execute on function public.studio_today(uuid) from public, anon, authenticated;

-- The app reads the setting itself, so sv studios always have one.
create function public.set_default_timezone()
    returns trigger
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    insert into public.settings (tenant_id, key, value)
    values (new.id, 'timezone', to_jsonb(public.default_timezone(new.market)))
    on conflict (tenant_id, key) do nothing;
    return new;
end;
$$;

revoke execute on function public.set_default_timezone() from public, anon, authenticated;

create trigger set_default_timezone after insert on public.tenant
    for each row when (new.market = 'sv') execute function public.set_default_timezone();

insert into public.settings (tenant_id, key, value)
select t.id, 'timezone', to_jsonb(public.default_timezone(t.market))
from public.tenant t
where t.market = 'sv'
on conflict (tenant_id, key) do nothing;

-- ── 2. Automatic period names ───────────────────────────────────────

drop function public.auto_period_name(date, text);

-- Same names as periodNameExample() in api/settings/settings.js.
create function public.auto_period_name(p_month date, p_format text, p_market text default 'us')
    returns text
    language sql immutable
as $$
    select case
        when p_format = 'year_month' then to_char(p_month, 'YYYY-MM')
        when p_market = 'sv' then
            case
                when p_format = 'short_month_year' then
                    (array['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'])[extract(month from p_month)::int]
                else
                    (array['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'])[extract(month from p_month)::int]
            end || to_char(p_month, ' YYYY')
        when p_format = 'short_month_year' then to_char(p_month, 'FMMon YYYY')
        else to_char(p_month, 'FMMonth YYYY')
    end;
$$;

revoke all on function public.auto_period_name(date, text, text) from public, anon;
grant execute on function public.auto_period_name(date, text, text) to authenticated;

-- As in 020; the name and the fallback timezone follow the country.
CREATE OR REPLACE FUNCTION public.auto_create_periods()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    t record;
    local_today date;
    target_month date;
    source_period_id uuid;
    new_period_id uuid;
    new_prices numeric[];
    created_count integer := 0;
begin
    for t in
        select
            tenant.id,
            tenant.market,
            (cfg.value ->> 'day')::integer as run_day,
            cfg.value ->> 'name_format' as name_format,
            coalesce(nullif(tz.value #>> '{}', ''), public.default_timezone(tenant.market)) as timezone
        from public.tenant
        join public.settings cfg
            on cfg.tenant_id = tenant.id and cfg.key = 'period_auto_create'
        left join public.settings tz
            on tz.tenant_id = tenant.id and tz.key = 'timezone'
        where (cfg.value ->> 'enabled')::boolean is true
          and tenant.plan in ('studio', 'pro studio')
          and not coalesce(tenant.trial_status = 'active' and tenant.trial_ends_at <= now(), false)
    loop
        begin
            local_today := (now() at time zone t.timezone)::date;
            if extract(day from local_today) < least(greatest(coalesce(t.run_day, 25), 1), 28) then
                continue;
            end if;

            target_month := (date_trunc('month', local_today) + interval '1 month')::date;

            -- Lock the studio's (studio, month) slot; a concurrent run waits
            -- here and then sees the row.
            perform pg_advisory_xact_lock(hashtext(t.id::text || target_month::text));
            if exists (
                select 1 from public.period_auto_run
                where tenant_id = t.id and month = target_month
            ) then
                continue;
            end if;

            if exists (
                select 1 from public.period
                where tenant_id = t.id
                  and start_date >= target_month
                  and start_date < (target_month + interval '1 month')::date
            ) then
                insert into public.period_auto_run (tenant_id, month, status)
                values (t.id, target_month, 'skipped_existing');
                continue;
            end if;

            -- Same "previous period" the New period form copies from.
            source_period_id := null;
            new_prices := null;
            select id, prices into source_period_id, new_prices
            from public.period
            where tenant_id = t.id
            order by created_at desc
            limit 1;

            if new_prices is null or cardinality(new_prices) = 0 then
                select coalesce(array_agg(p::numeric), '{}') into new_prices
                from public.settings s, jsonb_array_elements_text(
                    case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end
                ) as p
                where s.tenant_id = t.id and s.key = 'default_prices';
            end if;

            insert into public.period (tenant_id, name, start_date, end_date, prices)
            values (
                t.id,
                public.auto_period_name(target_month, t.name_format, t.market),
                target_month,
                (target_month + interval '1 month' - interval '1 day')::date,
                new_prices
            )
            returning id into new_period_id;

            if source_period_id is not null then
                insert into public.period_location_class
                    (period_id, location_id, class_id, day_of_week, class_time, sort_order, tenant_id)
                select new_period_id, location_id, class_id, day_of_week, class_time, sort_order, t.id
                from public.period_location_class
                where period_id = source_period_id;
            end if;

            insert into public.period_auto_run (tenant_id, month, period_id, status)
            values (t.id, target_month, new_period_id, 'created');

            created_count := created_count + 1;
        exception when others then
            raise warning 'auto_create_periods: tenant % failed: %', t.id, sqlerrm;
        end;
    end loop;

    return created_count;
end;
$function$
;

-- ── 3. One plan writer, one event log ───────────────────────────────

create function public.set_studio_plan(p_tenant_id uuid, p_plan text, p_convert_trial boolean default false)
    returns public.tenant
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    t public.tenant;
begin
    update public.tenant
    set plan = p_plan,
        trial_status = case when p_convert_trial and trial_status = 'active' then 'converted' else trial_status end,
        updated_at = now()
    where id = p_tenant_id
    returning * into t;
    return t;
end;
$$;

comment on function public.set_studio_plan(uuid, text, boolean) is
    'The only writer of tenant.plan for studios that pay (Stripe or Wompi). Called by the provider functions, never by clients.';

revoke execute on function public.set_studio_plan(uuid, text, boolean) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apply_stripe_subscription(p_tenant_id uuid, p_customer_id text, p_subscription_id text, p_status text, p_price_id text, p_plan text, p_interval text, p_current_period_end timestamp with time zone, p_cancel_at_period_end boolean, p_scheduled_plan text DEFAULT NULL::text, p_scheduled_interval text DEFAULT NULL::text, p_scheduled_change_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_latest_invoice_url text DEFAULT NULL::text)
 RETURNS tenant
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    t public.tenant;
    b public.tenant_billing;
    live_statuses constant text[] := array['incomplete', 'trialing', 'active', 'past_due', 'paused'];
    new_plan text;
    new_trial_status text;
begin
    select * into t from public.tenant where id = p_tenant_id for update;
    if not found then
        raise exception 'tenant_not_found';
    end if;

    if t.billing_exempt then
        raise exception 'billing_exempt';
    end if;

    select * into b from public.tenant_billing where tenant_id = p_tenant_id;

    -- A late event about an older subscription (e.g. the one they
    -- cancelled before resubscribing) must not override the live one.
    if b.stripe_subscription_id is not null
       and b.stripe_subscription_id <> p_subscription_id
       and b.status = any (live_statuses)
       and not (p_status = any (live_statuses)) then
        return t;
    end if;

    insert into public.tenant_billing (
        tenant_id, stripe_customer_id, stripe_subscription_id, status,
        stripe_price_id, plan, billing_interval, current_period_end,
        cancel_at_period_end, scheduled_plan, scheduled_interval,
        scheduled_change_at, latest_invoice_url, updated_at
    )
    values (
        p_tenant_id, p_customer_id, p_subscription_id, p_status,
        p_price_id, p_plan, p_interval, p_current_period_end,
        coalesce(p_cancel_at_period_end, false), p_scheduled_plan,
        p_scheduled_interval, p_scheduled_change_at, p_latest_invoice_url, now()
    )
    on conflict (tenant_id) do update set
        stripe_customer_id = excluded.stripe_customer_id,
        stripe_subscription_id = excluded.stripe_subscription_id,
        status = excluded.status,
        stripe_price_id = excluded.stripe_price_id,
        plan = excluded.plan,
        billing_interval = excluded.billing_interval,
        current_period_end = excluded.current_period_end,
        cancel_at_period_end = excluded.cancel_at_period_end,
        scheduled_plan = excluded.scheduled_plan,
        scheduled_interval = excluded.scheduled_interval,
        scheduled_change_at = excluded.scheduled_change_at,
        latest_invoice_url = excluded.latest_invoice_url,
        updated_at = now();

    new_trial_status := case
        when p_status in ('trialing', 'active', 'past_due') and t.trial_status = 'active' then 'converted'
        else t.trial_status
    end;

    new_plan := case
        when p_status in ('active', 'past_due') then p_plan
        when p_status = 'trialing' and new_trial_status = 'converted' then 'pro studio'
        when p_status = 'trialing' then p_plan
        when p_status in ('canceled', 'unpaid', 'incomplete_expired') then 'starter'
        else t.plan
    end;

    return public.set_studio_plan(p_tenant_id, new_plan, new_trial_status = 'converted');
end;
$function$
;

CREATE OR REPLACE FUNCTION public.apply_wompi_payment(p_payment_id uuid, p_transaction_id text, p_amount numeric)
 RETURNS wompi_billing
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

    perform public.set_studio_plan(p.tenant_id, p.plan, true);

    return b;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.apply_wompi_upgrade(p_tenant_id uuid, p_plan text, p_difference numeric)
 RETURNS wompi_billing
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

    perform public.set_studio_plan(p_tenant_id, p_plan);
    return b;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sweep_wompi_billing()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    swept integer;
begin
    with lapsed as (
        delete from public.wompi_billing b
        where public.wompi_billing_state(b) = 'lapsed'
        returning b.tenant_id
    )
    select count(public.set_studio_plan(t.id, 'starter')) into swept
    from lapsed
    join public.tenant t on t.id = lapsed.tenant_id
    where not t.billing_exempt;
    return swept;
end;
$function$
;

alter table public.stripe_event rename to payment_event;
alter table public.payment_event rename column id to event_id;
alter table public.payment_event add column provider text not null default 'stripe'
    check (provider in ('stripe', 'wompi', 'n1co'));
alter table public.payment_event alter column provider drop default;
alter table public.payment_event drop constraint stripe_event_pkey;
alter table public.payment_event add primary key (provider, event_id);

comment on table public.payment_event is
    'Provider webhook events seen (Stripe event id, N1co event id). processed_at null = not yet (or not successfully) handled. Wompi has no event id: its payments are idempotent by transaction. Service role only.';

-- ── 4. Who we invoice ───────────────────────────────────────────────

create table public.billing_details (
    tenant_id uuid primary key references public.tenant (id) on delete cascade,
    -- 'factura' = final consumer, 'credito_fiscal' = registered for IVA.
    document_type text not null default 'factura' check (document_type in ('factura', 'credito_fiscal')),
    legal_name text not null check (btrim(legal_name) <> ''),
    tax_id text not null check (btrim(tax_id) <> ''),
    nrc text,
    activity text,
    address text not null check (btrim(address) <> ''),
    email text not null check (email like '%_@_%'),
    updated_at timestamptz not null default now(),
    constraint billing_details_credito_fiscal
        check (document_type = 'factura' or (nullif(btrim(nrc), '') is not null and nullif(btrim(activity), '') is not null))
);

comment on table public.billing_details is
    'sv studios: who the DTE for their RitmoPass payments goes to. tax_id = NIT (or DUI). Admins only.';

alter table public.billing_details enable row level security;
create policy "tenant admins select" on public.billing_details for select
    using (public.has_tenant_role(tenant_id, array['admin']));
create policy "tenant admins insert" on public.billing_details for insert
    with check (public.has_tenant_role(tenant_id, array['admin']));
create policy "tenant admins update" on public.billing_details for update
    using (public.has_tenant_role(tenant_id, array['admin']))
    with check (public.has_tenant_role(tenant_id, array['admin']));

revoke all on table public.billing_details from anon, authenticated;
grant select, insert, update on table public.billing_details to authenticated;
grant all on table public.billing_details to service_role;

alter table public.wompi_payment
    add column billing_details jsonb,
    add column dte_number text,
    add column dte_issued_at timestamptz;

comment on column public.wompi_payment.billing_details is
    'billing_details as they were when the link was made: what the DTE must say.';

-- Paid and not invoiced yet (docs/runbooks/dte.md).
create index wompi_payment_dte_pending_idx on public.wompi_payment (paid_at)
    where paid_at is not null and dte_issued_at is null;

-- ── 5. Automatic emails ─────────────────────────────────────────────

create table public.email_log (
    -- e.g. studio-due-soon:<tenant>:<paid_through date>:<recipient>
    key text primary key,
    recipient text not null,
    sent_at timestamptz not null default now()
);

comment on table public.email_log is 'Automatic emails sent; the key stops a second copy. Service role only.';

alter table public.email_log enable row level security;
revoke all on table public.email_log from anon, authenticated;
grant all on table public.email_log to service_role;

commit;
