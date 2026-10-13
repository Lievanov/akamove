-- Public studio directory and schedules for the mobile app (backlog 003).
--
-- Every studio's schedule is public: name, active locations, and the
-- current and next period's classes (day, time, class, level, type,
-- location) with the period's prices. Nothing else — no students,
-- payments, instructors or settings. Studios aren't asked to opt in;
-- the privacy policy says schedules are public (backlog 006, Phase 4).
--
-- Served by two read-only SECURITY DEFINER functions, callable signed
-- out (anon) so people can browse before creating an account. The
-- tables' own RLS is unchanged: studio data stays studio-only.
--
-- A studio is listed when it has a period that hasn't ended (in the
-- studio's settings.timezone) with at least one scheduled class.
-- Empty, lapsed and never-set-up studios don't show up.
--
--   public_studios(search)          → listed studios, optional name /
--                                     location search, at most 50
--   public_studio_schedule(studio)  → jsonb: studio, locations, and up
--                                     to two periods (current + next)
--
-- No data changes.

begin;

-- Today's date in a studio's timezone (same default as the app and
-- record_punch).
create or replace function public.studio_today(p_tenant_id uuid)
returns date
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (now() at time zone coalesce(
    (select nullif(btrim(s.value #>> '{}'), '') from public.settings s
     where s.tenant_id = p_tenant_id and s.key = 'timezone'),
    'America/Indiana/Indianapolis'
  ))::date;
$$;

revoke execute on function public.studio_today(uuid) from public, anon, authenticated;

-- Periods shown publicly: not ended yet, with at least one class slot.
create or replace function public.public_periods(p_tenant_id uuid)
returns setof public.period
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.*
  from public.period p
  where p.tenant_id = p_tenant_id
    and p.end_date >= public.studio_today(p_tenant_id)
    and exists (select 1 from public.period_location_class plc where plc.period_id = p.id)
  order by p.start_date
  limit 2;
$$;

revoke execute on function public.public_periods(uuid) from public, anon, authenticated;

create or replace function public.public_studios(p_search text default null)
returns table (studio_id uuid, name text, locations text[], period_name text, period_start date, period_end date)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with term as (
    select '%' || replace(replace(replace(btrim(coalesce(p_search, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select t.id, t.name, l.names, cur.name, cur.start_date, cur.end_date
  from public.tenant t
  cross join term
  cross join lateral (select * from public.public_periods(t.id) limit 1) cur
  left join lateral (
    select array_agg(loc.name order by loc.name) as names,
           string_agg(loc.name || ' ' || loc.address, ' ') as haystack
    from public.location loc
    where loc.tenant_id = t.id and loc.is_active
  ) l on true
  where t.name ilike term.pattern or coalesce(l.haystack, '') ilike term.pattern
  order by t.name
  limit 50;
$$;

comment on function public.public_studios(text) is 'Public directory: studios with a current or upcoming schedule, optionally filtered by name or location. Mobile app, signed in or out.';

create or replace function public.public_studio_schedule(p_studio_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'studio', jsonb_build_object('id', t.id, 'name', t.name),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object('id', loc.id, 'name', loc.name, 'address', loc.address) order by loc.name)
      from public.location loc
      where loc.tenant_id = t.id and loc.is_active
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'start_date', p.start_date,
        'end_date', p.end_date,
        'prices', coalesce(to_jsonb(p.prices), '[]'::jsonb),
        'slots', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', plc.id,
            'day_of_week', plc.day_of_week,
            'class_time', to_char(plc.class_time, 'HH24:MI'),
            'class_name', c.name,
            'level', c.level,
            'class_type', ct.name,
            'location_id', loc.id,
            'location_name', loc.name
          ) order by
            array_position(array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'], plc.day_of_week),
            plc.class_time, plc.sort_order, c.name)
          from public.period_location_class plc
          join public.class c on c.id = plc.class_id
          left join public.class_type ct on ct.id = c.class_type
          join public.location loc on loc.id = plc.location_id
          where plc.period_id = p.id and loc.is_active
        ), '[]'::jsonb)
      ) order by p.start_date)
      from public.public_periods(t.id) p
    ), '[]'::jsonb)
  )
  from public.tenant t
  where t.id = p_studio_id
    and exists (select 1 from public.public_periods(t.id));
$$;

comment on function public.public_studio_schedule(uuid) is 'Public schedule of one studio: active locations and its current + next period (classes, times, prices). Null when the studio isn''t listed.';

revoke execute on function public.public_studios(text) from public;
revoke execute on function public.public_studio_schedule(uuid) from public;
grant execute on function public.public_studios(text) to anon, authenticated;
grant execute on function public.public_studio_schedule(uuid) to anon, authenticated;

commit;
