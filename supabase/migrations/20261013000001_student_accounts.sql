-- Student accounts for the mobile app (backlog 003).
--
-- Who is what:
--   * Staff / admin  = a row in user_tenant (unchanged; the only thing
--     that grants dashboard or studio-data access).
--   * Student        = a student row (added by the studio) whose
--     profile_id is this login's profile. A login sees only its own
--     linked rows. Staff can be students too (at their own studio or
--     another): both links live side by side on the same profile.
--   * profiles.role  = 'student' only labels a mobile-only account so
--     the dashboard sends it away instead of into "Create your studio".
--     It grants nothing.
--
-- 1. student.profile_id → profiles.id links a studio's student record
--    to a person's profile (one profile, many studios; at most one
--    record per studio). Set only by link_student_account() (confirmed
--    email match), never by staff or the student: column grants leave
--    it out. Deleting the account (auth.users → profiles cascade)
--    unlinks the record and keeps the studio's history.
--
-- 2. profiles.role was writable by its owner ("Users can update own
--    profile." + table-wide UPDATE grant), so anyone could relabel
--    themselves. Writes are now limited to the columns the apps edit;
--    role changes only inside the functions below. Profiles are created
--    by handle_new_user, so direct INSERT is revoked too.
--
-- 3. link_student_account(), called by the mobile app on every sign-in:
--    labels the account 'student' unless it's already staff (or has a
--    pending staff invite), links every unlinked student row whose email
--    matches the caller's *confirmed* auth email (one per studio), and
--    returns the caller's student records.
--
-- 4. Students can read their own student rows (profile_id = auth.uid()).
--
-- 5. accept_pending_invites: a student who is later invited as staff
--    stops being labelled 'student', so the dashboard lets them in.
--
-- No data changes beyond the new nullable column.

begin;

-- 1. student.profile_id ---------------------------------------------------

alter table public.student
  add column profile_id uuid references public.profiles(id) on delete set null;

comment on column public.student.profile_id is 'The student''s own profile (mobile app login). Set by link_student_account() on a confirmed email match.';

create unique index student_tenant_profile_idx on public.student (tenant_id, profile_id) where profile_id is not null;
create index student_profile_id_idx on public.student (profile_id);

revoke insert, update on public.student from anon, authenticated;
grant insert (first_name, last_name, date_of_birth, email, phone, notes, is_active, classes, credit, tenant_id)
  on public.student to authenticated;
grant update (first_name, last_name, date_of_birth, email, phone, notes, is_active, classes, credit, tenant_id)
  on public.student to authenticated;

-- 2. profiles.role --------------------------------------------------------

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, avatar_url, push_token, tours_seen) on public.profiles to authenticated;

drop policy if exists "Users can insert their own profile." on public.profiles;

-- 3. link_student_account -------------------------------------------------

create or replace function public.link_student_account()
returns table (student_id uuid, studio_id uuid, studio_name text, first_name text, last_name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  caller_email text;
begin
  if auth.uid() is null then
    raise exception 'must be authenticated';
  end if;

  select u.email into caller_email
  from auth.users u
  where u.id = auth.uid()
    and u.email_confirmed_at is not null;

  update public.profiles p
  set role = 'student'
  where p.id = auth.uid()
    and p.role is distinct from 'student'
    and not exists (select 1 from public.user_tenant ut where ut.user_id = auth.uid())
    and not exists (
      select 1 from public.tenant_invite ti
      where ti.status = 'pending'
        and caller_email is not null
        and lower(ti.email) = lower(caller_email)
    );

  if caller_email is not null then
    -- Oldest matching record per studio, skipping studios this login is
    -- already linked to (duplicates by email stay for staff to merge).
    update public.student s
    set profile_id = auth.uid()
    where s.id in (
      select distinct on (c.tenant_id) c.id
      from public.student c
      where c.profile_id is null
        and lower(btrim(c.email)) = lower(caller_email)
        and not exists (
          select 1 from public.student l
          where l.tenant_id = c.tenant_id and l.profile_id = auth.uid()
        )
      order by c.tenant_id, c.created_at
    );
  end if;

  return query
  select s.id, s.tenant_id, t.name, s.first_name, s.last_name
  from public.student s
  join public.tenant t on t.id = s.tenant_id
  where s.profile_id = auth.uid()
  order by t.name;
end;
$$;

comment on function public.link_student_account() is 'Mobile sign-in: labels a non-staff account as student, links student rows matching the confirmed auth email, returns the caller''s student records.';

revoke execute on function public.link_student_account() from public, anon;
grant execute on function public.link_student_account() to authenticated;

-- 4. Students read their own records --------------------------------------

create policy "students read own record" on public.student
  for select to authenticated
  using (profile_id = auth.uid());

-- 5. accept_pending_invites: student → staff --------------------------------

create or replace function public.accept_pending_invites()
returns setof public.tenant
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    caller_email text;
    invite public.tenant_invite;
begin
    if auth.uid() is null then
        raise exception 'must be authenticated to accept invites';
    end if;

    select u.email into caller_email
    from auth.users u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null;
    if caller_email is null then
        return;
    end if;

    for invite in
        select *
        from public.tenant_invite
        where status = 'pending'
          and lower(email) = lower(caller_email)
        order by created_at asc
    loop
        insert into public.user_tenant (user_id, tenant_id, role)
        values (auth.uid(), invite.tenant_id, invite.role)
        on conflict (user_id, tenant_id) do nothing;

        update public.tenant_invite
        set status = 'accepted', accepted_at = now()
        where id = invite.id;

        -- Now staff somewhere: no longer a mobile-only account.
        update public.profiles
        set role = 'user'
        where id = auth.uid() and role = 'student';

        return query select * from public.tenant where id = invite.tenant_id;
    end loop;

    return;
end;
$$;

comment on function public.accept_pending_invites() is 'Attaches the calling user to every tenant that has a pending invite for their confirmed auth email. Called on login.';

commit;
