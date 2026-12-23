-- Stands in for what Cloud SQL sets up. cloudsqladmin is the superuser we never get;
-- `postgres` is what we do get: it can create roles, but isn't a superuser and has no BYPASSRLS.
create role postgres login password 'poc' createrole createdb nosuperuser nobypassrls;
alter database ritmopass owner to postgres;
create schema extensions authorization postgres;
create extension pg_cron with schema pg_catalog;
create extension pg_stat_statements with schema extensions;
grant usage on schema cron to postgres;
