-- Events: only admins manage them, everyone can see them (2026-12-21).
--
-- 1. Creating, changing and deleting an event is for studio admins. Front
--    desk (staff) still reads events and records event payments: SELECT on
--    events and every event_payment policy are unchanged.
-- 2. public_studio_schedule() (024) also returns the studio's next 20
--    events from today on: name, date, advance and day-of price. Never who
--    paid. Same rules as schedules: public, only for listed studios.
--
-- No data changes. Safe to run before or after the app is deployed.

begin;

drop policy if exists "tenant members insert" on public.events;
drop policy if exists "tenant members update" on public.events;
drop policy if exists "tenant members delete" on public.events;
drop policy if exists "tenant admins insert" on public.events;
drop policy if exists "tenant admins update" on public.events;
drop policy if exists "tenant admins delete" on public.events;

create policy "tenant admins insert" on public.events for insert
  with check (public.has_tenant_role(tenant_id, array['admin']));
create policy "tenant admins update" on public.events for update
  using (public.has_tenant_role(tenant_id, array['admin']))
  with check (public.has_tenant_role(tenant_id, array['admin']));
create policy "tenant admins delete" on public.events for delete
  using (public.has_tenant_role(tenant_id, array['admin']));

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
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'name', e.event_name,
        'date', e.event_date,
        'advance_price', e.event_price,
        'day_of_price', e.date_of_event_price
      ) order by e.event_date, e.event_name)
      from (
        select * from public.events ev
        where ev.tenant_id = t.id and ev.event_date >= public.studio_today(t.id)
        order by ev.event_date, ev.event_name
        limit 20
      ) e
    ), '[]'::jsonb)
  )
  from public.tenant t
  where t.id = p_studio_id
    and exists (select 1 from public.public_periods(t.id));
$$;

comment on function public.public_studio_schedule(uuid) is 'Public schedule of one studio: active locations, its current + next period (classes, times, prices) and its upcoming events. Null when the studio isn''t listed.';

commit;
