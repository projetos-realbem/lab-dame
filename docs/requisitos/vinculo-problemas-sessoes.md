# Requisitos — Vínculo de problemas a mais de uma sessão

Atualizado em 16/12/2026

Origem: pedido do dono do produto, com mockup (desenho da tela) já aprovado.

## 1. Contexto

No Lab Dame, um **problema** é uma dor enviada por um colaborador. Ele entra na fila
com a situação `Novo` e é levado a uma **sessão** (a reunião semanal de priorização),
onde o administrador o **prioriza** (situação `Priorizado`, normalmente virando uma
iniciativa) ou o **recusa** (situação `Recusado`). "Vincular" um problema a uma sessão
é marcar, no formulário da sessão, que ele será ou foi discutido nela.

**Como é hoje:** cada problema só pode estar em uma sessão. Depois de vinculado, ele
some da lista de candidatos das outras sessões. Na prática, um problema que foi
discutido numa sessão e precisa voltar à pauta em outra não pode ser vinculado de novo.

**O que se quer:** que os problemas `Novo` e `Priorizado` fiquem sempre disponíveis
para vínculo, em qualquer sessão e em mais de uma ao mesmo tempo. Os `Recusado` não
precisam ser oferecidos.

## 2. Perfil envolvido

- **Administrador:** pessoa com login no sistema, que conduz as sessões. É o único
  perfil afetado. O envio público de problemas (sem login) não muda.

## 3. Histórias de usuário

### VPS-01 — Vincular à sessão problemas que já estão em outras sessões

**Prioridade:** Essencial

Como administrador, quero vincular a uma sessão qualquer problema com situação `Novo`
ou `Priorizado`, mesmo que ele já esteja em outras sessões, para poder trazer o mesmo
problema de volta à pauta sempre que for preciso.

Critérios de aceite:

1. **Dado** um problema `Novo` ou `Priorizado` que não está em nenhuma sessão,
   **quando** o administrador abre o formulário de uma sessão (nova ou em edição),
   **então** o problema aparece na lista de problemas para vincular, desmarcado.
2. **Dado** um problema `Novo` ou `Priorizado` já vinculado a outras sessões,
   **quando** o administrador abre o formulário de uma sessão à qual ele ainda não
   está vinculado, **então** o problema aparece na lista, desmarcado, com uma etiqueta
   sobre as outras sessões: se forem 1 ou 2, a etiqueta mostra os códigos, na ordem
   padrão das sessões (por exemplo, "também em S-03, S-04"); se forem 3 ou mais, mostra
   a quantidade ("também em 3 sessões") e a lista completa dos códigos aparece na dica
   exibida ao parar o ponteiro do mouse sobre a etiqueta.
3. **Dado** um problema já vinculado à sessão que está sendo editada, **quando** o
   formulário abre, **então** o problema aparece marcado, qualquer que seja a sua
   situação (`Novo`, `Priorizado` ou `Recusado`); se ele também estiver em outras
   sessões, a etiqueta segue a regra do critério 2 contando apenas as outras, sem
   incluir a sessão em edição.
4. **Dado** um problema `Recusado` que não está vinculado à sessão do formulário,
   **quando** o formulário abre, **então** o problema não aparece na lista, mesmo que
   esteja vinculado a outras sessões, e a lista de problemas traz no rodapé o texto
   "Recusados não aparecem, exceto os já vinculados a esta sessão."
5. **Dado** um problema que já está na sessão S-03, **quando** o administrador o marca
   no formulário da sessão S-04 e salva, **então** o problema passa a estar nas duas
   sessões: o vínculo com a S-03 continua existindo.
6. **Dado** um problema que está nas sessões S-03 e S-04, **quando** o administrador o
   desmarca no formulário da S-04 e salva, **então** ele sai apenas da S-04 e continua
   na S-03.
7. **Dado** um problema `Recusado` vinculado à sessão em edição, **quando** o
   administrador o desmarca e salva, **então** o vínculo é removido e o problema deixa
   de aparecer no formulário dessa sessão.
8. **Dado** qualquer vínculo ou desvínculo feito pelo formulário da sessão, **quando**
   o administrador salva, **então** a situação do problema não muda (vincular não
   prioriza nem recusa; desvincular não devolve o problema para `Novo`).
9. **Dado** o formulário da sessão, **quando** a lista de problemas é exibida,
   **então** vêm primeiro os problemas `Novo` e `Priorizado`, do maior para o menor
   score de impacto (a nota que o sistema calcula para ordenar a fila), com o enviado
   mais recentemente na frente em caso de empate; os `Recusado` vinculados a esta
   sessão vêm por último; e a ordem não muda quando o administrador marca ou desmarca
   um problema.
10. **Dado** o formulário da sessão, **quando** a lista de **iniciativas** para
    vincular é exibida, **então** ela se comporta exatamente como antes desta mudança
    (cada iniciativa em no máximo uma sessão).

### VPS-02 — Ver todas as sessões em que um problema está

**Prioridade:** Essencial

Como administrador, quero ver, no problema, todas as sessões às quais ele está
vinculado, para saber por onde ele já passou e chegar a cada uma delas.

Critérios de aceite:

11. **Dado** um problema vinculado a duas ou mais sessões, **quando** o administrador
    abre o detalhe do problema, **então** o campo, com o rótulo "Sessões vinculadas",
    lista sempre todas elas (sem resumir em quantidade), na ordem padrão das sessões,
    e clicar em uma abre o detalhe daquela sessão.
12. **Dado** um problema vinculado a uma única sessão, **quando** o detalhe é aberto,
    **então** o campo, com o rótulo no singular "Sessão vinculada", mostra essa
    sessão, com o mesmo comportamento de clique.
13. **Dado** um problema sem nenhuma sessão, **quando** o detalhe é aberto, **então**
    o campo indica que não há sessão vinculada, como hoje.
14. **Dado** a lista da aba Problemas, **quando** um problema está vinculado a uma ou
    mais sessões, **então** a sua linha mostra uma etiqueta: com 1 ou 2 sessões, os
    códigos na ordem padrão das sessões (por exemplo, "S-03, S-04"); com 3 ou mais, a
    quantidade ("3 sessões"), com a lista completa dos códigos na dica exibida ao
    parar o ponteiro do mouse sobre a etiqueta. Se o problema não está em nenhuma
    sessão, a linha aparece como hoje.
15. **Dado** um problema vinculado às sessões S-03 e S-04, **quando** o administrador
    abre o detalhe de cada uma dessas sessões, **então** o problema aparece em
    "Problemas discutidos nesta sessão" nas duas.

### VPS-03 — Priorizar ou recusar um problema que está em pelo menos uma sessão

**Prioridade:** Essencial

Como administrador, quero que as ações Priorizar e Recusar fiquem disponíveis sempre
que o problema estiver em ao menos uma sessão, para decidir sobre ele sem depender de
em quantas sessões ele está.

Critérios de aceite:

16. **Dado** um problema vinculado a uma ou mais sessões, **quando** o administrador
    abre o seu detalhe, **então** as ações Priorizar e Recusar ficam disponíveis nas
    mesmas condições de hoje para um problema com sessão.
17. **Dado** um problema sem nenhuma sessão, **quando** o administrador abre o seu
    detalhe, **então** Priorizar e Recusar não ficam disponíveis, como hoje.
18. **Dado** um problema que estava em uma única sessão, **quando** ele é desvinculado
    dessa sessão, **então** Priorizar e Recusar deixam de ficar disponíveis.
19. **Dado** um problema vinculado a várias sessões, **quando** o administrador o
    prioriza ou recusa, **então** a nova situação vale para o problema como um todo e
    é a que aparece em todas as sessões em que ele está; os vínculos não são alterados.

### VPS-04 — Excluir uma sessão sem perder o que foi decidido em outras

**Prioridade:** Essencial

Como administrador, quero que, ao excluir uma sessão, um problema só volte para a
fila como `Novo` se não estiver em nenhuma outra sessão, para não desfazer o que foi
tratado em outras reuniões.

Critérios de aceite:

20. **Dado** um problema vinculado somente à sessão que está sendo excluída e que não
    virou iniciativa, **quando** a sessão é excluída, **então** o problema fica sem
    sessão e volta para a situação `Novo` (como hoje).
21. **Dado** um problema vinculado à sessão excluída e também a outra sessão,
    **quando** a sessão é excluída, **então** ele perde apenas o vínculo com a sessão
    excluída, mantém a situação que tinha e continua na outra sessão.
22. **Dado** um problema que já virou iniciativa, **quando** uma sessão em que ele
    está é excluída, **então** ele perde o vínculo com essa sessão e mantém a
    situação, esteja ou não em outras sessões (como hoje).
23. **Dado** a exclusão de uma sessão, **quando** ela termina, **então** as
    iniciativas vinculadas e as pendências da sessão são tratadas exatamente como
    antes desta mudança (iniciativas desvinculadas, pendências apagadas).

### VPS-05 — Pauta de sessão ainda sem vínculos

**Prioridade:** Importante

Como administrador, quero que a pauta (documento para imprimir ou copiar) de uma
sessão sem problemas vinculados traga toda a fila `Novo` e `Priorizado`, incluindo os
problemas que já estão em outras sessões, para preparar a reunião com a fila completa.

Critérios de aceite:

24. **Dado** uma sessão sem nenhum problema vinculado, **quando** o administrador abre
    a Pauta, **então** a seção de problemas traz todos os problemas `Novo` e
    `Priorizado`, inclusive os vinculados a outras sessões, ordenados pelo score.
25. **Dado** uma sessão sem nenhum problema vinculado, **quando** a Pauta é aberta,
    **então** nenhum problema `Recusado` aparece nela.
26. **Dado** uma sessão com ao menos um problema vinculado, **quando** a Pauta é
    aberta, **então** a seção de problemas traz somente os vinculados a essa sessão,
    ordenados pelo score (como hoje).

### VPS-06 — Vínculos atuais preservados na virada

**Prioridade:** Essencial

Como administrador, quero que os problemas já vinculados a sessões continuem
vinculados depois que a mudança entrar no ar, para não perder o histórico das
sessões realizadas.

Critérios de aceite:

27. **Dado** um problema que estava vinculado a uma sessão antes da mudança,
    **quando** a nova versão entra no ar, **então** ele continua vinculado à mesma
    sessão, com a mesma situação, e aparece no detalhe da sessão, no detalhe do
    problema e na lista da aba Problemas.
28. **Dado** a nova versão no ar, **quando** se compara a quantidade de problemas
    vinculados a cada sessão antes e depois, **então** os números são iguais.

## 4. Requisitos não funcionais

- **Acesso e privacidade:** os vínculos entre problemas e sessões só podem ser vistos
  e alterados por administradores logados, a mesma regra que já vale para as sessões.
  Quem não tem login continua podendo apenas enviar problemas.
- **Integridade:** o mesmo problema não pode aparecer duas vezes na mesma sessão.
- **Consistência com o que existe:** telas, textos e cores seguem o padrão atual do
  app e o mockup aprovado.
- **Documentação:** o README deve descrever a regra nova (feito junto com este
  documento).

## 5. Decisão já registrada

O time já decidiu, na aprovação do mockup, que o vínculo problema–sessão passa a ser
guardado numa relação própria (`sessao_problemas`), em vez do campo único que existe
hoje no problema. O desenho dessa mudança cabe à arquitetura.

Decisões de experiência de uso adotadas depois da primeira versão deste documento
(16/12/2026):

- **Ordem padrão das sessões:** em todo lugar do app em que as sessões de um problema
  são listadas (etiquetas, dicas e detalhe do problema), elas aparecem da mais antiga
  para a mais recente, pela data da sessão; se duas tiverem a mesma data, pelo código.
- **Etiquetas resumidas:** 1 ou 2 sessões mostram os códigos; 3 ou mais mostram a
  quantidade, com a lista completa na dica da etiqueta (critérios 2 e 14). O detalhe
  do problema mostra sempre todas (critério 11).
- **Formulário da sessão:** rodapé explicando a regra dos recusados (critério 4) e
  ordem fixa da lista (critério 9).
- **Rótulo no detalhe do problema:** "Sessão vinculada" para uma, "Sessões
  vinculadas" para duas ou mais (critérios 11 e 12).

## 6. Premissas (para o dono do produto confirmar)

- **Premissa:** a situação (`Novo`, `Priorizado`, `Recusado`) é do problema, não de
  cada vínculo. Um problema recusado numa sessão aparece como recusado em todas as
  sessões em que está (critério 19).
- **Premissa:** desvincular um problema pelo formulário da sessão nunca muda a sua
  situação, mesmo que ele fique sem nenhuma sessão (critério 8). É o comportamento de
  hoje; só a exclusão da sessão devolve o problema para `Novo`.
- **Premissa:** a etiqueta "também em ..." lista somente as outras sessões, não a que
  está em edição (critério 3).
- **Premissa:** os vínculos existentes devem ser preservados na virada (VPS-06). O
  pedido não fala disso, mas decorre de não perder o histórico das sessões.

## 7. Fora de escopo

- Qualquer mudança no vínculo de **iniciativas** com sessões (continua uma sessão por
  iniciativa, feita pela aba Sessões).
- Oferecer problemas `Recusado` para vínculo em sessões às quais não pertencem.
- Registrar uma decisão diferente por sessão para o mesmo problema (por exemplo,
  "adiado na S-03, priorizado na S-04").
- Vincular sessões a partir do formulário ou do detalhe do problema: o vínculo
  continua sendo feito somente pelo formulário da sessão.
- Reabrir um problema `Recusado` (voltar para `Novo`) por outro caminho que não a
  exclusão da sessão.
- Mudanças no envio público de problemas, no score, no Dashboard e nas pendências.

## 8. Perguntas em aberto

Nenhuma.

Respondidas em 16/12/2026 (ver seção 5):

- Resumo das etiquetas quando o problema está em muitas sessões: códigos até 2
  sessões, quantidade a partir de 3, com a lista completa na dica.
- Ordem das sessões: data crescente, desempate pelo código.
- Problema `Recusado` que estava só na sessão excluída: mantém o comportamento
  de hoje e volta para `Novo` (critério 20). Confirmado pelo Roberto.
