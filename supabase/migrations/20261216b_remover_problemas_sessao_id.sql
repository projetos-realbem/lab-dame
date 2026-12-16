-- Remove a coluna legada `problemas.sessao_id` (e o índice dela).
-- Desde 16/12/2026 o vínculo problema–sessão fica só na tabela
-- `sessao_problemas` (ver 20261216_sessao_problemas.sql). O app não lê nem
-- grava mais esta coluna, e ela só oferecia um risco: reexecutar a cópia
-- dos vínculos ressuscitaria vínculos desfeitos de propósito no app.
-- A FK para `sessoes` sai junto com a coluna.
--
-- Rode no SQL Editor do Supabase (projeto labdame) depois do merge do PR
-- que traz esta migração. Sem `cascade` de propósito: se existir em
-- produção algo que dependa da coluna e que não conhecemos, ela falha em
-- vez de apagar coisas em silêncio. Pode ser rodada de novo sem erro.
--
-- Depois dela, 20261216_sessao_problemas.sql e o SQL do passo (d) de
-- docs/virada-sessao-problemas.md falham ao rodar (referenciam a coluna).
-- Isso é desejado: são justamente as cópias que não devem mais rodar.
--
-- Conferência opcional antes de rodar (só informativa; divergência é
-- esperada quando vínculos foram desfeitos de propósito no app):
--   select count(*) as com_sessao_id,
--          count(*) filter (where exists (
--            select 1 from public.sessao_problemas sp
--            where sp.problema_id = p.id and sp.sessao_id = p.sessao_id
--          )) as tambem_em_sessao_problemas
--   from public.problemas p
--   where p.sessao_id is not null;

begin;

drop index if exists public.idx_problemas_sessao_id;
alter table public.problemas drop column if exists sessao_id;

commit;
