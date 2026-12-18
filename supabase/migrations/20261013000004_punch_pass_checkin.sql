-- Punch pass QR check-in (backlog 003 v1, → 004).
--
-- The student taps "Check in" in the app, which shows a QR code; staff
-- scan it on the dashboard's Check-in page, see who it is and their
-- balance, and confirm — that records a punch through record_punch.
--
-- The QR holds a random single-use code (punch_checkin.token), never a
-- student id, valid for 60 seconds. The app asks for a fresh code before
-- the old one runs out, so a screenshot or a code shared with someone
-- else stops working within a minute. Once staff have scanned a code,
-- they get 5 minutes to confirm it (pick the class, etc.).
--
--   issue_punch_checkin(studio)          student: a new code for their
--                                        record at that studio
--   punch_checkin_status(token)          student: pending / scanned /
--                                        used / expired, + new balance
--   lookup_punch_checkin(token)          staff: who it is and the pass
--                                        the punch will use; marks it
--                                        scanned
--   redeem_punch_checkin(token, class, location)
--                                        staff: records the punch
--
-- Errors (raised as the exception message):
--   not_a_student    caller has no linked student record at that studio
--   no_active_pass   no pass with entries left (as in record_punch)
--   too_many_codes   more than 20 codes in 10 minutes for one student
--   invalid_code     unknown code, or a code from another studio
--   code_expired     not scanned within 60 s / not confirmed within 5 min
--   code_used        already checked in
--
-- punch_checkin has RLS on and no policies: only these functions touch
-- it. Needs 019 (record_punch), 023 (student.profile_id), 024
-- (studio_today). No data changes.

begin;

create table public.punch_checkin (
    token text primary key,
    tenant_id uuid not null references public.tenant(id) on delete cascade,
    student_id uuid not null references public.student(id) on delete cascade,
    profile_id uuid not null references public.profiles(id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    scanned_at timestamptz,
    scanned_by uuid references public.profiles(id) on delete set null,
    used_at timestamptz,
    entry_id uuid references public.punch_pass_entry(id) on delete set null
);

comment on table public.punch_checkin is 'Single-use QR check-in codes for punch passes. Only the *_punch_checkin functions read or write it.';

create index punch_checkin_student_id_idx on public.punch_checkin(student_id, created_at);

alter table public.punch_checkin enable row level security;
revoke all on public.punch_checkin from anon, authenticated;

-- The pass the next punch will take for a student, judged today in the
-- studio's timezone — same rule as record_punch. Null when none.
create or replace function public.next_punch_pass(p_student_id uuid)
returns public.punch_pass
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.*
  from public.punch_pass p
  where p.student_id = p_student_id
    and (p.expires_on is null or p.expires_on >= public.studio_today(p.tenant_id))
    and (select count(*) from public.punch_pass_entry e where e.punch_pass_id = p.id) < p.total_entries
  order by p.purchased_on, p.created_at
  limit 1;
$$;

revoke execute on function public.next_punch_pass(uuid) from public, anon, authenticated;

create or replace function public.punch_pass_remaining(p_pass_id uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select greatest(p.total_entries - (select count(*) from public.punch_pass_entry e where e.punch_pass_id = p.id)::int, 0)
  from public.punch_pass p
  where p.id = p_pass_id;
$$;

revoke execute on function public.punch_pass_remaining(uuid) from public, anon, authenticated;

-- Student ------------------------------------------------------------------

create or replace function public.issue_punch_checkin(p_studio_id uuid)
returns table (token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

    if (public.next_punch_pass(v_student_id)).id is null then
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
$$;

comment on function public.issue_punch_checkin(uuid) is 'Student app: a fresh 60-second QR check-in code for the caller''s punch pass at a studio.';

-- pending | scanned | used | expired. For "used", the pass name and the
-- entries left after the punch.
create or replace function public.punch_checkin_status(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'status', case
      when c.used_at is not null then 'used'
      when c.scanned_at is not null and now() < c.scanned_at + interval '5 minutes' then 'scanned'
      when c.scanned_at is null and now() < c.expires_at then 'pending'
      else 'expired'
    end,
    'pass_name', p.name,
    'remaining', public.punch_pass_remaining(p.id)
  )
  from public.punch_checkin c
  left join public.punch_pass_entry e on e.id = c.entry_id
  left join public.punch_pass p on p.id = e.punch_pass_id
  where c.token = p_token and c.profile_id = auth.uid();
$$;

comment on function public.punch_checkin_status(text) is 'Student app: whether the caller''s check-in code was scanned or used yet, and the balance after it.';

-- Staff --------------------------------------------------------------------

-- Locks and validates a code for the calling staff member. Shared by
-- lookup and redeem.
create or replace function public.claim_punch_checkin(p_token text)
returns public.punch_checkin
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_checkin public.punch_checkin;
begin
    select * into v_checkin from public.punch_checkin where token = btrim(p_token) for update;
    if v_checkin.token is null or not public.is_tenant_member(v_checkin.tenant_id) then
        raise exception 'invalid_code';
    end if;
    if v_checkin.used_at is not null then
        raise exception 'code_used';
    end if;
    if (v_checkin.scanned_at is null and now() >= v_checkin.expires_at)
       or (v_checkin.scanned_at is not null and now() >= v_checkin.scanned_at + interval '5 minutes') then
        raise exception 'code_expired';
    end if;
    return v_checkin;
end;
$$;

revoke execute on function public.claim_punch_checkin(text) from public, anon, authenticated;

create or replace function public.lookup_punch_checkin(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_checkin public.punch_checkin;
    v_pass public.punch_pass;
begin
    v_checkin := public.claim_punch_checkin(p_token);

    v_pass := public.next_punch_pass(v_checkin.student_id);
    if v_pass.id is null then
        raise exception 'no_active_pass';
    end if;

    update public.punch_checkin
    set scanned_at = coalesce(scanned_at, now()), scanned_by = coalesce(scanned_by, auth.uid())
    where token = v_checkin.token;

    return (
        select jsonb_build_object(
            'student_id', s.id,
            'student_name', btrim(s.first_name || ' ' || s.last_name),
            'pass_id', v_pass.id,
            'pass_name', v_pass.name,
            'total_entries', v_pass.total_entries,
            'remaining', public.punch_pass_remaining(v_pass.id),
            'expires_on', v_pass.expires_on
        )
        from public.student s
        where s.id = v_checkin.student_id
    );
end;
$$;

comment on function public.lookup_punch_checkin(text) is 'Dashboard scanner: who a check-in code belongs to and the pass the punch will use. Marks the code scanned.';

create or replace function public.redeem_punch_checkin(
    p_token text,
    p_class_id uuid default null,
    p_location_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_checkin public.punch_checkin;
    v_entry public.punch_pass_entry;
begin
    v_checkin := public.claim_punch_checkin(p_token);

    -- record_punch re-checks the caller's studio membership, the class
    -- and location, and picks (and locks) the pass.
    v_entry := public.record_punch(v_checkin.student_id, now(), p_class_id, p_location_id, 'QR check-in');

    update public.punch_checkin
    set used_at = now(),
        entry_id = v_entry.id,
        scanned_at = coalesce(scanned_at, now()),
        scanned_by = coalesce(scanned_by, auth.uid())
    where token = v_checkin.token;

    return (
        select jsonb_build_object(
            'student_id', s.id,
            'student_name', btrim(s.first_name || ' ' || s.last_name),
            'pass_name', p.name,
            'total_entries', p.total_entries,
            'remaining', public.punch_pass_remaining(p.id),
            'entry_id', v_entry.id
        )
        from public.punch_pass p
        join public.student s on s.id = p.student_id
        where p.id = v_entry.punch_pass_id
    );
end;
$$;

comment on function public.redeem_punch_checkin(text, uuid, uuid) is 'Dashboard scanner: records the punch for a scanned check-in code (single use).';

revoke execute on function public.issue_punch_checkin(uuid) from public, anon;
revoke execute on function public.punch_checkin_status(text) from public, anon;
revoke execute on function public.lookup_punch_checkin(text) from public, anon;
revoke execute on function public.redeem_punch_checkin(text, uuid, uuid) from public, anon;
grant execute on function public.issue_punch_checkin(uuid) to authenticated;
grant execute on function public.punch_checkin_status(text) to authenticated;
grant execute on function public.lookup_punch_checkin(text) to authenticated;
grant execute on function public.redeem_punch_checkin(text, uuid, uuid) to authenticated;

commit;
