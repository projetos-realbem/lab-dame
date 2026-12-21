-- Testes do INSERT em public.problemas (migração 20261216c).
-- Rode num banco local com supabase_stubs.sql e o schema aplicados
-- (o run-insert-problemas.sh faz tudo num container descartável).
-- Cada verificação imprime "OK: ..." ou "FALHOU: ..."; o runner conta.
-- Dados fictícios.

\set ON_ERROR_STOP 0
reset role;

-- ---------- helpers (schema t, só de teste) ----------
drop schema if exists t cascade;
create schema t;
grant usage on schema t to anon, authenticated;

-- Simula o INSERT do PostgREST: só as colunas presentes no payload,
-- com RETURNING apenas quando o cliente pede .select().
create function t.api_insert(payload jsonb, com_retorno boolean default false)
returns jsonb language plpgsql as $$
declare
  cols text;
  cmd  text;
  r    jsonb;
begin
  select string_agg(quote_ident(k), ', ') into cols from jsonb_object_keys(payload) k;
  cmd := format(
    'insert into public.problemas (%1$s) select %1$s from jsonb_populate_recordset(null::public.problemas, %2$L::jsonb)',
    cols, jsonb_build_array(payload));
  if com_retorno then
    execute cmd || ' returning to_jsonb(problemas.*)' into r;
  else
    execute cmd;
  end if;
  return r;
end $$;

create function t.aceito(payload jsonb, descr text, com_retorno boolean default false)
returns jsonb language plpgsql as $$
declare r jsonb;
begin
  r := t.api_insert(payload, com_retorno);
  raise notice 'OK: % -> aceito', descr;
  return r;
exception when others then
  raise notice 'FALHOU: % -> deveria aceitar, deu % (%)', descr, sqlstate, sqlerrm;
  return null;
end $$;

-- Negado = sem privilégio de coluna, RLS (ambos 42501) ou coluna inexistente
-- (42703, quando a 20261216b já removeu sessao_id).
create function t.negado(payload jsonb, descr text)
returns void language plpgsql as $$
begin
  perform t.api_insert(payload);
  raise notice 'FALHOU: % -> deveria negar, foi aceito', descr;
exception
  when insufficient_privilege then raise notice 'OK: % -> negado (%)', descr, sqlerrm;
  when undefined_column      then raise notice 'OK: % -> coluna inexistente (%)', descr, sqlerrm;
  when others                then raise notice 'FALHOU: % -> erro inesperado % (%)', descr, sqlstate, sqlerrm;
end $$;

create function t.confere(cond boolean, descr text)
returns void language plpgsql as $$
begin
  if cond then raise notice 'OK: %', descr;
  else raise notice 'FALHOU: %', descr; end if;
end $$;

grant execute on all functions in schema t to anon, authenticated;

create temp table base as select jsonb_build_object(
  'titulo', 'Planilha manual de horas', 'solicitante', 'Pessoa Teste',
  'area', 'Financeiro', 'descricao', 'Descrição fictícia',
  'impacto', 'Tempo', 'impactos_json', '{"Tempo": 2}'::jsonb,
  'esforco', null, 'status', 'Novo') as p;
grant select on base to anon, authenticated;

delete from public.admins where email in ('admin@exemplo.test');
insert into public.admins (email) values ('admin@exemplo.test');

-- ---------- anon (formulário público, sem login) ----------
set role anon;
set request.jwt.claims = '{"role":"anon"}';

select t.aceito(p, 'anon: payload do formulário público') from base;
select t.aceito(p - 'status' - 'esforco', 'anon: sem status/esforco (default Novo)') from base;
select t.negado(p || '{"codigo":"IA-P999"}', 'anon: codigo informado') from base;
select t.negado(p || '{"codigo":null}', 'anon: codigo null') from base;
select t.negado(p || jsonb_build_object('id', gen_random_uuid()), 'anon: id') from base;
select t.negado(p || '{"criado_em":"2020-01-01T00:00:00Z"}', 'anon: criado_em') from base;
select t.negado(p || jsonb_build_object('sessao_id', gen_random_uuid()), 'anon: sessao_id') from base;
select t.negado(p || '{"sessao_id":null}', 'anon: sessao_id null') from base;
select t.negado(p || '{"status":"Priorizado"}', 'anon: status Priorizado') from base;
select t.negado(p || '{"status":"Em Análise"}', 'anon: status Em Análise') from base;
select t.negado(p || '{"status":"Recusado"}', 'anon: status Recusado') from base;
select t.negado(p || '{"esforco":1}', 'anon: esforco 1') from base;
select t.confere((select count(*) from public.problemas) = 0, 'anon: não lê nenhum problema');

-- ---------- authenticated sem ser admin ----------
set role authenticated;
set request.jwt.claims = '{"role":"authenticated","email":"usuario@exemplo.test"}';

select t.aceito(p, 'auth não admin: payload do formulário público') from base;
select t.negado(p || '{"codigo":"IA-P998"}', 'auth não admin: codigo informado') from base;
select t.negado(p || '{"codigo":null}', 'auth não admin: codigo null') from base;
select t.negado(p || jsonb_build_object('id', gen_random_uuid()), 'auth não admin: id') from base;
select t.negado(p || '{"criado_em":"2020-01-01T00:00:00Z"}', 'auth não admin: criado_em') from base;
select t.negado(p || jsonb_build_object('sessao_id', gen_random_uuid()), 'auth não admin: sessao_id') from base;
select t.negado(p || '{"status":"Priorizado"}', 'auth não admin: status Priorizado') from base;
select t.negado(p || '{"esforco":1}', 'auth não admin: esforco 1') from base;
select t.confere((select count(*) from public.problemas) = 0, 'auth não admin: não lê nenhum problema');

-- ---------- admin ----------
set request.jwt.claims = '{"role":"authenticated","email":"admin@exemplo.test"}';

-- Como o form admin do index.html: status Novo + esforço, com .select().single()
select t.confere(r->>'codigo' like 'IA-P%' and (r->>'esforco')::int = 1 and r->>'status' = 'Novo',
                 'admin: payload do form admin retorna a linha com codigo gerado')
  from (select t.aceito(p || '{"esforco":1}', 'admin: form admin (esforco 1)', true) r from base) x;
select t.confere(r->>'codigo' like 'IA-P%' and (r->>'esforco')::int = 3 and r->>'status' = 'Priorizado',
                 'admin: status Priorizado + esforco 3 retorna a linha')
  from (select t.aceito(p || '{"esforco":3,"status":"Priorizado"}', 'admin: Priorizado + esforco 3', true) r from base) x;
select t.negado(p || '{"codigo":"IA-P997"}', 'admin: codigo informado (grant por coluna vale para todos)') from base;
select t.negado(p || jsonb_build_object('id', gen_random_uuid()), 'admin: id') from base;

-- ---------- códigos sequenciais ----------
set role anon;
set request.jwt.claims = '{"role":"anon"}';
select t.aceito(p || '{"titulo":"seq-1"}', 'anon: insert seq-1') from base;
select t.aceito(p || '{"titulo":"seq-2"}', 'anon: insert seq-2') from base;
reset role;
select t.confere(
  (select substr(codigo, 5)::int from public.problemas where titulo = 'seq-2')
  = (select substr(codigo, 5)::int from public.problemas where titulo = 'seq-1') + 1,
  'dois inserts seguidos geram códigos sequenciais');
select t.confere((select count(*) from public.problemas where codigo is null) = 0,
                 'nenhum problema ficou sem codigo');
select t.confere((select count(*) from public.problemas where codigo in ('IA-P999','IA-P998','IA-P997')) = 0,
                 'nenhum codigo escolhido pelo cliente foi gravado');

-- ---------- defesa em profundidade: gatilho de codigo ----------
-- Reabre o grant de codigo de propósito; o gatilho ainda deve recusar.
grant insert (codigo) on public.problemas to anon;
set role anon;
set request.jwt.claims = '{"role":"anon"}';
select t.negado(p || '{"codigo":"IA-P996"}', 'gatilho: anon com grant de codigo reaberto') from base;
reset role;
revoke insert (codigo) on public.problemas from anon;
-- Pelo SQL Editor (postgres) o código manual continua possível.
insert into public.problemas (titulo, solicitante, area, descricao, impacto, codigo)
  values ('manual', 'Pessoa Teste', 'TI', 'x', 'x', 'IA-P900');
select t.confere(exists (select 1 from public.problemas where codigo = 'IA-P900'),
                 'postgres (SQL Editor) ainda grava codigo manual');

-- limpeza dos dados de teste
reset role;
delete from public.problemas;
delete from public.admins where email = 'admin@exemplo.test';
drop schema t cascade;
