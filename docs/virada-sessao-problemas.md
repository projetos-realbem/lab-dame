# Virada: problema vinculado a várias sessões (`sessao_problemas`)

Roteiro para trocar o vínculo único `problemas.sessao_id` pela tabela
`sessao_problemas` sem perder vínculos. Rode os SQLs no SQL Editor do
Supabase (projeto labdame). Faça os passos na ordem, sem pausa entre (b) e (c).

## (a) Contar os vínculos antes

```sql
select sessao_id, count(*)
from public.problemas
where sessao_id is not null
group by 1
order by 1;
```

Guarde o resultado para conferir no passo (e).

## (b) Rodar a migração

Rode `supabase/migrations/20261216_sessao_problemas.sql`.

Ela cria a tabela, o índice, os grants e a RLS, e copia os vínculos de
`problemas.sessao_id`. A cópia só acontece com a tabela vazia, então rodar
de novo não recria vínculos desfeitos. Exceção: se todos os vínculos tiverem
sido desfeitos e a tabela estiver vazia, rodar de novo recopia tudo. Por
isso, depois da virada, não rode mais esta migração.

## (c) Publicar o app novo

Faça o merge do PR. Até o app novo estar no ar, a versão antiga continua
gravando em `problemas.sessao_id`.

## (d) Logo depois da publicação: copiar os vínculos da janela (uma única vez)

Vínculos feitos pelo app antigo entre (b) e (c) estão só em
`problemas.sessao_id`. Copie-os uma vez, logo depois da publicação:

```sql
insert into public.sessao_problemas (sessao_id, problema_id)
select p.sessao_id, p.id
from public.problemas p
where p.sessao_id is not null
on conflict do nothing;
```

**Atenção:** depois que alguém desvincular um problema no app novo, este
SQL não deve mais ser rodado. O app novo não limpa `problemas.sessao_id`,
então a cópia traria o vínculo desfeito de volta.

## (e) Conferir as contagens

```sql
select sessao_id, count(*)
from public.sessao_problemas
group by 1
order by 1;
```

Cada sessão deve ter pelo menos a contagem anotada em (a). Pode haver mais
se vínculos novos foram feitos no app novo.

## (f) Remover a coluna antiga

Só depois que (d) e (e) estiverem concluídos e conferidos: depois da
remoção, um vínculo que esteja só em `problemas.sessao_id` não tem mais
como ser recuperado. Antes de rodar:

1. Confirme no painel do Supabase que há backup recente, ou exporte para
   CSV o resultado de
   `select id, sessao_id from public.problemas where sessao_id is not null`
   e guarde em local restrito. Não crie tabela de backup no schema
   `public`: ela nasceria sem RLS e legível pela API.
2. Confira que nenhuma função ou trigger, em nenhum schema (inclusive
   `mynotes`), cita a coluna no corpo:
   ```sql
   select n.nspname, p.proname
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where p.prosrc ilike '%sessao_id%'
     and n.nspname not in ('pg_catalog', 'information_schema');
   ```
   Só devem aparecer funções que usam `sessao_id` de outras tabelas.
3. Rode a conferência opcional do cabeçalho da migração. Diferença só é
   esperada em vínculos desfeitos de propósito no app.

Depois do merge do PR que a traz, rode
`supabase/migrations/20261216b_remover_problemas_sessao_id.sql` no SQL
Editor. Ela remove a coluna `problemas.sessao_id` (com a FK) e o índice
`idx_problemas_sessao_id`.

A partir daí, os SQLs de (a), (b) e (d) não rodam mais: falham porque a
coluna não existe. É o que se quer, para nenhuma cópia trazer vínculos
desfeitos de volta.
