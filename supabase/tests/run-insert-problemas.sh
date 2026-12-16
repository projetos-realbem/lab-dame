#!/usr/bin/env bash
# Testa o INSERT em public.problemas (migração 20261216c) num Postgres
# descartável em Docker. Não usa nenhum banco existente e remove o container
# no fim. Uso (na raiz do repositório):
#   bash supabase/tests/run-insert-problemas.sh
# Variáveis opcionais: PORTA (padrão 55433), BASE_REF (commit com o schema
# anterior à 20261216c; padrão f263a5c).
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
TESTS="$RAIZ/supabase/tests"
MIG="$RAIZ/supabase/migrations/20261216c_restringir_insert_publico_problemas.sql"
NOVO="$RAIZ/supabase-schema.sql"
PORTA="${PORTA:-55433}"
BASE_REF="${BASE_REF:-f263a5c}"
NOME="labdame-test-insert-$$"
TMP="$(mktemp -d)"
BASE="$TMP/schema_base.sql"
DROP="$TMP/drop_sessao_id.sql"

limpar() { docker rm -f "$NOME" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap limpar EXIT

git -C "$RAIZ" show "$BASE_REF:supabase-schema.sql" > "$BASE"
# Simula a 20261216b: drop sem CASCADE.
echo 'alter table public.problemas drop column if exists sessao_id;' > "$DROP"

docker run -d --rm --name "$NOME" -e POSTGRES_PASSWORD=teste-local \
  -p "127.0.0.1:$PORTA:5432" postgres:16 >/dev/null
until docker exec "$NOME" pg_isready -U postgres -q; do sleep 1; done
sleep 1

psql_db() { docker exec -i -e PGOPTIONS="-c client_min_messages=warning" "$NOME" psql -U postgres -d "$1" -v ON_ERROR_STOP=1 -q "${@:2}"; }

psql_db postgres -c "create role anon nologin; create role authenticated nologin;"

# cenario <nome> <esperado: passa|falha> <arquivos SQL na ordem>...
FALHAS=0
cenario() {
  local nome="$1" esperado="$2"; shift 2
  local db="t_${nome//-/_}"
  psql_db postgres -c "create database $db;"
  psql_db "$db" < "$TESTS/supabase_stubs.sql"
  for f in "$@"; do psql_db "$db" < "$f" >/dev/null; done
  local saida ok falhou
  saida="$(docker exec -i "$NOME" psql -U postgres -d "$db" -q < "$TESTS/insert_problemas.sql" 2>&1)"
  ok=$(grep -c 'OK:' <<<"$saida" || true)
  falhou=$(grep -c 'FALHOU' <<<"$saida" || true)
  if [[ "$esperado" == passa && "$falhou" -eq 0 && "$ok" -gt 0 ]] ||
     [[ "$esperado" == falha && "$falhou" -gt 0 ]]; then
    echo "[ok]    $nome: $ok OK, $falhou FALHOU (esperado: $esperado)"
  else
    echo "[ERRO]  $nome: $ok OK, $falhou FALHOU (esperado: $esperado)"; FALHAS=$((FALHAS+1))
  fi
  grep 'FALHOU' <<<"$saida" | sed 's/^/          /' || true
  if [[ "${VERBOSO:-}" == 1 ]]; then grep -E 'OK:' <<<"$saida" | sed 's/^/          /'; fi
}

# Controle negativo: o schema antigo (with check (true)) tem que reprovar.
cenario controle-schema-antigo falha "$BASE"
cenario base-mais-migracao     passa "$BASE" "$MIG" "$MIG"
cenario schema-novo-do-zero    passa "$NOVO" "$NOVO"
cenario schema-novo-sobre-base passa "$BASE" "$NOVO"
cenario migracao-depois-drop   passa "$BASE" "$DROP" "$MIG"
cenario migracao-antes-drop    passa "$BASE" "$MIG" "$DROP"

echo
if [[ $FALHAS -eq 0 ]]; then echo "Todos os cenários deram o esperado."; else echo "$FALHAS cenário(s) com problema."; exit 1; fi
