-- Schema review, 2026-12-23 (backlog 009): fixes wrong results, speeds up
-- the lists, and drops what nothing uses.
--
-- 1. Views return tenant_id, and "latest period" is each studio's own.
--    Before, someone in two studios saw both studios' rows in one list.
-- 2. Policies look up the user's studios once per query, not once per row.
-- 3. A class with history is archived instead of deleted.
-- 4. Event payments and private lessons record a payment method.
-- 5. Deleting a studio deletes its data.
--
-- Run it together with the deploy that contains it: the app filters the
-- views by tenant_id.

begin;

-- ── Views out of the way (recreated below) ──────────────────────────

drop view public.students_by_last_payments_view;       -- unused
drop materialized view public.student_credit_balance;  -- unused
drop view public.active_vs_nonactive_students_view;    -- counted payments, not students
drop view public.all_students_by_last_payments_view;
drop view public.class_period_student_count;
drop view public.classes_by_student_view;
drop view public.filtered_payment_view;
drop view public.payment_by_student_view;
drop view public.private_lessons_view;
drop view public.student_count_by_period_id;

-- ── Unused ──────────────────────────────────────────────────────────

-- An older credit system; credit lives in student.credit.
drop table public.user_credit_balances;
alter table public.payment drop column is_credit, drop column notes;
alter table public.student drop column classes;
alter table public.period drop column classes, drop column is_current;

-- ── Columns ─────────────────────────────────────────────────────────

-- The default was a random id, which never matches a period.
alter table public.payment alter column period_id drop default;

-- real can't hold cents exactly (49.99 → 49.9900017).
alter table public.student alter column credit type numeric(10, 2);

alter table public.event_payment add column payment_method text;
alter table public.private_lessons add column payment_method text;

alter table public.class add column archived_at timestamptz;

-- class.class_type was an integer with no link to class_type.id (bigint).
alter table public.class alter column class_type type bigint;
update public.class c set class_type = null
where class_type is not null and not exists (select 1 from public.class_type t where t.id = c.class_type);
alter table public.class add constraint class_class_type_fkey
    foreign key (class_type) references public.class_type (id);

-- ── Deleting a studio deletes its data ──────────────────────────────

-- Newer tables already did this; the older ones blocked it. Only the
-- service role can delete a tenant.
do $$
declare
    fk record;
begin
    for fk in
        select conrelid::regclass as tbl, conname
        from pg_constraint
        where contype = 'f' and confrelid = 'public.tenant'::regclass and confdeltype = 'a'
    loop
        execute format('alter table %s drop constraint %I', fk.tbl, fk.conname);
        execute format(
            'alter table %s add constraint %I foreign key (tenant_id) references public.tenant (id) on delete cascade',
            fk.tbl, fk.conname);
    end loop;
end;
$$;

-- ── Indexes ─────────────────────────────────────────────────────────

create index payment_tenant_created_idx on public.payment (tenant_id, created_at desc);
create index payment_period_id_idx on public.payment (period_id);
create index payment_student_id_idx on public.payment (student_id);
create index period_location_class_period_id_idx on public.period_location_class (period_id);
create index event_payment_event_id_idx on public.event_payment (event_id);
create index private_lesson_logs_lesson_id_idx on public.private_lesson_logs (private_lesson_id);

-- Each is the first column of another index.
drop index public.payment_tenant_id_idx;
drop index public.class_type_tenant_id_idx;
drop index public.settings_tenant_id_idx;
drop index public.user_tenant_user_id_idx;
drop index public.punch_pass_tenant_id_idx;

-- ── Policies: the user's studios, once per query ────────────────────

create function public.my_studios()
    returns setof uuid
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select tenant_id from public.user_tenant where user_id = auth.uid();
$$;

grant execute on function public.my_studios() to anon, authenticated, service_role;

do $$
declare
    p record;
    member constant text := '(tenant_id in (select public.my_studios()))';
begin
    for p in
        select tablename, policyname, qual, with_check from pg_policies
        where schemaname = 'public'
          and coalesce(qual, with_check) like '%is_tenant_member(tenant_id)'
    loop
        execute format('alter policy %I on public.%I', p.policyname, p.tablename)
            || case when p.qual is not null then ' using ' || member else '' end
            || case when p.with_check is not null then ' with check ' || member else '' end;
    end loop;
end;
$$;

-- ── Views ───────────────────────────────────────────────────────────

-- Row security shows every studio the user belongs to, so each view
-- returns tenant_id and the app filters by the active studio.

-- Each student with the classes they paid for in their studio's latest period.
create view public.all_students_by_last_payments_view with (security_invoker = on) as
    select s.id, s.tenant_id, s.first_name, s.last_name,
           concat(s.first_name, ' ', s.last_name) as full_name, s.phone,
           coalesce(array_agg(c.id) filter (where c.id is not null), '{}') as class_ids,
           coalesce(array_agg(c.class_type) filter (where c.id is not null), '{}') as class_type,
           coalesce(array_agg(concat_ws(' ', c.name, c.level)) filter (where c.id is not null), '{}') as class_info
    from public.student s
    left join (
        select distinct on (tenant_id) tenant_id, id
        from public.period
        order by tenant_id, created_at desc
    ) latest on latest.tenant_id = s.tenant_id
    left join public.payment pay
        on pay.student_id = s.id and pay.period_id = latest.id and pay.tenant_id = s.tenant_id
    left join lateral unnest(pay.classes) paid (class_id) on true
    left join public.class c on c.id = paid.class_id
    group by s.id;

create view public.class_period_student_count with (security_invoker = on) as
    select pm.tenant_id, pm.period_id, c.id as class_id, c.class_type,
           concat_ws(' ', c.name, c.level) as class_info,
           count(distinct pm.student_id) as student_count
    from public.payment pm
    cross join lateral unnest(pm.classes) paid (class_id)
    join public.class c on c.id = paid.class_id
    group by pm.tenant_id, pm.period_id, c.id;

create view public.classes_by_student_view with (security_invoker = on) as
    select distinct s.id, s.tenant_id, s.first_name, s.last_name, s.phone, s.created_at,
           c.class_type, concat_ws(' ', c.name, c.level) as class_info, c.id as class_id,
           per.id as period_id, per.name as period_name
    from public.payment pay
    join public.student s on s.id = pay.student_id and s.tenant_id = pay.tenant_id
    join public.period per on per.id = pay.period_id
    cross join lateral unnest(pay.classes) paid (class_id)
    join public.class c on c.id = paid.class_id;

create view public.filtered_payment_view with (security_invoker = on) as
    select p.id, p.tenant_id, p.student_id, p.classes, p.payment_method, p.payment_amount, p.created_at,
           p.period_id, p.is_dropout, s.first_name, s.last_name, s.phone,
           per.name as period_name, per.start_date as start_period_date, per.end_date as end_period_date,
           p.online_order_id
    from public.payment p
    left join public.student s on s.id = p.student_id
    left join public.period per on per.id = p.period_id;

create view public.payment_by_student_view with (security_invoker = on) as
    select pay.id, pay.tenant_id, per.start_date, per.end_date, per.name as period_name,
           per.created_at as period_created_at, pay.student_id, pay.payment_method, pay.payment_amount,
           pay.classes as payment_classes, pay.created_at,
           coalesce(array_agg(c.class_type) filter (where c.id is not null), '{}') as class_type,
           coalesce(array_agg(concat_ws(' ', c.name, c.level)) filter (where c.id is not null), '{}') as class_info
    from public.payment pay
    join public.period per on per.id = pay.period_id
    left join lateral unnest(pay.classes) paid (class_id) on true
    left join public.class c on c.id = paid.class_id
    group by pay.id, per.id;

create view public.private_lessons_view with (security_invoker = on) as
    select pl.id, pl.tenant_id, pl.student_id, pl.instructor_id, pl.lessons_purchased, pl.lessons_used,
           pl.date_purchased, pl.amount, pl.payment_method, pl.is_active,
           s.first_name, s.last_name, i.name as instructor_name
    from public.private_lessons pl
    left join public.student s on s.id = pl.student_id
    left join public.instructors i on i.id = pl.instructor_id;

create view public.student_count_by_period_id with (security_invoker = on) as
    select p.id as period_id, p.tenant_id, p.start_date, p.end_date,
           count(distinct pm.student_id) as student_count
    from public.period p
    left join public.payment pm on pm.period_id = p.id
    group by p.id;

do $$
declare
    v text;
begin
    foreach v in array array[
        'all_students_by_last_payments_view', 'class_period_student_count', 'classes_by_student_view',
        'filtered_payment_view', 'payment_by_student_view', 'private_lessons_view', 'student_count_by_period_id'
    ] loop
        execute format('revoke all on public.%I from anon, authenticated', v);
        execute format('grant select on public.%I to authenticated, service_role', v);
    end loop;
end;
$$;

-- ── Classes: archive what has history ───────────────────────────────

-- payment.classes and student_order.class_ids are lists of ids, so no
-- foreign key protects them.
create function public.class_has_history(p_class_id uuid, p_tenant_id uuid)
    returns boolean
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select exists (select 1 from public.payment where tenant_id = p_tenant_id and p_class_id = any (classes))
        or exists (select 1 from public.punch_pass_entry where tenant_id = p_tenant_id and class_id = p_class_id)
        or exists (select 1 from public.student_order
                   where tenant_id = p_tenant_id and status = 'open' and p_class_id = any (class_ids));
$$;

create function public.guard_class_delete()
    returns trigger
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    -- When the whole studio is being deleted, its row is already gone.
    if exists (select 1 from public.tenant where id = old.tenant_id)
       and public.class_has_history(old.id, old.tenant_id) then
        raise exception 'class_has_history' using hint = 'Archive it with remove_class().';
    end if;
    return old;
end;
$$;

create trigger guard_class_delete before delete on public.class
    for each row execute function public.guard_class_delete();

-- Deletes a class nobody has paid for or attended ('deleted'). Otherwise
-- hides it ('archived') and takes it off schedules that haven't ended;
-- past periods, payments and passes keep showing it.
create function public.remove_class(p_class_id uuid)
    returns text
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
begin
    select tenant_id into v_tenant from public.class where id = p_class_id for update;
    if v_tenant is null or not public.is_tenant_member(v_tenant) then
        raise exception 'class_not_found';
    end if;

    if not public.class_has_history(p_class_id, v_tenant) then
        delete from public.class where id = p_class_id;
        return 'deleted';
    end if;

    update public.class set archived_at = coalesce(archived_at, now()) where id = p_class_id;
    delete from public.period_location_class plc
    using public.period p
    where p.id = plc.period_id and plc.class_id = p_class_id
      and p.end_date >= public.studio_today(v_tenant);
    return 'archived';
end;
$$;

revoke execute on function public.class_has_history(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.guard_class_delete() from public, anon, authenticated;
revoke execute on function public.remove_class(uuid) from public, anon;
grant execute on function public.remove_class(uuid) to authenticated;

-- ── Functions that change with the above ────────────────────────────

-- As in 031; event payments now keep their method.
CREATE OR REPLACE FUNCTION public.apply_student_payment(p_order_id uuid, p_account_id uuid, p_transaction_id text, p_amount numeric, p_payment_ref text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    o public.student_order;
    seen public.student_order_payment;
    v_transaction text := p_transaction_id;
    v_method text;
    v_today date;
    v_issue text;
    v_student public.student;
begin
    select * into o from public.student_order where id = p_order_id and account_id = p_account_id for update;
    if not found then
        raise exception 'order_not_found';
    end if;

    select * into seen from public.student_order_payment
    where account_id = p_account_id and transaction_id = p_transaction_id;
    if found then
        if p_payment_ref is null or seen.payment_ref = p_payment_ref then
            return 'duplicate';
        end if;
        if seen.payment_ref is null then
            update public.student_order_payment set payment_ref = p_payment_ref where id = seen.id;
            return 'duplicate';
        end if;
        v_transaction := p_transaction_id || ':' || p_payment_ref;
        if exists (select 1 from public.student_order_payment
                   where account_id = p_account_id and transaction_id = v_transaction) then
            return 'duplicate';
        end if;
    end if;

    select * into v_student from public.student where id = o.student_id;
    v_issue := case
        when o.status = 'paid' then 'paid_twice'
        when o.status = 'cancelled' then 'cancelled'
        when p_amount is null or p_amount < o.amount then 'short'
        when v_student.id is null
          or (o.kind = 'classes' and o.period_id is null)
          or (o.kind = 'event' and o.event_id is null) then 'item_gone'
    end;

    insert into public.student_order_payment
        (tenant_id, order_id, account_id, transaction_id, payment_ref, amount, issue)
    values (o.tenant_id, o.id, p_account_id, v_transaction, p_payment_ref, coalesce(p_amount, 0), v_issue);
    if v_issue is not null then
        return v_issue;
    end if;

    v_method := (select case provider when 'n1co' then 'N1co' else 'Wompi' end
                 from public.payment_account where id = p_account_id);
    v_today := public.studio_today(o.tenant_id);

    if o.kind = 'classes' then
        insert into public.payment
            (tenant_id, student_id, period_id, classes, payment_method, payment_amount, is_dropout, online_order_id)
        values (o.tenant_id, o.student_id, o.period_id, o.class_ids, v_method, o.amount, false, o.id);
    elsif o.kind = 'punch_pass' then
        insert into public.punch_pass
            (tenant_id, student_id, pass_type_id, name, total_entries, price, payment_method, purchased_on,
             expires_on, created_by, online_order_id)
        values (o.tenant_id, o.student_id, o.pass_type_id, o.pass ->> 'name', (o.pass ->> 'total_entries')::int,
                o.amount, v_method, v_today, v_today + (o.pass ->> 'validity_days')::int, null, o.id);
    elsif o.kind = 'event' then
        insert into public.event_payment
            (tenant_id, event_id, student_id, client_name, payment_date, payment_amount, payment_method, online_order_id)
        values (o.tenant_id, o.event_id, o.student_id, concat_ws(' ', v_student.first_name, v_student.last_name),
                v_today, o.amount, v_method, o.id);
    else
        perform public.extend_membership(
            o.student_id, o.membership_type_id, o.title, o.billing_interval, o.amount, v_method, o.id);
    end if;

    update public.student_order set status = 'paid', paid_at = now() where id = o.id;
    return 'applied';
end;
$function$;

-- As before; archived classes aren't copied into the new period.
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
                select new_period_id, plc.location_id, plc.class_id, plc.day_of_week, plc.class_time, plc.sort_order, t.id
                from public.period_location_class plc
                join public.class c on c.id = plc.class_id and c.archived_at is null
                where plc.period_id = source_period_id;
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
$function$;

commit;
