-- Stubs mínimos do Supabase para testar o schema num Postgres puro.
-- Só para teste local (container descartável); nunca rode em produção.
-- Os papéis anon e authenticated são do cluster e são criados pelo run-*.sh.

create schema if not exists auth;

-- O PostgREST grava os claims do JWT em request.jwt.claims; auth.jwt() lê de lá.
create or replace function auth.jwt()
returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;

grant usage on schema auth   to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Grants padrão do Supabase: tudo em public para anon e authenticated
-- (a proteção real é a RLS e os revokes do schema).
grant all on all tables    in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
grant all on all functions in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables    to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
