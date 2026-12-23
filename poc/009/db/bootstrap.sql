-- Everything the migrations used to get from Supabase, as plain SQL. Runs as `postgres`.

-- What a request is allowed to be. Same names as before, so the 90 policies and all grants stay as they are.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;

-- Who connects. None of them has any rights until it switches role (noinherit).
create role app_web login password 'poc' noinherit;    -- web requests: anon or authenticated
create role app_jobs login password 'poc' noinherit;   -- webhooks and nightly jobs
create role app_login login password 'poc' noinherit;  -- Better Auth: only the login schema
grant anon, authenticated to app_web;
grant service_role to app_jobs;

grant usage on schema public, extensions to anon, authenticated, service_role;

create schema login;
grant usage on schema login to app_login;
alter default privileges in schema login grant select, insert, update, delete on tables to app_login;

-- Replaces auth.uid() and auth.jwt() ->> 'role'. Set by the server for one transaction.
create schema app;
grant usage on schema app to anon, authenticated, service_role;
create function app.user_id() returns uuid language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function app.request_role() returns text language sql stable
  as $$ select coalesce(current_setting('app.role', true), '') $$;
