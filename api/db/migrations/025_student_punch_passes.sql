-- Punch pass balance and history for the student app (backlog 003 v1).
--
-- my_punch_passes() returns the caller's own passes — across every
-- studio where a student record is linked to their profile (023) — with
-- only what a student should see: pass name, entries, price, dates,
-- status and each punch's date, class and location. Staff-only fields
-- (notes, payment method, who sold or punched) stay out. The tables'
-- RLS is unchanged.
--
-- Status matches the dashboard (api/punch_pass/punch_pass.js passStatus),
-- judged on today in the studio's timezone:
--   used_up  no entries left (wins over expired)
--   expired  past expires_on
--   active   usable; in_use marks the one the next punch takes (oldest
--            first, same order as record_punch)
--
-- Needs 024 (studio_today). No data changes.

begin;

create or replace function public.my_punch_passes()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with passes as (
    select
      p.*,
      s.tenant_id as studio_id,
      t.name as studio_name,
      public.studio_today(s.tenant_id) as today,
      (select count(*) from public.punch_pass_entry e where e.punch_pass_id = p.id)::int as used
    from public.punch_pass p
    join public.student s on s.id = p.student_id
    join public.tenant t on t.id = s.tenant_id
    where s.profile_id = auth.uid()
  ),
  rated as (
    select
      passes.*,
      case
        when used >= total_entries then 'used_up'
        when expires_on is not null and expires_on < today then 'expired'
        else 'active'
      end as status
    from passes
  ),
  ranked as (
    select
      rated.*,
      status = 'active' and row_number() over (
        partition by student_id, status = 'active' order by purchased_on, created_at
      ) = 1 as in_use
    from rated
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'studio_id', r.studio_id,
    'studio_name', r.studio_name,
    'name', r.name,
    'total_entries', r.total_entries,
    'used', r.used,
    'remaining', greatest(r.total_entries - r.used, 0),
    'price', r.price,
    'purchased_on', r.purchased_on,
    'expires_on', r.expires_on,
    'status', r.status,
    'in_use', r.in_use,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'used_at', e.used_at,
        'class_name', c.name,
        'location_name', l.name
      ) order by e.used_at desc)
      from public.punch_pass_entry e
      left join public.class c on c.id = e.class_id
      left join public.location l on l.id = e.location_id
      where e.punch_pass_id = r.id
    ), '[]'::jsonb)
  ) order by r.studio_name, r.status <> 'active', r.purchased_on desc, r.created_at desc), '[]'::jsonb)
  from ranked r;
$$;

comment on function public.my_punch_passes() is 'Student app: the caller''s own punch passes (all linked studios) with status, balance and punches. No staff-only fields.';

revoke execute on function public.my_punch_passes() from public, anon;
grant execute on function public.my_punch_passes() to authenticated;

commit;
