-- Language per person (backlog 008). null = never chosen: the page follows
-- the NEXT_LOCALE cookie or the domain. Set when the person picks one
-- (onboarding, Settings, the staff sidebar). Independent of the studio's
-- country (tenant.market).

alter table public.profiles
    add column locale text
    constraint profiles_locale_check check (locale in ('en', 'es'));

comment on column public.profiles.locale is
    'The person''s language for the dashboard (en | es); null until chosen. The app keeps the NEXT_LOCALE cookie in step with it.';

-- Migration 023 limits profile updates to a list of columns; add locale.
grant update (locale) on public.profiles to authenticated;
