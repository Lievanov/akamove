-- service_role used to skip RLS (BYPASSRLS), which we may not be able to grant on Cloud SQL.
-- An explicit policy per table does the same without that attribute.
do $$
declare t record;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace
           and c.relkind in ('r', 'p') and c.relrowsecurity
  loop
    execute format('create policy "server jobs" on public.%I to service_role using (true) with check (true)', t.relname);
  end loop;
end $$;

select cron.schedule('expire-due-trials', '0 * * * *', 'select public.expire_due_trials()');
select cron.schedule('auto-create-periods', '10 * * * *', 'select public.auto_create_periods()');
