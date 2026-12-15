// Testes das regras da função `usuarios`, com o cliente do Supabase simulado em memória.
// Rodar (Node 23.6 ou mais novo, que lê TypeScript direto):
//   node --test supabase/functions/tests/
// Todos os e-mails são fictícios.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tratar, origemPermitida } from '../usuarios/regras.ts'

type Login = {
  id: string
  email: string
  user_metadata: Record<string, unknown>
  banned_until: string | null
  last_sign_in_at: string | null
  created_at: string
  senha: string
}

const ID = {
  ana: '00000000-0000-4000-8000-00000000000a', // admin do Lab Dame (chamadora)
  bia: '00000000-0000-4000-8000-00000000000b', // admin do Lab Dame
  gestor: '00000000-0000-4000-8000-00000000000c', // login de outro sistema, fora da `admins`
  curinga: '00000000-0000-4000-8000-00000000000d', // fora da `admins`, e-mail parecido com admin
}

function cenario() {
  const logins: Login[] = [
    { id: ID.ana, email: 'ana@exemplo.test', user_metadata: {}, banned_until: null, last_sign_in_at: null, created_at: '2026-01-01', senha: 'a' },
    { id: ID.bia, email: 'bia_x@exemplo.test', user_metadata: {}, banned_until: null, last_sign_in_at: null, created_at: '2026-01-01', senha: 'b' },
    { id: ID.gestor, email: 'gestor@outro.test', user_metadata: {}, banned_until: '2999-01-01', last_sign_in_at: '2026-12-01', created_at: '2026-01-01', senha: 'g' },
    // Casaria com 'bia_x@exemplo.test' num ilike (o "_" é curinga).
    { id: ID.curinga, email: 'biaZx@exemplo.test', user_metadata: {}, banned_until: null, last_sign_in_at: null, created_at: '2026-01-01', senha: 'c' },
  ]
  const admins: string[] = ['ana@exemplo.test', 'bia_x@exemplo.test']
  const sessoes: Record<string, string> = { 'token-ana': ID.ana, 'token-gestor': ID.gestor }
  const ok = <T>(data: T) => Promise.resolve({ data, error: null })

  const cliente = {
    auth: {
      getUser: (token: string) => {
        const u = logins.find((l) => l.id === sessoes[token])
        return Promise.resolve(u ? { data: { user: u }, error: null } : { data: { user: null }, error: new Error('jwt') })
      },
      admin: {
        listUsers: () => ok({ users: logins }),
        getUserById: (id: string) => {
          const u = logins.find((l) => l.id === id)
          return Promise.resolve(u ? { data: { user: u }, error: null } : { data: { user: null }, error: new Error('nf') })
        },
        updateUserById: (id: string, mud: Record<string, unknown>) => {
          const u = logins.find((l) => l.id === id)!
          if ('password' in mud) u.senha = String(mud.password)
          if ('ban_duration' in mud) u.banned_until = mud.ban_duration === 'none' ? null : '2999-01-01'
          if ('user_metadata' in mud) u.user_metadata = mud.user_metadata as Record<string, unknown>
          return ok({ user: u })
        },
        createUser: (p: { email: string; password: string; user_metadata?: Record<string, unknown> }) => {
          const u: Login = {
            id: '00000000-0000-4000-8000-0000000000ff', email: p.email, user_metadata: p.user_metadata ?? {},
            banned_until: null, last_sign_in_at: null, created_at: '2026-12-15', senha: p.password,
          }
          logins.push(u)
          return ok({ user: u })
        },
      },
    },
    from: (tabela: string) => {
      assert.equal(tabela, 'admins')
      return {
        select: () => ok(admins.map((email) => ({ email }))),
        insert: (linha: { email: string }) => { admins.push(linha.email); return ok(null) },
        delete: () => ({
          eq: (_col: string, valor: string) => {
            const i = admins.indexOf(valor)
            if (i >= 0) admins.splice(i, 1)
            return ok(null)
          },
        }),
      }
    },
  }
  return { logins, admins, cliente }
}

async function chamar(c: ReturnType<typeof cenario>, corpo: unknown, token = 'token-ana', origem = 'https://projetos-realbem.github.io') {
  const req = new Request('http://local/usuarios', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, origin: origem, 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  // deno-lint-ignore no-explicit-any
  const r = await tratar(req, () => c.cliente as any)
  return { status: r.status, corpo: await r.json(), headers: r.headers }
}

const login = (c: ReturnType<typeof cenario>, id: string) => c.logins.find((l) => l.id === id)!

test('listar devolve só admins do Lab Dame', async () => {
  const c = cenario()
  const r = await chamar(c, { acao: 'listar' })
  assert.equal(r.status, 200)
  assert.deepEqual(r.corpo.usuarios.map((u: { email: string }) => u.email), ['ana@exemplo.test', 'bia_x@exemplo.test'])
  assert.ok(!JSON.stringify(r.corpo).includes('gestor@outro.test'))
  assert.ok(!JSON.stringify(r.corpo).includes('biaZx@exemplo.test'))
})

test('quem não é admin não chama a função', async () => {
  const c = cenario()
  const r = await chamar(c, { acao: 'listar' }, 'token-gestor')
  assert.equal(r.status, 403)
  assert.equal((await chamar(c, { acao: 'listar' }, 'token-invalido')).status, 401)
})

test('criar com e-mail de login de outro sistema: recusa sem trocar senha nem desbloquear', async () => {
  const c = cenario()
  const r = await chamar(c, { acao: 'criar', email: 'Gestor@Outro.test', nome: 'Invasor' })
  assert.equal(r.status, 409)
  assert.equal(r.corpo.erro, 'Não foi possível cadastrar este e-mail por aqui. Use outro e-mail ou fale com o responsável técnico.')
  assert.ok(!/outro sistema|administrador|já existe/i.test(r.corpo.erro))
  const g = login(c, ID.gestor)
  assert.equal(g.senha, 'g')
  assert.equal(g.banned_until, '2999-01-01')
  assert.deepEqual(g.user_metadata, {})
  assert.ok(!c.admins.includes('gestor@outro.test'))
})

test('criar com e-mail novo cria login, inclui em admins e devolve senha', async () => {
  const c = cenario()
  const r = await chamar(c, { acao: 'criar', email: 'nova@exemplo.test' })
  assert.equal(r.status, 200)
  assert.equal(r.corpo.novo, true)
  assert.match(r.corpo.senha_provisoria, /^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/)
  assert.ok(c.admins.includes('nova@exemplo.test'))
})

test('criar com e-mail de admin existente: desbloqueia e gera senha', async () => {
  const c = cenario()
  login(c, ID.bia).banned_until = '2999-01-01'
  const r = await chamar(c, { acao: 'criar', email: 'bia_x@exemplo.test' })
  assert.equal(r.status, 200)
  assert.equal(r.corpo.novo, false)
  assert.equal(login(c, ID.bia).banned_until, null)
  assert.equal(c.admins.filter((e) => e === 'bia_x@exemplo.test').length, 1)
})

for (const acao of ['nova_senha', 'bloquear', 'desbloquear', 'remover']) {
  test(`${acao} sobre login fora de admins: 404 e nada muda`, async () => {
    for (const id of [ID.gestor, ID.curinga]) {
      const c = cenario()
      const antes = JSON.stringify(c.logins) + JSON.stringify(c.admins)
      const r = await chamar(c, { acao, id })
      assert.equal(r.status, 404, `${acao} ${id}`)
      assert.equal(JSON.stringify(c.logins) + JSON.stringify(c.admins), antes)
    }
  })
}

test('ações sobre admin do Lab Dame continuam funcionando', async () => {
  const c = cenario()
  assert.equal((await chamar(c, { acao: 'nova_senha', id: ID.bia })).status, 200)
  assert.notEqual(login(c, ID.bia).senha, 'b')
  assert.equal((await chamar(c, { acao: 'bloquear', id: ID.bia })).status, 200)
  assert.equal(login(c, ID.bia).banned_until, '2999-01-01')
  assert.equal((await chamar(c, { acao: 'desbloquear', id: ID.bia })).status, 200)
  assert.equal(login(c, ID.bia).banned_until, null)
  assert.equal((await chamar(c, { acao: 'remover', id: ID.bia })).status, 200)
  assert.ok(!c.admins.includes('bia_x@exemplo.test'))
  assert.equal(login(c, ID.bia).banned_until, '2999-01-01')
})

test('ninguém age sobre a própria conta', async () => {
  const c = cenario()
  for (const acao of ['nova_senha', 'bloquear', 'remover']) {
    assert.equal((await chamar(c, { acao, id: ID.ana })).status, 400)
  }
  assert.ok(c.admins.includes('ana@exemplo.test'))
})

test('CORS: só a origem do Lab Dame; localhost só com corsDev', async () => {
  assert.equal(origemPermitida('https://projetos-realbem.github.io'), true)
  assert.equal(origemPermitida('https://robertocassianoteixeira.github.io'), false)
  assert.equal(origemPermitida('http://localhost:3000'), false)
  assert.equal(origemPermitida('http://localhost:3000', true), true)
  assert.equal(origemPermitida('https://robertocassianoteixeira.github.io', true), false)
  assert.equal(origemPermitida('https://evil.example'), false)
  const c = cenario()
  const r = await chamar(c, { acao: 'listar' }, 'token-ana', 'https://robertocassianoteixeira.github.io')
  assert.equal(r.headers.get('access-control-allow-origin'), null)
  const l = await chamar(c, { acao: 'listar' }, 'token-ana', 'http://localhost:3000')
  assert.equal(l.headers.get('access-control-allow-origin'), null)
  const req = new Request('http://local/usuarios', { method: 'OPTIONS', headers: { origin: 'http://localhost:3000' } })
  // deno-lint-ignore no-explicit-any
  const d = await tratar(req, () => c.cliente as any, { corsDev: true })
  assert.equal(d.headers.get('access-control-allow-origin'), 'http://localhost:3000')
})

test('criar: falha do Auth devolve mensagem genérica, sem o detalhe', async () => {
  const c = cenario()
  c.cliente.auth.admin.createUser = (() => Promise.resolve({ data: { user: null }, error: new Error('detalhe-interno-do-auth') })) as unknown as typeof c.cliente.auth.admin.createUser
  const erroOriginal = console.error
  console.error = () => {}
  try {
    const r = await chamar(c, { acao: 'criar', email: 'nova@exemplo.test' })
    assert.equal(r.status, 502)
    assert.ok(!r.corpo.erro.includes('detalhe-interno-do-auth'))
  } finally {
    console.error = erroOriginal
  }
  assert.ok(!c.admins.includes('nova@exemplo.test'))
})

// ---------------------------------------------------------------------------
// Casos acrescentados pelo QA (15/12/2026).

/** Cliente com listUsers paginado de verdade (page/perPage), como o Auth do Supabase. */
function comPaginacao(c: ReturnType<typeof cenario>, extras: number, limitePorPagina = Infinity) {
  for (let i = 0; i < extras; i++) {
    const n = String(i).padStart(12, '0')
    c.logins.splice(0, 0, {
      id: `10000000-0000-4000-8000-${n}`, email: `outro${i}@outro.test`, user_metadata: {},
      banned_until: null, last_sign_in_at: null, created_at: '2025-01-01', senha: 'x',
    })
  }
  c.cliente.auth.admin.listUsers = ((p: { page: number; perPage: number }) => {
    const por = Math.min(p.perPage, limitePorPagina)
    const ini = (p.page - 1) * por
    return Promise.resolve({ data: { users: c.logins.slice(ini, ini + por) }, error: null })
  }) as typeof c.cliente.auth.admin.listUsers
  return c
}

test('paginação: com 450 logins de outros sistemas antes, listar acha os admins', async () => {
  const c = comPaginacao(cenario(), 450)
  const r = await chamar(c, { acao: 'listar' })
  assert.deepEqual(r.corpo.usuarios.map((u: { email: string }) => u.email), ['ana@exemplo.test', 'bia_x@exemplo.test'])
})

test('paginação: criar com e-mail de login de outro sistema na página 3 continua recusado (409)', async () => {
  const c = comPaginacao(cenario(), 450)
  const r = await chamar(c, { acao: 'criar', email: 'gestor@outro.test' })
  assert.equal(r.status, 409)
  assert.equal(login(c, ID.gestor).senha, 'g')
})

test('paginação: com mais de 2000 logins, admins depois do 2000º continuam na lista', async () => {
  const c = comPaginacao(cenario(), 2100)
  const r = await chamar(c, { acao: 'listar' })
  assert.equal(r.corpo.usuarios.length, 2)
})

test('paginação: se o Auth limitar perPage, o laço segue até a página vazia', async () => {
  const c = comPaginacao(cenario(), 120, 50)
  const r = await chamar(c, { acao: 'listar' })
  assert.equal(r.corpo.usuarios.length, 2)
})

test('e-mail com espaços e maiúsculas no criar é normalizado', async () => {
  const c = cenario()
  const r = await chamar(c, { acao: 'criar', email: '  Nova@Exemplo.TEST ' })
  assert.equal(r.status, 200)
  assert.ok(c.admins.includes('nova@exemplo.test'))
  assert.equal(c.logins.at(-1)!.email, 'nova@exemplo.test')
})

test('admin gravado com maiúsculas na tabela (SQL Editor) é reconhecido e removido pelo valor gravado', async () => {
  const c = cenario()
  c.admins[1] = 'Bia_X@Exemplo.test'
  const l = await chamar(c, { acao: 'listar' })
  assert.equal(l.corpo.usuarios.length, 2)
  assert.equal((await chamar(c, { acao: 'remover', id: ID.bia })).status, 200)
  assert.ok(!c.admins.includes('Bia_X@Exemplo.test'))
})

test('nova_senha em admin bloqueado é recusada', async () => {
  const c = cenario()
  login(c, ID.bia).banned_until = '2999-01-01'
  assert.equal((await chamar(c, { acao: 'nova_senha', id: ID.bia })).status, 400)
  assert.equal(login(c, ID.bia).senha, 'b')
})

test('trava do último admin ativo: chamador bloqueado (token ainda válido) não bloqueia o outro', async () => {
  const c = cenario()
  login(c, ID.ana).banned_until = '2999-01-01'
  assert.equal((await chamar(c, { acao: 'bloquear', id: ID.bia })).status, 400)
  assert.equal(login(c, ID.bia).banned_until, null)
})

test('criar com o próprio e-mail não desbloqueia nem troca a senha de quem chama', async () => {
  const c = cenario()
  login(c, ID.ana).banned_until = '2999-01-01' // bloqueada por outro admin, access token ainda válido
  const r = await chamar(c, { acao: 'criar', email: 'ana@exemplo.test' })
  assert.notEqual(r.status, 200)
  assert.equal(login(c, ID.ana).banned_until, '2999-01-01')
})

test('preflight OPTIONS: responde CORS sem tocar no banco', async () => {
  const req = new Request('http://local/usuarios', { method: 'OPTIONS', headers: { origin: 'https://projetos-realbem.github.io' } })
  const r = await tratar(req, () => { throw new Error('não devia criar cliente') })
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://projetos-realbem.github.io')
  assert.match(r.headers.get('access-control-allow-methods') ?? '', /POST/)
})

test('GET é recusado com 405', async () => {
  const r = await tratar(new Request('http://local/usuarios'), () => { throw new Error('não devia criar cliente') })
  assert.equal(r.status, 405)
})

test('CORS: origem "null" (iframe sandbox, file://) não recebe Allow-Origin que case com ela', async () => {
  const c = cenario()
  const r = await chamar(c, { acao: 'listar' }, 'token-ana', 'null')
  assert.notEqual(r.headers.get('access-control-allow-origin'), 'null')
})
