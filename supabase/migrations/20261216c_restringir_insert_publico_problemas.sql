-- Fecha o INSERT público da tabela `problemas`.
-- Antes, a policy problemas_insert_public era `with check (true)` para anon e
-- authenticated, e o grant padrão do Supabase deixava gravar qualquer coluna.
-- Quem chamasse a API sem login podia escolher o código (IA-P...), o id, a
-- data de criação, o status (ex.: já 'Priorizado') e o esforço.
--
-- Agora:
--   - INSERT só nas 8 colunas que o app envia (formulário público e admin):
--     titulo, solicitante, area, descricao, impacto, impactos_json, esforco,
--     status. Qualquer outra coluna no INSERT é negada pelo Postgres (42501);
--     id, criado_em e codigo continuam vindo dos defaults e do gatilho
--     trg_cod_problema.
--   - A policy só aceita, de quem não é admin, problema com status 'Novo' e
--     sem esforço (o esforço é definido pelo admin na sessão).
--   - Defesa em profundidade: o gatilho de código recusa codigo informado por
--     anon/authenticated (o SQL Editor e a chave de serviço continuam podendo).
--
-- Rode no SQL Editor do Supabase (projeto labdame). É idempotente e não
-- depende da ordem em relação à 20261216b (remoção de problemas.sessao_id):
-- nada aqui cita essa coluna, e privilégios de coluna não impedem o drop.
-- Não precisa de mudança no app: ele já envia só essas 8 colunas.

begin;

-- Troca o INSERT da tabela inteira por INSERT por coluna.
revoke insert on public.problemas from anon, authenticated;
grant insert (titulo, solicitante, area, descricao, impacto, impactos_json, esforco, status)
  on public.problemas to anon, authenticated;

drop policy if exists problemas_insert_public on public.problemas;
create policy problemas_insert_public
  on public.problemas for insert
  to anon, authenticated
  with check (public.is_admin() or (status = 'Novo' and esforco is null));

create or replace function public.gen_codigo_problema()
returns trigger language plpgsql as $$
begin
  -- Pela API o código é sempre gerado aqui. O grant por coluna já impede
  -- informar codigo; este teste cobre o caso de o grant ser reaberto.
  if new.codigo is not null and current_user in ('anon', 'authenticated') then
    raise exception 'codigo do problema é gerado automaticamente'
      using errcode = '42501';
  end if;
  if new.codigo is null then
    new.codigo := 'IA-P' || lpad(nextval('seq_problema')::text, 3, '0');
  end if;
  return new;
end $$;

commit;
