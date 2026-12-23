-- Limited classes and booking (backlog 010, steps 1 and 2).
--
-- A class with a maximum (class.capacity) is booked by date: a student
-- takes one of its spots, and one class comes off their pass right then.
-- A class without one works as before.
--
--   class.capacity                   most students per date; null = no limit
--   period_location_class.capacity   its own maximum for one weekly slot
--                                    (a smaller room); null = the class's
--   class_session                    one date of a class. Dates come from the
--                                    weekly schedule; a row exists only once
--                                    someone books it or it's cancelled
--   class_booking                    a student's spot on a date
--
-- What covers a booking: a membership that is paid for that day, else a
-- pass that is valid that day (its entry is created when booking), or
-- pay_at_studio when staff choose it. Cancelling in time deletes the entry,
-- so the class is back on the pass; cancelling late or not coming keeps it.
-- The maximum is always read from the schedule, never copied, so raising
-- it also applies to dates that already have bookings.
--
-- Everything is written by functions; members only read the tables.
--   class_dates                            staff: dates with spots taken
--   book_class / cancel_booking / mark_booking      staff: one booking
--   cancel_class_date / restore_class_date          staff: a whole date
--   check_in_student, redeem_punch_checkin          staff: check-in
--   save_period_schedule                            admins
-- create_booking and take_pass_entry don't check who calls them: that is up
-- to the function in front, so students can book too later (step 3).
--
-- Errors (the exception's message): class_full, class_cancelled,
-- class_over, not_scheduled, class_not_limited, already_booked,
-- no_active_pass, pass_expires_before_class, already_checked_in,
-- booked_today, too_early, not_cancellable, class_has_attendance,
-- class_has_bookings, class_needs_booking, slots_have_bookings,
-- capacity_admin_only.
--
-- Needs 032. No data changes.

begin;

-- ── Tables ──────────────────────────────────────────────────────────

alter table public.class add column capacity integer check (capacity > 0);
alter table public.period_location_class add column capacity integer check (capacity > 0);

comment on column public.class.capacity is 'Most students per date. Null: no limit, and the class is not booked. Only admins change it.';
comment on column public.period_location_class.capacity is 'Maximum for this slot only, instead of class.capacity. Ignored when the class has no limit.';

create table public.class_session (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    class_id uuid not null references public.class (id) on delete cascade,
    location_id uuid not null references public.location (id) on delete cascade,
    starts_at timestamptz not null,
    cancelled_at timestamptz,
    cancelled_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    unique (class_id, location_id, starts_at)
);
create index class_session_tenant_idx on public.class_session (tenant_id, starts_at);
create index class_session_location_idx on public.class_session (location_id);

create table public.class_booking (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references public.tenant (id) on delete cascade,
    session_id uuid not null references public.class_session (id) on delete cascade,
    student_id uuid not null references public.student (id) on delete cascade,
    status text not null default 'booked'
        check (status in ('booked', 'attended', 'no_show', 'cancelled', 'late_cancelled')),
    covered_by text not null check (covered_by in ('pass', 'membership', 'pay_at_studio')),
    -- Null once the entry is undone, or when no pass was used.
    punch_pass_entry_id uuid unique references public.punch_pass_entry (id) on delete set null,
    created_by uuid default auth.uid() references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index class_booking_one_live on public.class_booking (session_id, student_id)
    where status in ('booked', 'attended', 'no_show');
create index class_booking_student_idx on public.class_booking (student_id);
create index class_booking_tenant_idx on public.class_booking (tenant_id);

comment on table public.class_session is 'One date of a class with a limit. Written only by the booking functions.';
comment on table public.class_booking is 'A student''s spot on a class_session. booked, attended and no_show take a spot.';

alter table public.class_session enable row level security;
alter table public.class_booking enable row level security;
create policy "tenant members select" on public.class_session for select using (tenant_id in (select public.my_studios()));
create policy "tenant members select" on public.class_booking for select using (tenant_id in (select public.my_studios()));
revoke all on public.class_session, public.class_booking from anon, authenticated;
grant select on public.class_session, public.class_booking to authenticated;
grant all on public.class_session, public.class_booking to service_role;

create trigger guard_read_only before insert or update or delete on public.class_session
    for each row execute function public.guard_read_only_tenant();
create trigger guard_read_only before insert or update or delete on public.class_booking
    for each row execute function public.guard_read_only_tenant();

-- ── Keeping entries and bookings together ───────────────────────────

-- Undoing a pass entry (or deleting its pass) frees the spot it paid for.
create function public.free_spot_of_entry()
    returns trigger
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    update public.class_booking
    set status = case when status in ('booked', 'attended', 'no_show') then 'cancelled' else status end,
        punch_pass_entry_id = null,
        updated_at = now()
    where punch_pass_entry_id = old.id;
    return old;
end;
$$;
create trigger free_spot_of_entry before delete on public.punch_pass_entry
    for each row execute function public.free_spot_of_entry();

-- A booking deleted along with its location or class before it happened
-- gives the class back.
create function public.return_entry_of_deleted_booking()
    returns trigger
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    delete from public.punch_pass_entry where id = old.punch_pass_entry_id and used_at > now();
    return null;
end;
$$;
create trigger return_entry_of_deleted_booking after delete on public.class_booking
    for each row when (old.punch_pass_entry_id is not null)
    execute function public.return_entry_of_deleted_booking();

-- Nobody goes over the maximum: an admin raises it.
create function public.guard_class_capacity()
    returns trigger
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    if coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
       and not public.has_tenant_role(old.tenant_id, array['admin']) then
        raise exception 'capacity_admin_only';
    end if;
    return new;
end;
$$;
create trigger guard_class_capacity before update on public.class
    for each row when (old.capacity is distinct from new.capacity)
    execute function public.guard_class_capacity();

-- ── Reading the schedule ────────────────────────────────────────────

-- Settings → Booking. days_ahead is for students booking by themselves.
create function public.booking_rules(p_tenant_id uuid)
    returns table (cancel_hours integer, days_ahead integer)
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select
        case when jsonb_typeof(v.value -> 'cancel_hours') = 'number' then (v.value ->> 'cancel_hours')::numeric::int else 12 end,
        case when jsonb_typeof(v.value -> 'days_ahead') = 'number' then (v.value ->> 'days_ahead')::numeric::int else 30 end
    from (select (select s.value from public.settings s
                  where s.tenant_id = p_tenant_id and s.key = 'booking_rules') as value) v;
$$;

-- Every date of the classes with a limit, from the periods' weekly
-- schedules, in the studio's timezone.
create function public.scheduled_dates(p_tenant_id uuid, p_from date, p_to date, p_class_id uuid default null)
    returns table (class_id uuid, location_id uuid, starts_at timestamptz, capacity integer)
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select distinct on (plc.class_id, plc.location_id, 3)
        plc.class_id, plc.location_id,
        (d.day::date + plc.class_time) at time zone tz.name,
        coalesce(plc.capacity, c.capacity)
    from (select public.studio_timezone(p_tenant_id) as name) tz
    cross join generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d (day)
    join public.period p on p.tenant_id = p_tenant_id and d.day::date between p.start_date and p.end_date
    join public.period_location_class plc on plc.period_id = p.id
        and plc.day_of_week = (array['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])
                              [extract(dow from d.day)::int + 1]
    join public.class c on c.id = plc.class_id and c.capacity is not null and c.archived_at is null
    where p_class_id is null or plc.class_id = p_class_id
    order by plc.class_id, plc.location_id, 3, p.start_date desc, p.created_at desc;
$$;

-- What staff see: scheduled dates, plus dates no longer on the schedule
-- that still have someone booked (on_schedule = false).
create function public.class_dates(p_studio_id uuid, p_from date, p_to date, p_class_id uuid default null)
    returns table (
        session_id uuid, class_id uuid, location_id uuid, starts_at timestamptz,
        day date, class_time text, capacity integer, taken integer, cancelled boolean, on_schedule boolean
    )
    language plpgsql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
#variable_conflict use_column
declare
    v_tz text := public.studio_timezone(p_studio_id);
begin
    if not public.is_tenant_member(p_studio_id) then
        raise exception 'studio_not_found';
    end if;
    if p_to > p_from + 366 then
        raise exception 'range_too_long';
    end if;

    return query
    with sessions as (
        select s.id, s.class_id, s.location_id, s.starts_at, s.cancelled_at,
               (select count(*) from public.class_booking b
                where b.session_id = s.id and b.status in ('booked', 'attended', 'no_show'))::int as taken
        from public.class_session s
        where s.tenant_id = p_studio_id
          and s.starts_at >= p_from::timestamp at time zone v_tz
          and s.starts_at < (p_to + 1)::timestamp at time zone v_tz
          and (p_class_id is null or s.class_id = p_class_id)
    )
    select s.id, coalesce(d.class_id, s.class_id), coalesce(d.location_id, s.location_id),
           coalesce(d.starts_at, s.starts_at),
           (coalesce(d.starts_at, s.starts_at) at time zone v_tz)::date,
           to_char(coalesce(d.starts_at, s.starts_at) at time zone v_tz, 'HH24:MI'),
           d.capacity, coalesce(s.taken, 0), s.cancelled_at is not null, d.class_id is not null
    from public.scheduled_dates(p_studio_id, p_from, p_to, p_class_id) d
    full join sessions s
        on s.class_id = d.class_id and s.location_id = d.location_id and s.starts_at = d.starts_at
    where d.class_id is not null or s.taken > 0
    order by 4, 2;
end;
$$;

-- ── Passes ──────────────────────────────────────────────────────────

-- The oldest pass with entries left that is still valid on p_day.
create function public.pass_for_day(p_student_id uuid, p_day date)
    returns public.punch_pass
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select p.*
    from public.punch_pass p
    where p.student_id = p_student_id
      and (p.expires_on is null or p.expires_on >= p_day)
      and (select count(*) from public.punch_pass_entry e where e.punch_pass_id = p.id) < p.total_entries
    order by p.purchased_on, p.created_at
    limit 1;
$$;

create or replace function public.next_punch_pass(p_student_id uuid)
    returns public.punch_pass
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select p.*
    from public.student s
    cross join lateral public.pass_for_day(s.id, public.studio_today(s.tenant_id)) p
    where s.id = p_student_id;
$$;

-- Takes one entry from the student's pass. Doesn't check the caller.
create function public.take_pass_entry(
    p_tenant_id uuid, p_student_id uuid, p_used_at timestamptz,
    p_class_id uuid, p_location_id uuid, p_notes text default null
)
    returns public.punch_pass_entry
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_pass_id uuid;
    v_entry public.punch_pass_entry;
begin
    -- One entry at a time for this student.
    perform 1 from public.punch_pass where student_id = p_student_id order by id for update;

    v_pass_id := (public.pass_for_day(
        p_student_id, (p_used_at at time zone public.studio_timezone(p_tenant_id))::date)).id;
    if v_pass_id is null then
        raise exception 'no_active_pass';
    end if;

    insert into public.punch_pass_entry (tenant_id, punch_pass_id, used_at, class_id, location_id, notes, recorded_by)
    values (p_tenant_id, v_pass_id, p_used_at, p_class_id, p_location_id, nullif(btrim(p_notes), ''), auth.uid())
    returning * into v_entry;
    return v_entry;
end;
$$;

-- As in 019, but a class with a limit has to go through its bookings.
create or replace function public.record_punch(
    p_student_id uuid,
    p_used_at timestamptz default now(),
    p_class_id uuid default null,
    p_location_id uuid default null,
    p_notes text default null
)
    returns public.punch_pass_entry
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
    v_class public.class;
begin
    select tenant_id into v_tenant from public.student where id = p_student_id;
    if v_tenant is null or not public.is_tenant_member(v_tenant) then
        raise exception 'student_not_found';
    end if;
    if p_class_id is not null then
        select * into v_class from public.class where id = p_class_id and tenant_id = v_tenant;
        if v_class.id is null then
            raise exception 'invalid_class';
        end if;
        if v_class.capacity is not null then
            raise exception 'class_needs_booking';
        end if;
    end if;
    if p_location_id is not null and not exists (
        select 1 from public.location where id = p_location_id and tenant_id = v_tenant
    ) then
        raise exception 'invalid_location';
    end if;
    return public.take_pass_entry(v_tenant, p_student_id, coalesce(p_used_at, now()), p_class_id, p_location_id, p_notes);
end;
$$;

-- ── Booking ─────────────────────────────────────────────────────────

-- Same rule as membershipStatus() in the app: 10 days of grace, none once
-- cancelled.
create function public.membership_covers(p_student_id uuid, p_day date)
    returns boolean
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select exists (
        select 1 from public.student_membership m
        where m.student_id = p_student_id
          and m.paid_through + case when m.cancelled_at is null then 10 else 0 end >= p_day
    );
$$;

-- Takes a spot. Doesn't check the caller, nor how far ahead the date is.
-- p_cover: null = membership, else pass; or 'pay_at_studio'.
create function public.create_booking(
    p_student_id uuid, p_class_id uuid, p_location_id uuid, p_starts_at timestamptz, p_cover text default null
)
    returns public.class_booking
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
    v_class public.class;
    v_session public.class_session;
    v_capacity integer;
    v_day date;
    v_cover text := p_cover;
    v_entry_id uuid;
    v_booking public.class_booking;
begin
    if p_cover is not null and p_cover <> 'pay_at_studio' then
        raise exception 'invalid_cover';
    end if;
    select tenant_id into v_tenant from public.student where id = p_student_id;
    if v_tenant is null then
        raise exception 'student_not_found';
    end if;
    select * into v_class from public.class where id = p_class_id and tenant_id = v_tenant;
    if v_class.id is null then
        raise exception 'invalid_class';
    end if;
    if v_class.capacity is null then
        raise exception 'class_not_limited';
    end if;
    v_day := (p_starts_at at time zone public.studio_timezone(v_tenant))::date;
    if not exists (
        select 1 from public.scheduled_dates(v_tenant, v_day, v_day, p_class_id) d
        where d.location_id = p_location_id and d.starts_at = p_starts_at
    ) then
        raise exception 'not_scheduled';
    end if;

    -- Bookings for one date go one at a time, so two people can't take the
    -- last spot.
    insert into public.class_session (tenant_id, class_id, location_id, starts_at)
    values (v_tenant, p_class_id, p_location_id, p_starts_at)
    on conflict (class_id, location_id, starts_at) do nothing;
    select * into v_session from public.class_session
    where class_id = p_class_id and location_id = p_location_id and starts_at = p_starts_at
    for update;

    if v_session.cancelled_at is not null then
        raise exception 'class_cancelled';
    end if;
    if exists (
        select 1 from public.class_booking
        where session_id = v_session.id and student_id = p_student_id and status in ('booked', 'attended', 'no_show')
    ) then
        raise exception 'already_booked';
    end if;
    select d.capacity into v_capacity
    from public.scheduled_dates(v_tenant, v_day, v_day, p_class_id) d
    where d.location_id = p_location_id and d.starts_at = p_starts_at;
    if (
        select count(*) from public.class_booking
        where session_id = v_session.id and status in ('booked', 'attended', 'no_show')
    ) >= coalesce(v_capacity, 0) then
        raise exception 'class_full';
    end if;

    if v_cover is null then
        if public.membership_covers(p_student_id, v_day) then
            v_cover := 'membership';
        else
            v_cover := 'pass';
            if (public.pass_for_day(p_student_id, v_day)).id is null
               and (public.next_punch_pass(p_student_id)).id is not null then
                raise exception 'pass_expires_before_class';
            end if;
            v_entry_id := (public.take_pass_entry(v_tenant, p_student_id, p_starts_at, p_class_id, p_location_id)).id;
        end if;
    end if;

    insert into public.class_booking (tenant_id, session_id, student_id, covered_by, punch_pass_entry_id)
    values (v_tenant, v_session.id, p_student_id, v_cover, v_entry_id)
    returning * into v_booking;
    return v_booking;
end;
$$;

create function public.book_class(
    p_student_id uuid, p_class_id uuid, p_location_id uuid, p_starts_at timestamptz, p_cover text default null
)
    returns public.class_booking
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
begin
    select tenant_id into v_tenant from public.student where id = p_student_id;
    if v_tenant is null or not public.is_tenant_member(v_tenant) then
        raise exception 'student_not_found';
    end if;
    -- Staff can still add someone to a class from earlier today.
    if (p_starts_at at time zone public.studio_timezone(v_tenant))::date < public.studio_today(v_tenant) then
        raise exception 'class_over';
    end if;
    return public.create_booking(p_student_id, p_class_id, p_location_id, p_starts_at, p_cover);
end;
$$;

-- Locks a booking's date, then the booking, for a member of its studio:
-- the same order as create_booking.
create function public.claim_booking(p_booking_id uuid)
    returns public.class_booking
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_booking public.class_booking;
begin
    perform 1 from public.class_session
    where id = (select session_id from public.class_booking where id = p_booking_id) for update;
    select * into v_booking from public.class_booking where id = p_booking_id for update;
    if v_booking.id is null or not public.is_tenant_member(v_booking.tenant_id) then
        raise exception 'booking_not_found';
    end if;
    return v_booking;
end;
$$;

-- → 'cancelled' (the class goes back on the pass) or 'late_cancelled' (it
-- stays used). p_refund: staff give it back even though it's late.
create function public.cancel_booking(p_booking_id uuid, p_refund boolean default false)
    returns text
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_booking public.class_booking := public.claim_booking(p_booking_id);
    v_starts_at timestamptz;
    v_status text;
begin
    if v_booking.status <> 'booked' then
        raise exception 'not_cancellable';
    end if;
    select starts_at into v_starts_at from public.class_session where id = v_booking.session_id;
    v_status := case
        when p_refund
          or now() <= v_starts_at - make_interval(hours => (select cancel_hours from public.booking_rules(v_booking.tenant_id)))
        then 'cancelled' else 'late_cancelled' end;
    update public.class_booking set status = v_status, updated_at = now() where id = v_booking.id;
    if v_status = 'cancelled' then
        delete from public.punch_pass_entry where id = v_booking.punch_pass_entry_id;
    end if;
    return v_status;
end;
$$;

-- Attended, didn't come, or back to booked. The class stays used.
create function public.mark_booking(p_booking_id uuid, p_status text)
    returns void
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_booking public.class_booking := public.claim_booking(p_booking_id);
    v_starts_at timestamptz;
begin
    if p_status is null or p_status not in ('booked', 'attended', 'no_show')
       or v_booking.status not in ('booked', 'attended', 'no_show') then
        raise exception 'invalid_status';
    end if;
    select starts_at into v_starts_at from public.class_session where id = v_booking.session_id;
    if (p_status = 'no_show' and v_starts_at > now())
       or (p_status = 'attended' and (v_starts_at at time zone public.studio_timezone(v_booking.tenant_id))::date
                                     > public.studio_today(v_booking.tenant_id)) then
        raise exception 'too_early';
    end if;
    update public.class_booking set status = p_status, updated_at = now() where id = v_booking.id;
end;
$$;

-- Frees every spot of a date and gives the classes back, also to those who
-- cancelled late. → how many students were booked.
create function public.release_session(p_session_id uuid)
    returns integer
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_entries uuid[];
    v_count integer;
begin
    select array_agg(punch_pass_entry_id) filter (where punch_pass_entry_id is not null),
           count(*) filter (where status in ('booked', 'no_show'))
    into v_entries, v_count
    from public.class_booking
    where session_id = p_session_id and status in ('booked', 'no_show', 'late_cancelled');
    update public.class_booking set status = 'cancelled', updated_at = now()
    where session_id = p_session_id and status in ('booked', 'no_show', 'late_cancelled');
    delete from public.punch_pass_entry where id = any (v_entries);
    return v_count;
end;
$$;

-- A holiday, a sick instructor.
create function public.cancel_class_date(p_class_id uuid, p_location_id uuid, p_starts_at timestamptz)
    returns integer
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
    v_day date;
    v_session_id uuid;
begin
    select tenant_id into v_tenant from public.class where id = p_class_id;
    if v_tenant is null or not public.is_tenant_member(v_tenant) then
        raise exception 'invalid_class';
    end if;
    v_day := (p_starts_at at time zone public.studio_timezone(v_tenant))::date;
    if v_day < public.studio_today(v_tenant) then
        raise exception 'class_over';
    end if;
    if exists (
        select 1 from public.scheduled_dates(v_tenant, v_day, v_day, p_class_id) d
        where d.location_id = p_location_id and d.starts_at = p_starts_at
    ) then
        insert into public.class_session (tenant_id, class_id, location_id, starts_at)
        values (v_tenant, p_class_id, p_location_id, p_starts_at)
        on conflict (class_id, location_id, starts_at) do nothing;
    end if;
    select id into v_session_id from public.class_session
    where class_id = p_class_id and location_id = p_location_id and starts_at = p_starts_at
    for update;
    if v_session_id is null then
        raise exception 'not_scheduled';
    end if;
    if exists (select 1 from public.class_booking where session_id = v_session_id and status = 'attended') then
        raise exception 'class_has_attendance';
    end if;
    update public.class_session
    set cancelled_at = coalesce(cancelled_at, now()), cancelled_by = coalesce(cancelled_by, auth.uid())
    where id = v_session_id;
    return public.release_session(v_session_id);
end;
$$;

-- The date can be booked again. Bookings it had don't come back.
create function public.restore_class_date(p_session_id uuid)
    returns void
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    update public.class_session set cancelled_at = null, cancelled_by = null
    where id = p_session_id and public.is_tenant_member(tenant_id);
    if not found then
        raise exception 'session_not_found';
    end if;
end;
$$;

-- ── Check-in ────────────────────────────────────────────────────────

-- Records that a student is here. Doesn't check the caller.
-- Class with a limit: marks today's booking as attended, with no second
-- charge; without one, takes a free spot and charges it as a booking does.
-- Any other class, or none: uses a pass entry.
create function public.attend_class(
    p_student_id uuid, p_class_id uuid, p_location_id uuid, p_class_time time, p_cover text, p_notes text
)
    returns jsonb
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_student public.student;
    v_tz text;
    v_today date;
    v_class public.class;
    v_booking public.class_booking;
    v_was_booked boolean := false;
    v_entry_id uuid;
    v_location uuid;
    v_starts_at timestamptz;
begin
    select * into v_student from public.student where id = p_student_id;
    v_tz := public.studio_timezone(v_student.tenant_id);
    v_today := public.studio_today(v_student.tenant_id);

    if p_class_id is not null then
        select * into v_class from public.class where id = p_class_id and tenant_id = v_student.tenant_id;
        if v_class.id is null then
            raise exception 'invalid_class';
        end if;
    end if;
    if p_location_id is not null and not exists (
        select 1 from public.location where id = p_location_id and tenant_id = v_student.tenant_id
    ) then
        raise exception 'invalid_location';
    end if;

    if p_class_id is null and exists (
        select 1 from public.class_booking b join public.class_session s on s.id = b.session_id
        where b.student_id = p_student_id and b.status = 'booked' and (s.starts_at at time zone v_tz)::date = v_today
    ) then
        -- Using an entry would charge them twice for the class they booked.
        raise exception 'booked_today';
    end if;

    if p_class_id is not null then
        select b.* into v_booking
        from public.class_booking b join public.class_session s on s.id = b.session_id
        where b.student_id = p_student_id and b.status in ('booked', 'attended', 'no_show')
          and s.class_id = p_class_id
          and (p_location_id is null or s.location_id = p_location_id)
          and (p_class_time is null or (s.starts_at at time zone v_tz)::time = p_class_time)
          and (s.starts_at at time zone v_tz)::date = v_today
        order by b.status = 'attended', abs(extract(epoch from s.starts_at - now()))
        limit 1
        for update of b;
    end if;

    if v_booking.id is not null then
        if v_booking.status = 'attended' then
            raise exception 'already_checked_in';
        end if;
        v_was_booked := true;
    elsif v_class.capacity is not null then
        select d.location_id, d.starts_at into v_location, v_starts_at
        from public.scheduled_dates(v_student.tenant_id, v_today, v_today, p_class_id) d
        where (p_location_id is null or d.location_id = p_location_id)
          and (p_class_time is null or (d.starts_at at time zone v_tz)::time = p_class_time)
        order by abs(extract(epoch from d.starts_at - now()))
        limit 1;
        if v_starts_at is null then
            raise exception 'not_scheduled';
        end if;
        v_booking := public.create_booking(p_student_id, p_class_id, v_location, v_starts_at, p_cover);
    else
        v_entry_id := (public.take_pass_entry(
            v_student.tenant_id, p_student_id, now(), p_class_id, p_location_id, p_notes)).id;
    end if;

    if v_booking.id is not null then
        update public.class_booking set status = 'attended', updated_at = now() where id = v_booking.id;
        v_entry_id := v_booking.punch_pass_entry_id;
    end if;

    return (
        select jsonb_build_object(
            'student_id', v_student.id,
            'student_name', btrim(concat_ws(' ', v_student.first_name, v_student.last_name)),
            'pass_name', p.name,
            'total_entries', p.total_entries,
            'remaining', public.punch_pass_remaining(p.id),
            'entry_id', v_entry_id,
            'was_booked', v_was_booked,
            'covered_by', coalesce(v_booking.covered_by, 'pass')
        )
        from (select 1) one
        left join public.punch_pass_entry e on e.id = v_entry_id
        left join public.punch_pass p on p.id = e.punch_pass_id
    );
end;
$$;

create function public.check_in_student(
    p_student_id uuid, p_class_id uuid default null, p_location_id uuid default null,
    p_class_time time default null, p_cover text default null
)
    returns jsonb
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
begin
    if not exists (
        select 1 from public.student s where s.id = p_student_id and public.is_tenant_member(s.tenant_id)
    ) then
        raise exception 'student_not_found';
    end if;
    return public.attend_class(p_student_id, p_class_id, p_location_id, p_class_time, p_cover, null);
end;
$$;

-- Today's spots still to check in. Someone who booked with the last class
-- of their pass has none left, and still has to get in.
create function public.bookings_today(p_student_id uuid)
    returns jsonb
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id,
        'class_id', s.class_id,
        'location_id', s.location_id,
        'class_time', to_char(s.starts_at at time zone public.studio_timezone(s.tenant_id), 'HH24:MI'),
        'covered_by', b.covered_by
    ) order by s.starts_at), '[]'::jsonb)
    from public.class_booking b
    join public.class_session s on s.id = b.session_id
    where b.student_id = p_student_id and b.status = 'booked'
      and (s.starts_at at time zone public.studio_timezone(s.tenant_id))::date = public.studio_today(s.tenant_id);
$$;

create function public.can_check_in(p_student_id uuid)
    returns boolean
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select (public.next_punch_pass(s.id)).id is not null
        or public.bookings_today(s.id) <> '[]'::jsonb
        or public.membership_covers(s.id, public.studio_today(s.tenant_id))
    from public.student s where s.id = p_student_id;
$$;

-- As in 026, for anyone who can get in: a usable pass, a spot booked for
-- today or a membership.
CREATE OR REPLACE FUNCTION public.issue_punch_checkin(p_studio_id uuid)
 RETURNS TABLE(token text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
#variable_conflict use_column
declare
    v_student_id uuid;
    v_token text;
    v_expires timestamptz := now() + interval '60 seconds';
begin
    select s.id into v_student_id
    from public.student s
    where s.tenant_id = p_studio_id and s.profile_id = auth.uid();
    if v_student_id is null then
        raise exception 'not_a_student';
    end if;

    if not public.can_check_in(v_student_id) then
        raise exception 'no_active_pass';
    end if;

    if (
        select count(*) from public.punch_checkin c
        where c.student_id = v_student_id and c.created_at > now() - interval '10 minutes'
    ) >= 20 then
        raise exception 'too_many_codes';
    end if;

    -- Only the newest code works. Scanned codes are left for staff to
    -- confirm; anything older than a day is housekeeping.
    delete from public.punch_checkin c
    where c.student_id = v_student_id
      and ((c.used_at is null and c.scanned_at is null) or c.created_at < now() - interval '1 day');

    v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

    insert into public.punch_checkin (token, tenant_id, student_id, profile_id, expires_at)
    values (v_token, p_studio_id, v_student_id, auth.uid(), v_expires);

    return query select v_token, v_expires;
end;
$function$;

create or replace function public.lookup_punch_checkin(p_token text)
    returns jsonb
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_checkin public.punch_checkin;
    v_pass public.punch_pass;
begin
    v_checkin := public.claim_punch_checkin(p_token);
    if not public.can_check_in(v_checkin.student_id) then
        raise exception 'no_active_pass';
    end if;
    v_pass := public.next_punch_pass(v_checkin.student_id);

    update public.punch_checkin
    set scanned_at = coalesce(scanned_at, now()), scanned_by = coalesce(scanned_by, auth.uid())
    where token = v_checkin.token;

    return (
        select jsonb_build_object(
            'student_id', s.id,
            'student_name', btrim(concat_ws(' ', s.first_name, s.last_name)),
            'pass_id', v_pass.id,
            'pass_name', v_pass.name,
            'total_entries', v_pass.total_entries,
            'remaining', case when v_pass.id is not null then public.punch_pass_remaining(v_pass.id) end,
            'expires_on', v_pass.expires_on,
            'bookings', public.bookings_today(s.id),
            'has_membership', public.membership_covers(s.id, public.studio_today(s.tenant_id))
        )
        from public.student s
        where s.id = v_checkin.student_id
    );
end;
$$;

drop function public.redeem_punch_checkin(text, uuid, uuid);
create function public.redeem_punch_checkin(
    p_token text, p_class_id uuid default null, p_location_id uuid default null, p_class_time time default null
)
    returns jsonb
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_checkin public.punch_checkin;
    v_result jsonb;
begin
    v_checkin := public.claim_punch_checkin(p_token);
    v_result := public.attend_class(
        v_checkin.student_id, p_class_id, p_location_id, p_class_time, null, 'QR check-in');
    update public.punch_checkin
    set used_at = now(),
        entry_id = (v_result ->> 'entry_id')::uuid,
        scanned_at = coalesce(scanned_at, now()),
        scanned_by = coalesce(scanned_by, auth.uid())
    where token = v_checkin.token;
    return v_result;
end;
$$;

-- ── Classes and schedules ───────────────────────────────────────────

create or replace function public.class_has_history(p_class_id uuid, p_tenant_id uuid)
    returns boolean
    language sql stable security definer
    set search_path to 'public', 'pg_temp'
as $$
    select exists (select 1 from public.payment where tenant_id = p_tenant_id and p_class_id = any (classes))
        or exists (select 1 from public.punch_pass_entry where tenant_id = p_tenant_id and class_id = p_class_id)
        or exists (select 1 from public.student_order
                   where tenant_id = p_tenant_id and status = 'open' and p_class_id = any (class_ids))
        or exists (select 1 from public.class_booking b join public.class_session s on s.id = b.session_id
                   where s.class_id = p_class_id);
$$;

-- As in 032, but not while someone has a spot in it.
create or replace function public.remove_class(p_class_id uuid)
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
    if exists (
        select 1 from public.class_booking b join public.class_session s on s.id = b.session_id
        where s.class_id = p_class_id and b.status = 'booked' and s.starts_at > now()
    ) then
        raise exception 'class_has_bookings';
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

-- Saves a period's weekly schedule, all or nothing. Slots that didn't
-- change keep their row. p_slots: [{ location_id, class_id, day_of_week,
-- class_time, sort_order, capacity }]. p_details: also the period's
-- { name, start_date, end_date, prices }, which can take dates away too.
--
-- If a date someone booked would no longer exist, nothing is saved and
-- slots_have_bookings lists those dates in the error's detail. With
-- p_release they are cancelled and everyone gets their class back.
create function public.save_period_schedule(
    p_period_id uuid, p_slots jsonb, p_details jsonb default null, p_release boolean default false
)
    returns void
    language plpgsql security definer
    set search_path to 'public', 'pg_temp'
as $$
declare
    v_tenant uuid;
    v_tz text;
    v_today date;
    v_last date;
    v_booked uuid[];
    v_lost jsonb;
begin
    select tenant_id into v_tenant from public.period where id = p_period_id for update;
    if v_tenant is null or not public.has_tenant_role(v_tenant, array['admin']) then
        raise exception 'period_not_found';
    end if;
    if exists (
        select 1 from jsonb_to_recordset(p_slots) as n (class_id uuid, location_id uuid)
        where not exists (select 1 from public.class c where c.id = n.class_id and c.tenant_id = v_tenant)
           or not exists (select 1 from public.location l where l.id = n.location_id and l.tenant_id = v_tenant)
    ) then
        raise exception 'invalid_slot';
    end if;
    v_tz := public.studio_timezone(v_tenant);
    v_today := public.studio_today(v_tenant);

    -- Dates with someone booked that are on the schedule now. Locked, so
    -- nobody books one while it's being taken off.
    perform 1 from public.class_session where tenant_id = v_tenant and starts_at > now() order by id for update;
    select max((s.starts_at at time zone v_tz)::date) into v_last
    from public.class_session s where s.tenant_id = v_tenant and s.starts_at > now();
    select array_agg(s.id) into v_booked
    from public.class_session s
    join public.scheduled_dates(v_tenant, v_today, v_last) d
        on d.class_id = s.class_id and d.location_id = s.location_id and d.starts_at = s.starts_at
    where s.starts_at > now()
      and exists (select 1 from public.class_booking b where b.session_id = s.id and b.status = 'booked');

    if p_details is not null then
        update public.period
        set name = p_details ->> 'name',
            start_date = (p_details ->> 'start_date')::date,
            end_date = (p_details ->> 'end_date')::date,
            prices = array(select value::numeric from jsonb_array_elements_text(p_details -> 'prices') with ordinality order by ordinality)
        where id = p_period_id;
    end if;

    create temporary table new_slot on commit drop as
    select distinct on (location_id, class_id, day_of_week, class_time) *
    from jsonb_to_recordset(p_slots) as n (
        location_id uuid, class_id uuid, day_of_week text, class_time time, sort_order integer, capacity integer
    );
    delete from public.period_location_class plc
    where plc.period_id = p_period_id and not exists (
        select 1 from new_slot n
        where n.location_id = plc.location_id and n.class_id = plc.class_id
          and n.day_of_week = plc.day_of_week and n.class_time = plc.class_time
    );
    update public.period_location_class plc
    set sort_order = coalesce(n.sort_order, 0), capacity = n.capacity
    from new_slot n
    where plc.period_id = p_period_id
      and n.location_id = plc.location_id and n.class_id = plc.class_id
      and n.day_of_week = plc.day_of_week and n.class_time = plc.class_time
      and (plc.sort_order, plc.capacity) is distinct from (coalesce(n.sort_order, 0), n.capacity);
    insert into public.period_location_class
        (tenant_id, period_id, location_id, class_id, day_of_week, class_time, sort_order, capacity)
    select v_tenant, p_period_id, n.location_id, n.class_id, n.day_of_week, n.class_time, coalesce(n.sort_order, 0), n.capacity
    from new_slot n
    where not exists (
        select 1 from public.period_location_class plc
        where plc.period_id = p_period_id
          and n.location_id = plc.location_id and n.class_id = plc.class_id
          and n.day_of_week = plc.day_of_week and n.class_time = plc.class_time
    );
    drop table new_slot;

    select jsonb_agg(jsonb_build_object(
        'session_id', s.id,
        'class_id', s.class_id,
        'day', (s.starts_at at time zone v_tz)::date,
        'class_time', to_char(s.starts_at at time zone v_tz, 'HH24:MI'),
        'booked', (select count(*) from public.class_booking b where b.session_id = s.id and b.status = 'booked')
    ) order by s.starts_at) into v_lost
    from public.class_session s
    where s.id = any (v_booked) and not exists (
        select 1 from public.scheduled_dates(v_tenant, v_today, v_last, s.class_id) d
        where d.location_id = s.location_id and d.starts_at = s.starts_at
    );
    if v_lost is not null then
        if not p_release then
            raise exception 'slots_have_bookings' using detail = v_lost::text;
        end if;
        perform public.release_session((lost ->> 'session_id')::uuid) from jsonb_array_elements(v_lost) lost;
    end if;
end;
$$;

-- As in 032; also copies each slot's own maximum.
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
                    (period_id, location_id, class_id, day_of_week, class_time, sort_order, capacity, tenant_id)
                select new_period_id, plc.location_id, plc.class_id, plc.day_of_week, plc.class_time, plc.sort_order, plc.capacity, t.id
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

-- ── Who can call what ───────────────────────────────────────────────

do $$
declare
    f regprocedure;
begin
    for f in
        select p.oid::regprocedure from pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and p.proname in (
              'free_spot_of_entry', 'return_entry_of_deleted_booking', 'guard_class_capacity', 'booking_rules',
              'scheduled_dates', 'class_dates', 'pass_for_day', 'take_pass_entry', 'membership_covers',
              'create_booking', 'book_class', 'claim_booking', 'cancel_booking', 'mark_booking', 'release_session',
              'cancel_class_date', 'restore_class_date', 'attend_class', 'check_in_student', 'bookings_today',
              'can_check_in', 'redeem_punch_checkin', 'save_period_schedule'
          )
    loop
        execute format('revoke execute on function %s from public, anon, authenticated', f);
    end loop;
    foreach f in array array[
        'public.class_dates(uuid, date, date, uuid)',
        'public.book_class(uuid, uuid, uuid, timestamptz, text)',
        'public.cancel_booking(uuid, boolean)',
        'public.mark_booking(uuid, text)',
        'public.cancel_class_date(uuid, uuid, timestamptz)',
        'public.restore_class_date(uuid)',
        'public.check_in_student(uuid, uuid, uuid, time, text)',
        'public.redeem_punch_checkin(text, uuid, uuid, time)',
        'public.save_period_schedule(uuid, jsonb, jsonb, boolean)'
    ]::regprocedure[] loop
        execute format('grant execute on function %s to authenticated', f);
    end loop;
end;
$$;

commit;
