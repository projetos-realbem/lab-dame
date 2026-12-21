# Lab Dame — Cultura de IA · Gestão de Iniciativas

Sistema interno para estruturar a implantação da cultura de IA na empresa.
Permite captar problemas de qualquer colaborador, priorizá-los por um **score de impacto
ponderado** (peso × intensidade ÷ esforço),
conduzir sessões semanais de priorização e acompanhar as iniciativas com seus
ganhos financeiros e operacionais.

---

## Fluxo do sistema

```
Colaborador envia problema (público, sem login)
        ↓
Fila priorizada pelo score de impacto (Σ peso × intensidade ÷ esforço) — status inicial: Novo
        ↓
Sessão semanal → problema é vinculado à sessão para análise (pode estar em mais de uma)
        ↓
Na sessão: admin prioriza (→ vira iniciativa) ou recusa o problema
        ↓
Iniciativa acompanhada: status, ganho financeiro, ganho operacional, payback
        ↓
Dashboard consolidado: R$/mês, h/mês, ROI anualizado
```

> **Regra de negócio:** priorizar ou recusar um problema só é possível **depois** que
> ele foi vinculado a **pelo menos uma** sessão. Antes disso, o problema permanece na fila
> com status `Novo`. O mesmo problema pode ser vinculado a várias sessões.

---

## Acesso

| Perfil | O que pode fazer |
|---|---|
| Público (sem login) | Enviar um problema informando a intensidade de cada impacto |
| Admin (login) | Ver fila, priorizar, gerenciar iniciativas, sessões e usuários, ver dashboard |

### Usuários (aba "Usuários")

Os administradores são gerenciados dentro do próprio app, sem passar pelo painel do Supabase:

- **Novo usuário**: informe o e-mail (e, se quiser, o nome). O sistema cria o login,
  inclui o e-mail na tabela `admins` e mostra **uma única vez** uma senha provisória
  (ex.: `Kp7m-Xq2a-9rTz`) para entregar pessoalmente. Se o e-mail já é de um
  administrador, o login é desbloqueado e uma senha provisória nova é gerada. Se o e-mail
  já tem login mas **não** está na `admins` (o cadastro de logins é compartilhado com
  outros sistemas do mesmo projeto Supabase), o cadastro é recusado.
- **Nova senha**: gera outra senha provisória para a pessoa (a atual deixa de valer).
- **Bloquear / Desbloquear**: impede ou libera o login, sem tirar da `admins`.
- **Remover**: tira da `admins` e bloqueia o login. A conta não é apagada, mas some da
  aba e não pode ser cadastrada de novo por "Novo usuário". Para readmitir, inclua o
  e-mail **em minúsculas** na `admins` pelo SQL Editor
  (ex.: `insert into public.admins (email) values ('pessoa@exemplo.com');`); a pessoa volta à aba como bloqueada e aí dá para
  desbloquear e gerar senha.
- **Alterar minha senha** (cabeçalho): cada pessoa troca a própria senha. É assim que se
  sai da senha provisória.

A aba lista e age **só** sobre logins cujo e-mail está na `admins`; os demais logins do
projeto não aparecem e não podem ser alterados por ela.

Travas: ninguém age sobre a própria conta, e nunca fica menos de um administrador ativo.
O projeto não envia e-mail; toda senha é entregue em mãos.

---

## Ciclo de vida dos itens

### Problemas

`Novo` → (vinculado a uma ou mais sessões) → `Priorizado` **ou** `Recusado`

- **Novo:** recém-enviado ou ainda sem decisão; pode ser vinculado a qualquer sessão.
- **Priorizado:** aprovado na sessão; normalmente vira uma iniciativa. Continua
  disponível para vínculo em outras sessões.
- **Recusado:** avaliado e descartado na sessão. Deixa de ser oferecido para vínculo.

Priorizar/recusar só fica disponível quando o problema está vinculado a pelo menos uma
sessão. O status é do problema, não de cada vínculo: vale em todas as sessões em que
ele está.

Um problema pode estar em **várias sessões ao mesmo tempo**. O detalhe do problema
("Sessões vinculadas") e a lista da aba Problemas mostram todas elas. Requisitos
completos em `docs/requisitos/vinculo-problemas-sessoes.md`.

### Iniciativas

`Nova` → `Em Implementação` → `Implementado`
(ou `Descartado` / `Em Pausa` a qualquer momento)

O banco só aceita esses cinco status. Registros antigos com `Priorizado` são tratados
pelo app como `Nova`.

O vínculo de uma iniciativa a uma sessão é feito **exclusivamente pela aba Sessões**
(não há mais campo de sessão dentro do formulário da iniciativa).

---

## Campos obrigatórios no envio de problema

- Título
- Nome do solicitante
- Área / setor
- Descrição da dor
- **Impacto estimado** — intensidade de cada impacto cadastrado (ver abaixo); ao menos
  um precisa estar acima de "Nenhum"

O **esforço** não é pedido ao colaborador: o admin define ao editar o problema
(normalmente na sessão). Até lá o score é calculado com esforço 1.

---

## Impactos e pesos

Os impactos são cadastrados na tabela `impactos` e gerenciados pelo admin na aba
**Configurações** (nome, peso, ordem e ativo/inativo). Se a tabela estiver vazia, o app
usa esta lista padrão:

| Impacto | Peso |
|---|---|
| Geração de receita ou conversão | 5 |
| Redução de custo | 5 |
| Redução de risco ou inadimplência | 4 |
| Tempo economizado | 3 |
| Qualidade de entrega | 3 |
| Velocidade de decisão | 2 |

Tanto o problema quanto a iniciativa recebem, para **cada** impacto ativo, uma
intensidade: `Nenhum` (0), `Baixo` (1), `Médio` (2) ou `Alto` (3). A iniciativa criada
a partir de um problema herda as intensidades dele.

As intensidades são gravadas em `problemas.impactos_json` e `iniciativas.impactos_json`
(`{"nome do impacto": intensidade}`). Os campos de texto `problemas.impacto` e
`iniciativas.bucket` continuam sendo preenchidos com os nomes marcados, só para leitura
e para registros antigos.

A mesma aba Configurações mantém as **abordagens** de resolução (tabela `abordagens`:
desenvolvimento com IA, solução de mercado, melhoria de processo etc.), escolhidas na
iniciativa.

---

## Score de impacto

```
score = Σ (peso do impacto × intensidade) ÷ esforço
```

- **Esforço** estimado de implementação: `Baixo` (1), `Médio` (2) ou `Alto` (3),
  definido pelo admin no problema e na iniciativa. Sem esforço definido, divide por 1.
- A fila é ordenada automaticamente do maior para o menor score.

| Faixa | Classificação |
|---|---|
| ≥ 20 | Altíssimo |
| ≥ 10 | Alto |
| ≥ 4 | Médio |
| < 4 | Baixo |

As colunas da Matriz GUT (`gravidade`, `urgencia`, `tendencia`, `gut`) foram removidas
da tabela `problemas` em 05/11/2026 (`supabase/migrations/20261105_remover_colunas_gut.sql`).

---

## Sessões de priorização

Ao criar ou editar uma sessão, o admin pode vincular itens que estão disponíveis:

- **Problemas** com status `Novo` **ou** `Priorizado`, **inclusive os que já estão em
  outras sessões** (esses aparecem com a etiqueta "também em S-03, S-04"). O mesmo
  problema pode ficar em várias sessões. Problemas `Recusado` não são oferecidos; só
  aparecem, já marcados, na sessão à qual estão vinculados, para poderem ser desvinculados.
- **Iniciativas** com status `Priorizado` que ainda não estejam em nenhuma sessão.

Vincular ou desvincular um problema pelo formulário não muda o status dele.

Uma **iniciativa** vinculada a uma sessão deixa de aparecer como candidata para outras
sessões (exceto ao editar a sessão à qual ela já pertence). Para iniciativas nada mudou:
cada uma fica em no máximo uma sessão.

### Ao excluir uma sessão

Os itens tratados nela são **liberados** automaticamente antes de a sessão ser apagada:

- **Problemas** perdem o vínculo com a sessão excluída. Só voltam para o status `Novo`
  (voltam à fila) os que **não estão em nenhuma outra sessão** e **não foram promovidos
  a iniciativa**; os demais mantêm o status e os vínculos com as outras sessões.
- **Iniciativas** são desvinculadas (mantêm o status atual).

Isso garante que nada fique "órfão", independentemente da configuração de chave
estrangeira no banco. As pendências da sessão são apagadas junto (`on delete cascade`).

### Pendências da sessão

Cada sessão tem uma lista de **pendências**: ações que surgem na reunião e precisam
ser verificadas depois (tabela `sessao_pendencias`, adicionada em 25/11/2026).
Cada pendência tem descrição, responsável (texto livre, com sugestão dos nomes já
usados no app), prazo opcional e um check de conclusão.

- No **formulário** da sessão (abaixo de Aprendizados) o admin adiciona, edita e
  remove pendências; tudo é salvo junto com o botão Salvar.
- No **detalhe** da sessão o check funciona direto, sem entrar em Editar: marcar
  grava a data de conclusão; desmarcar reabre.
- Situação pela cor: **vermelho** atrasada, **âmbar** vence em até 7 dias,
  **cinza** no prazo ou sem prazo, **verde** concluída.
- A lista de sessões mostra um badge com a contagem ("2 pendências · 1 atrasada")
  e o Dashboard tem o card **Pendências em aberto**, com as de todas as sessões
  ordenadas por prazo (clicar abre a sessão).

### Pauta da sessão (imprimir / PDF / copiar)

O botão **Pauta**, no detalhe da sessão, abre em nova aba um documento com:
dados da sessão, tema central, problemas na fila (os vinculados à sessão, ordenados
pelo score; se a sessão ainda não tiver vínculos, a fila inteira com status `Novo`
ou `Priorizado`, mesmo os problemas já vinculados a outras sessões), iniciativas em acompanhamento, decisões, aprendizados e pendências.
Decisões e aprendizados vazios saem como bloco "a registrar na sessão", para o mesmo
documento servir de pauta antes da reunião e de registro depois.

A barra do topo (não impressa) tem **Imprimir / salvar PDF** (diálogo de impressão
do navegador), **Copiar como texto** (versão em texto simples para Teams ou e-mail)
e **Fechar**. O navegador precisa permitir a nova aba (pop-up) para o site.

---

## Dashboard — ganhos consolidados

Os cards de **Ganho financeiro / mês**, **Ganho operacional / mês** e
**Retorno anualizado (ROI)** consideram tanto as iniciativas `Implementado`
quanto as `Em Implementação` (ou seja, tudo que já está ativo). O custo somado e o
ROI também incluem ambas.

Os campos de valor (ganho financeiro, ganho operacional e custo) aceitam qualquer
valor e usam **máscara monetária** no padrão brasileiro (ex.: `R$ 42.111.141,41`).
Os valores são gravados como número puro no banco.

O bloco de **impactos** do dashboard mostra uma barra por impacto ativo, com a soma de
`peso × intensidade` das iniciativas ativas, e o resumo das abordagens escolhidas.

---

## Stack

- **Frontend:** HTML + CSS + JS vanilla — arquivo único (`index.html`), sem build
- **Backend:** [Supabase](https://supabase.com) — Postgres + Auth + RLS
- **Edge Function `usuarios`:** gestão de usuários (precisa da chave de serviço, por isso
  roda no Supabase e não no navegador)
- **Projeto Supabase compartilhado:** o projeto `labdame` também hospeda o "My Notes",
  outro sistema, que usa o schema `mynotes` e a Edge Function `agente`. Nada disso é do
  Lab Dame e nada disso fica neste repositório (ver "Notas técnicas").
- **Hospedagem:** GitHub Pages, publicado da `main` do repositório público
  `projetos-realbem/lab-dame`
- **Auth:** Email + senha via Supabase Auth (somente admins cadastrados)

---

## Estrutura do repositório

```
index.html                        App completo (UI + lógica)
supabase-schema.sql               Schema, triggers e políticas RLS (espelho da produção)
supabase/config.toml              Configuração mínima do Supabase CLI
supabase/migrations/              Alterações pontuais de schema, rodadas à mão no SQL Editor
                                  (20261125_sessao_pendencias.sql: tabela de pendências;
                                  20261216_sessao_problemas.sql: vínculo N:N problema–sessão;
                                  20261216b_remover_problemas_sessao_id.sql: tira a coluna antiga)
supabase/functions/usuarios/      Edge Function de gestão de usuários
supabase/tests/                   Testes locais de RLS/grants (Postgres descartável em Docker)
README.md
```

A Edge Function `agente`, que aparece no painel do mesmo projeto Supabase, é do
"My Notes" e fica de fora de propósito (ver "Notas técnicas").

## Publicar a Edge Function `usuarios`

Sempre que `supabase/functions/usuarios/index.ts` mudar, publique antes de fazer o merge
do site (a aba Usuários chama a função em produção). Pré-requisito: [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
supabase login
```

```bash
supabase functions deploy usuarios --project-ref gcdrjkqexfbuenpkvovo
```

A função usa `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, que o Supabase injeta sozinho.
Ela só atende quem tem sessão válida **e** e-mail na tabela `admins`, e aceita chamadas
apenas de `https://projetos-realbem.github.io`. Para testar o `index.html` local, defina o
secret `CORS_DEV=1` (libera `localhost` e `127.0.0.1`) só enquanto testa; em produção,
não defina.

Testes das regras (cliente do Supabase simulado, sem rede), com Node 23.6 ou mais novo:

```bash
node --test supabase/functions/tests/
```

Para testar o `index.html` localmente, sirva a pasta por HTTP (ex.: `npx serve .`) e
abra `http://localhost:3000`. Abrir o arquivo direto (`file://`) não funciona com a função.

---

## Setup inicial (para replicar em outro ambiente)

### 1. Supabase

1. Crie um projeto novo (região: South America — São Paulo).
2. **SQL Editor → New query** → cole o conteúdo de `supabase-schema.sql` → Run.
3. **Authentication → Sign In / Providers → Supabase Auth:**
   - Desative **Confirm email**.
4. **Authentication → Users → Add user → Create new user:**
   - Preencha email + senha e marque **Auto Confirm User**.
5. Registre o admin na tabela (mesmo email do passo 4):
   ```sql
   insert into public.admins (email) values ('email@empresa.com');
   ```
6. **Settings → API:** copie a **Project URL** e a **anon/public key**.

> Use sempre a chave `anon` — nunca a `service_role`.

### 2. index.html

Abra o `index.html` e substitua os valores nas linhas:

```js
const SUPABASE_URL      = 'https://SEU-PROJETO.supabase.co';
const SUPABASE_ANON_KEY = 'SUA_ANON_KEY_AQUI';
```

### 3. GitHub Pages

```bash
git init
git add .
git commit -m "primeiro commit"
git branch -M main
git remote add origin git@github.com:SEU-USUARIO/SEU-REPO.git
git push -u origin main
```

**Settings → Pages → Source: Deploy from a branch → main / (root) → Save.**

---

## Como adicionar ou remover um admin

Pela aba **Usuários** do app (ver "Acesso" acima). O caminho manual pelo painel do
Supabase continua valendo como plano B:

1. **Authentication → Users → Add user** (marque Auto Confirm User).
2. SQL Editor:
   ```sql
   insert into public.admins (email) values ('novo@empresa.com');
   ```

Para remover manualmente: `delete from public.admins where email = 'email@empresa.com';`
e, em **Authentication → Users**, bloqueie (Ban) o usuário.

---

## Segurança (RLS)

| Tabela | INSERT | SELECT | UPDATE / DELETE |
|---|---|---|---|
| `problemas` | público (anon), só nas colunas do formulário e com status `Novo` sem esforço (admin: qualquer status/esforço) | só admin | só admin |
| `iniciativas` | só admin | só admin | só admin |
| `sessoes` | só admin | só admin | só admin |
| `admins` | sem acesso via API | sem acesso via API | sem acesso via API |

A `admins` é lida internamente pela função `is_admin()` com `security definer`.
Nenhum acesso externo chega nela.

O INSERT em `problemas` aceita só as colunas `titulo`, `solicitante`, `area`,
`descricao`, `impacto`, `impactos_json`, `esforco` e `status`. `id`, `codigo` e
`criado_em` são sempre gerados pelo banco: enviar qualquer outra coluna dá erro de
permissão (42501). A regra vem da migração
`supabase/migrations/20261216c_restringir_insert_publico_problemas.sql`, que **deve ser
rodada no SQL Editor do Supabase** (projeto labdame, New query → cole → Run). É idempotente,
não exige mudança no app e pode rodar antes ou depois da remoção de
`problemas.sessao_id` (20261216b).

> **Exclusão de registros:** a interface não oferece mais o botão de excluir problemas
> e iniciativas — o ciclo correto é recusar/descartar via status. A exclusão de
> **sessões** continua disponível (e libera os itens vinculados, como descrito acima).

---

## Notas técnicas

- **Comparação de status tolerante:** filtros e agregações comparam status de forma
  normalizada (ignorando espaços extras e maiúsculas/minúsculas). Isso evita que
  dados legados com pequenas variações de texto (ex.: `"em implementação "`) quebrem
  filtros, contagens ou o dashboard. Ainda assim, o ideal é manter os valores exatos.
- **Diagnóstico de dados:** se uma contagem parecer errada, verifique os status
  distintos no banco antes de suspeitar do código:
  ```sql
  select distinct status from problemas;
  select distinct status from iniciativas;
  ```
- **Vínculo problema–sessão:** fica só na tabela de vínculo `sessao_problemas`
  (um problema, várias sessões). O campo único `problemas.sessao_id` foi removido em
  16/12/2026 (`supabase/migrations/20261216b_remover_problemas_sessao_id.sql`).
- **Chave estrangeira de sessão:** `iniciativas.sessao_id` tem `on delete set null`,
  rede de segurança caso uma sessão seja apagada por fora da aplicação. Comentários são
  apagados junto com o item (`on delete cascade`).
- **`supabase-schema.sql` é o espelho do banco de produção** (dump de 04/11/2026) e é
  idempotente: pode ser rodado de novo para completar uma instalação antiga. Depois de
  mudar o schema pelo painel, atualize o arquivo (`supabase db dump --linked --schema public`
  com o Docker aberto) para o repositório não ficar para trás.
- **O projeto Supabase é dividido com o "My Notes":** no painel do projeto `labdame`
  aparecem o schema `mynotes` (tabelas `membros`, `notas`, `conversas`, `eventos`) e a
  Edge Function `agente`, que pertencem a esse outro sistema. O Lab Dame só usa o schema
  `public` e a função `usuarios`; o dump do schema (`--schema public`) já ignora o
  `mynotes`. Não publique nem apague a `agente` a partir deste repositório, e não a
  registre no `supabase/config.toml`: um `supabase functions deploy` sem nome de função
  publica tudo que está em `supabase/functions/`, e só a `usuarios` deve estar lá.

---

## Observações

- **Plano free do Supabase:** projetos sem atividade por 7 dias são pausados automaticamente.
  Para uso interno com sessões semanais, o acesso regular evita a pausa.
- **Backup:** o plano free não inclui backup automático. Faça exports periódicos se necessário.

---

## Histórico de mudanças recentes

- **INSERT público de problemas restrito** (16/12/2026): sem login só se envia problema
  `Novo`, sem esforço, e só com as colunas do formulário; código, id e data são do banco
  (migração `20261216c_restringir_insert_publico_problemas.sql`, rodar no SQL Editor).
- **Problema em várias sessões:** problemas `Novo` ou `Priorizado` ficam disponíveis
  para vínculo em qualquer sessão, mesmo já estando em outras; excluir uma sessão só
  devolve o problema a `Novo` se ele não estiver em nenhuma outra.
- **Pendências por sessão** (descrição, responsável, prazo e check) na tabela
  `sessao_pendencias`, com badge na lista de sessões e card no Dashboard.
- Botão **Pauta** no detalhe da sessão: documento em nova aba para imprimir,
  salvar em PDF ou copiar como texto.
- Repositório transferido para a conta `projetos-realbem`; o site passou a
  `https://projetos-realbem.github.io/lab-dame/`.
- **Matriz GUT substituída pelo score de impacto ponderado**: impactos com peso
  (configuráveis na aba Configurações), intensidade por impacto e esforço como divisor.
  As colunas GUT foram removidas do banco.
- Impacto estimado (problema) e Categoria de impacto (iniciativa) passaram a ser
  seleção por **checkbox de múltipla escolha** com categorias padronizadas
  (depois evoluída para intensidade por impacto).
- Campos de valor com **máscara monetária** que aceitam qualquer valor.
- Removida a exclusão de problemas e iniciativas pela interface.
- Priorizar/recusar um problema só é permitido **após vínculo a uma sessão**.
- Vínculo de iniciativa a uma sessão passou a ser feito **somente pela aba Sessões**.
- Filtros de status corrigidos, sem a opção "Todos" — padrão `Novo` (Problemas) e
  `Priorizado` (Iniciativas); clicar num filtro funciona mesmo com um item aberto.
- Dashboard passou a incluir iniciativas **Em Implementação** nos ganhos, custo e ROI.
- Excluir uma sessão **libera** os itens tratados (problemas voltam a `Novo`;
  iniciativas são desvinculadas).
- Candidatos de sessão agora incluem problemas `Novo` **ou** `Priorizado` sem sessão.
