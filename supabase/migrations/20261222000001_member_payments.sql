-- Students pay their studio online (backlog 007 phase 5, 012).
--
-- The money goes to the studio's own Wompi or N1co account; RitmoPass
-- never holds it. Staff make a payment link, the student pays on the
-- provider's page, and the provider's confirmation records the sale.
--
--   payment_account        a studio's connected account. Its keys are
--                          encrypted by the app (lib/payments/crypto.js),
--                          so the database never sees them. One active per
--                          studio; older ones stay until late payments on
--                          their links can no longer arrive.
--   student_order          one link: who, what, how much, and the row it
--                          created once paid.
--   student_order_payment  every payment a provider confirmed. `issue` is
--                          set when it couldn't be used (paid twice, short,
--                          cancelled): staff refund it and mark it done.
--   membership_type        a studio's memberships: monthly and/or yearly.
--   student_membership     what a student is on and until when. Prepaid,
--                          like studios' own plans: nothing is charged by
--                          itself, and there are 10 days of grace.
--   membership_payment     each month or year paid.
--
-- payment, punch_pass, event_payment and membership_payment get
-- online_order_id: set only by apply_student_payment, so "online" can't
-- be typed in by hand.

begin;

-- ── Accounts ────────────────────────────────────────────────────────

create table public.payment_account (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    provider text not null check (provider in ('wompi', 'n1co')),
    -- Wompi: the App ID. N1co has no public id.
    client_id text,
    -- Encrypted. Null once purged after the account was replaced.
    secret_encrypted text,
    webhook_secret_encrypted text,
    is_test boolean not null default false,
    account_name text,
    is_active boolean not null default true,
    connected_by uuid references auth.users (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    deactivated_at timestamptz
);

create unique index payment_account_one_active on public.payment_account (tenant_id) where is_active;

comment on table public.payment_account is
    'A studio''s own Wompi or N1co account. Service role only: clients learn the provider through online_payments_status().';

alter table public.payment_account enable row level security;
revoke all on table public.payment_account from anon, authenticated;
grant all on table public.payment_account to service_role;

-- What any member may know: whether links can be made, and with whom.
create function public.online_payments_status(p_tenant_id uuid)
    returns table (provider text, is_test boolean)
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select a.provider, a.is_test
    from public.payment_account a
    where a.tenant_id = p_tenant_id and a.is_active
      and public.is_tenant_member(p_tenant_id);
$$;

revoke execute on function public.online_payments_status(uuid) from public, anon;
grant execute on function public.online_payments_status(uuid) to authenticated;

-- ── Memberships ─────────────────────────────────────────────────────

create table public.membership_type (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    name text not null check (btrim(name) <> ''),
    description text,
    monthly_price numeric(10, 2) check (monthly_price > 0),
    yearly_price numeric(10, 2) check (yearly_price > 0),
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    constraint membership_type_has_price check (monthly_price is not null or yearly_price is not null)
);
create index membership_type_tenant_idx on public.membership_type (tenant_id);

create table public.student_membership (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    student_id uuid not null unique references public.student (id) on delete cascade,
    membership_type_id uuid references public.membership_type (id) on delete set null,
    name text not null,
    billing_interval text not null check (billing_interval in ('month', 'year')),
    started_on date not null,
    -- The last day it covers.
    paid_through date not null,
    -- Won't renew: no reminders, and no grace after paid_through.
    cancelled_at timestamptz,
    created_at timestamptz not null default now()
);
create index student_membership_tenant_idx on public.student_membership (tenant_id, paid_through);

comment on table public.student_membership is
    'One per student: the membership they are on. Written by the membership functions; a renewal extends paid_through.';

-- ── Orders ──────────────────────────────────────────────────────────

create table public.student_order (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    account_id uuid not null references public.payment_account (id),
    student_id uuid references public.student (id) on delete set null,
    kind text not null check (kind in ('classes', 'punch_pass', 'event', 'membership')),
    period_id uuid references public.period (id) on delete set null,
    class_ids uuid[],
    pass_type_id uuid references public.punch_pass_type (id) on delete set null,
    event_id uuid references public.events (id) on delete set null,
    membership_type_id uuid references public.membership_type (id) on delete set null,
    billing_interval text check (billing_interval in ('month', 'year')),
    -- Copied when the link is made: later catalog edits don't change what
    -- was sold. title for people; pass = { name, total_entries, validity_days }.
    title text not null,
    pass jsonb,
    amount numeric(10, 2) not null check (amount > 0),
    status text not null default 'open' check (status in ('open', 'paid', 'expired', 'cancelled')),
    link_id text,
    link_url text,
    created_by uuid references auth.users (id) on delete set null,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    checked_at timestamptz,
    paid_at timestamptz
);
create index student_order_tenant_idx on public.student_order (tenant_id, created_at desc);
create index student_order_open_idx on public.student_order (expires_at) where status = 'open';

comment on table public.student_order is
    'A payment link for a student. id is the reference the provider sends back. Written by the service role; studio members can read theirs.';

create table public.student_order_payment (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    order_id uuid not null references public.student_order (id) on delete cascade,
    account_id uuid not null references public.payment_account (id),
    transaction_id text not null,
    -- N1co's PaymentId, known only from its webhook.
    payment_ref text,
    amount numeric(10, 2) not null,
    received_at timestamptz not null default now(),
    issue text check (issue in ('paid_twice', 'short', 'cancelled', 'item_gone')),
    resolved_at timestamptz,
    resolved_by uuid references auth.users (id) on delete set null,
    unique (account_id, transaction_id)
);
create index student_order_payment_tenant_idx on public.student_order_payment (tenant_id, received_at desc);
create index student_order_payment_order_idx on public.student_order_payment (order_id);

create table public.membership_payment (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    student_membership_id uuid not null references public.student_membership (id) on delete cascade,
    student_id uuid not null references public.student (id) on delete cascade,
    membership_type_id uuid references public.membership_type (id) on delete set null,
    name text not null,
    billing_interval text not null check (billing_interval in ('month', 'year')),
    amount numeric(10, 2) not null check (amount >= 0),
    payment_method text,
    paid_on date not null,
    covers_from date not null,
    covers_to date not null,
    online_order_id uuid references public.student_order (id) on delete set null,
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now()
);
create index membership_payment_tenant_idx on public.membership_payment (tenant_id, paid_on);
create index membership_payment_membership_idx on public.membership_payment (student_membership_id, created_at desc);

-- ── Access ──────────────────────────────────────────────────────────

alter table public.membership_type enable row level security;
alter table public.student_membership enable row level security;
alter table public.membership_payment enable row level security;
alter table public.student_order enable row level security;
alter table public.student_order_payment enable row level security;

create policy "tenant members select" on public.membership_type for select using (public.is_tenant_member(tenant_id));
create policy "tenant admins insert" on public.membership_type for insert with check (public.has_tenant_role(tenant_id, array['admin']));
create policy "tenant admins update" on public.membership_type for update
    using (public.has_tenant_role(tenant_id, array['admin'])) with check (public.has_tenant_role(tenant_id, array['admin']));
create policy "tenant admins delete" on public.membership_type for delete using (public.has_tenant_role(tenant_id, array['admin']));

create policy "tenant members select" on public.student_membership for select using (public.is_tenant_member(tenant_id));
create policy "tenant members select" on public.membership_payment for select using (public.is_tenant_member(tenant_id));
create policy "tenant members select" on public.student_order for select using (public.is_tenant_member(tenant_id));
create policy "tenant members select" on public.student_order_payment for select using (public.is_tenant_member(tenant_id));

revoke all on table public.membership_type, public.student_membership, public.membership_payment,
    public.student_order, public.student_order_payment from anon, authenticated;
grant select, insert, update, delete on table public.membership_type to authenticated;
grant select on table public.student_membership, public.membership_payment,
    public.student_order, public.student_order_payment to authenticated;
grant all on table public.membership_type, public.student_membership, public.membership_payment,
    public.student_order, public.student_order_payment to service_role;

-- Read-only studios (027). Orders are only written by the service role:
-- a payment already made is still recorded.
create trigger guard_read_only before insert or update or delete on public.membership_type
    for each row execute function public.guard_read_only_tenant();
create trigger guard_read_only before insert or update or delete on public.student_membership
    for each row execute function public.guard_read_only_tenant();
create trigger guard_read_only before insert or update or delete on public.membership_payment
    for each row execute function public.guard_read_only_tenant();

-- ── "Paid online" mark ──────────────────────────────────────────────

alter table public.payment add column online_order_id uuid references public.student_order (id) on delete set null;
alter table public.punch_pass add column online_order_id uuid references public.student_order (id) on delete set null;
alter table public.event_payment add column online_order_id uuid references public.student_order (id) on delete set null;

create function public.guard_online_order()
    returns trigger
    language plpgsql
    set search_path to 'public', 'pg_temp'
as $$
begin
    if coalesce(auth.jwt() ->> 'role', '') in ('authenticated', 'anon')
       and new.online_order_id is distinct from (case when tg_op = 'UPDATE' then old.online_order_id end) then
        raise exception 'online_order_read_only';
    end if;
    return new;
end;
$$;

create trigger guard_online_order before insert or update on public.payment
    for each row execute function public.guard_online_order();
create trigger guard_online_order before insert or update on public.punch_pass
    for each row execute function public.guard_online_order();
create trigger guard_online_order before insert or update on public.event_payment
    for each row execute function public.guard_online_order();

create or replace view public.filtered_payment_view with (security_invoker = on) as
    select p.id, p.student_id, p.classes, p.payment_method, p.payment_amount, p.created_at,
           p.period_id, p.notes, p.is_dropout, p.is_credit,
           s.first_name, s.last_name, s.phone,
           per.name as period_name, per.start_date as start_period_date, per.end_date as end_period_date,
           p.online_order_id
    from public.payment p
    left join public.student s on s.id = p.student_id
    left join public.period per on per.id = p.period_id;

-- ── Membership functions ────────────────────────────────────────────

-- Adds a month or a year. Counted from the day after paid_through while
-- it's active or in its 10 days of grace, so renewing early loses no
-- days; otherwise from today. Internal: callers check access.
create function public.extend_membership(
    p_student_id uuid,
    p_type_id uuid,
    p_name text,
    p_interval text,
    p_amount numeric,
    p_method text,
    p_order_id uuid default null
)
    returns public.membership_payment
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
    v_today date;
    v_from date;
    v_to date;
    m public.student_membership;
    mp public.membership_payment;
begin
    -- Locks the student so two payments at once both count.
    select tenant_id into v_tenant from public.student where id = p_student_id for update;
    v_today := public.studio_today(v_tenant);
    select * into m from public.student_membership where student_id = p_student_id;

    v_from := case
        when m.id is not null and v_today <= m.paid_through + (case when m.cancelled_at is null then 10 else 0 end)
            then m.paid_through + 1
        else v_today
    end;
    v_to := (v_from + case p_interval when 'year' then interval '1 year' else interval '1 month' end)::date - 1;

    insert into public.student_membership
        (tenant_id, student_id, membership_type_id, name, billing_interval, started_on, paid_through)
    values (v_tenant, p_student_id, p_type_id, p_name, p_interval, v_from, v_to)
    on conflict (student_id) do update set
        membership_type_id = excluded.membership_type_id,
        name = excluded.name,
        billing_interval = excluded.billing_interval,
        started_on = case when student_membership.paid_through + 1 = excluded.started_on
                          then student_membership.started_on else excluded.started_on end,
        paid_through = excluded.paid_through,
        cancelled_at = null
    returning * into m;

    insert into public.membership_payment
        (tenant_id, student_membership_id, student_id, membership_type_id, name, billing_interval, amount,
         payment_method, paid_on, covers_from, covers_to, online_order_id, created_by)
    values (v_tenant, m.id, p_student_id, p_type_id, p_name, p_interval, p_amount, p_method,
            v_today, v_from, v_to, p_order_id,
            (select id from public.profiles where id = auth.uid()))
    returning * into mp;
    return mp;
end;
$$;

-- Staff record a membership paid at the studio.
create function public.record_membership_payment(
    p_student_id uuid,
    p_type_id uuid,
    p_interval text,
    p_amount numeric,
    p_method text
)
    returns public.membership_payment
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
    v_type public.membership_type;
begin
    select tenant_id into v_tenant from public.student where id = p_student_id;
    if v_tenant is null or not public.is_tenant_member(v_tenant) then
        raise exception 'student_not_found';
    end if;
    select * into v_type from public.membership_type where id = p_type_id and tenant_id = v_tenant;
    if not found or p_interval is null or p_interval not in ('month', 'year')
       or (case p_interval when 'year' then v_type.yearly_price else v_type.monthly_price end) is null then
        raise exception 'invalid_membership';
    end if;
    if p_amount is null or p_amount < 0 then
        raise exception 'invalid_amount';
    end if;
    return public.extend_membership(p_student_id, v_type.id, v_type.name, p_interval, p_amount, p_method);
end;
$$;

-- Stop (or resume) renewing. It stays valid until paid_through.
create function public.set_membership_cancelled(p_membership_id uuid, p_cancelled boolean)
    returns void
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    update public.student_membership
    set cancelled_at = case when p_cancelled then now() end
    where id = p_membership_id and public.is_tenant_member(tenant_id);
    if not found then
        raise exception 'membership_not_found';
    end if;
end;
$$;

-- Admins undo the last payment, if it was recorded by mistake. An online
-- payment is real money, so it can't be undone here.
create function public.undo_membership_payment(p_payment_id uuid)
    returns void
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    mp public.membership_payment;
    previous public.membership_payment;
begin
    select * into mp from public.membership_payment where id = p_payment_id;
    if not found or not public.has_tenant_role(mp.tenant_id, array['admin']) then
        raise exception 'payment_not_found';
    end if;
    perform 1 from public.student where id = mp.student_id for update;
    if mp.online_order_id is not null or exists (
        select 1 from public.membership_payment
        where student_membership_id = mp.student_membership_id and covers_to > mp.covers_to
    ) then
        raise exception 'not_undoable';
    end if;

    select * into previous from public.membership_payment
    where student_membership_id = mp.student_membership_id and id <> mp.id
    order by covers_to desc limit 1;

    if previous.id is null then
        delete from public.student_membership where id = mp.student_membership_id;
    else
        delete from public.membership_payment where id = mp.id;
        update public.student_membership
        set membership_type_id = previous.membership_type_id, name = previous.name, billing_interval = previous.billing_interval, paid_through = previous.covers_to
        where id = mp.student_membership_id;
    end if;
end;
$$;

-- ── A confirmed online payment ──────────────────────────────────────

-- The provider confirmed `p_amount` for an order. Records the sale once,
-- however many times the confirmation arrives.
-- → 'applied' | 'duplicate' | 'paid_twice' | 'short' | 'cancelled' | 'item_gone'
-- The last four are kept for staff to refund.
--
-- p_transaction_id: Wompi's transaction, or N1co's order code (all that a
-- status check gives us). p_payment_ref: N1co's PaymentId from the
-- webhook; a second one on the same order means it was paid twice.
create function public.apply_student_payment(
    p_order_id uuid,
    p_account_id uuid,
    p_transaction_id text,
    p_amount numeric,
    p_payment_ref text default null
)
    returns text
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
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
            (tenant_id, event_id, student_id, client_name, payment_date, payment_amount, online_order_id)
        values (o.tenant_id, o.event_id, o.student_id, concat_ws(' ', v_student.first_name, v_student.last_name),
                v_today, o.amount, o.id);
    else
        perform public.extend_membership(
            o.student_id, o.membership_type_id, o.title, o.billing_interval, o.amount, v_method, o.id);
    end if;

    update public.student_order set status = 'paid', paid_at = now() where id = o.id;
    return 'applied';
end;
$$;

-- Staff refunded a payment that couldn't be used, in the provider's panel.
create function public.resolve_order_issue(p_payment_id uuid)
    returns void
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    update public.student_order_payment
    set resolved_at = now(), resolved_by = auth.uid()
    where id = p_payment_id and issue is not null and resolved_at is null
      and public.has_tenant_role(tenant_id, array['admin']);
    if not found then
        raise exception 'payment_not_found';
    end if;
end;
$$;

revoke execute on function public.guard_online_order() from public, anon, authenticated;
revoke execute on function public.extend_membership(uuid, uuid, text, text, numeric, text, uuid) from public, anon, authenticated;
revoke execute on function public.apply_student_payment(uuid, uuid, text, numeric, text) from public, anon, authenticated;
grant execute on function public.apply_student_payment(uuid, uuid, text, numeric, text) to service_role;
revoke execute on function public.record_membership_payment(uuid, uuid, text, numeric, text) from public, anon;
revoke execute on function public.set_membership_cancelled(uuid, boolean) from public, anon;
revoke execute on function public.undo_membership_payment(uuid) from public, anon;
revoke execute on function public.resolve_order_issue(uuid) from public, anon;
grant execute on function public.record_membership_payment(uuid, uuid, text, numeric, text) to authenticated;
grant execute on function public.set_membership_cancelled(uuid, boolean) to authenticated;
grant execute on function public.undo_membership_payment(uuid) to authenticated;
grant execute on function public.resolve_order_issue(uuid) to authenticated;

commit;
