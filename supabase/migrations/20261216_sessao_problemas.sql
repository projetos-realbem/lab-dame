-- Vínculo de um problema com várias sessões.
-- Antes, cada problema apontava para no máximo uma sessão
-- (problemas.sessao_id). Agora o vínculo fica na tabela de ligação
-- sessao_problemas, e um problema pode ser discutido em várias sessões.
--
-- Esta migração copia os vínculos que já existem em problemas.sessao_id.
-- A coluna problemas.sessao_id NÃO é removida aqui: a versão do app que
-- está em produção ainda lê essa coluna, e esta migração roda antes do
-- merge da nova versão. A remoção vem numa migração futura, depois que o
-- app novo estiver publicado.
--
-- Rode no SQL Editor do Supabase (projeto labdame) imediatamente antes de
-- publicar o app novo (roteiro em docs/virada-sessao-problemas.md).
-- A criação da tabela, do índice, dos grants e da RLS é idempotente.
-- A cópia dos vínculos só roda com a tabela ainda vazia: o app novo
-- desvincula apagando a linha daqui sem limpar problemas.sessao_id, e uma
-- cópia repetida ressuscitaria vínculos desfeitos. (Se a tabela tiver
-- ficado vazia porque todos os vínculos foram desfeitos, a cópia roda de
-- novo; depois da virada, não rode mais esta migração.)

begin;

create table if not exists public.sessao_problemas (
  sessao_id    uuid not null references public.sessoes(id) on delete cascade,
  problema_id  uuid not null references public.problemas(id) on delete cascade,
  criado_em    timestamptz not null default now(),
  primary key (sessao_id, problema_id)
);

-- A chave primária já atende buscas por sessão; este índice atende
-- buscas por problema ("em quais sessões este problema entrou?").
create index if not exists idx_sessao_problemas_problema_id on public.sessao_problemas (problema_id);

alter table public.sessao_problemas enable row level security;

drop policy if exists sessao_problemas_all_admin on public.sessao_problemas;
create policy sessao_problemas_all_admin
  on public.sessao_problemas for all
  to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Grants explícitos: anon não tem acesso nenhum; authenticated só o que o
-- app usa (não há update: o vínculo se desfaz apagando a linha). A RLS
-- acima continua restringindo tudo a admins.
revoke all on public.sessao_problemas from anon;
revoke all on public.sessao_problemas from authenticated;
grant select, insert, delete on public.sessao_problemas to authenticated;

-- Copia os vínculos atuais (um por problema) para a tabela nova, só se
-- ela ainda estiver vazia (primeira execução).
insert into public.sessao_problemas (sessao_id, problema_id)
select p.sessao_id, p.id
from public.problemas p
where p.sessao_id is not null
  and not exists (select 1 from public.sessao_problemas)
on conflict do nothing;

commit;
