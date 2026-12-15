// Regras da função `usuarios` (aba "Usuários" do Lab Dame).
//
// Fica separado de index.ts para poder ser testado com um cliente do Supabase
// simulado (ver supabase/functions/tests/usuarios.test.ts), sem Deno nem rede.
//
// Entrada (POST, JSON): { acao, ...parâmetros }
//   listar                       → lista os administradores do Lab Dame (só quem está
//                                  na tabela `admins`), com situação e último acesso
//   criar       { email, nome? } → cria o login, inclui na `admins` e devolve uma SENHA
//                                  PROVISÓRIA (mostrada uma única vez na tela). Se o
//                                  e-mail já tem login e NÃO está na `admins`, recusa.
//                                  Recusa também o e-mail de quem chama.
//   nova_senha  { id }           → troca a senha por uma provisória nova
//   bloquear    { id }           → impede o login (a pessoa continua na `admins`)
//   desbloquear { id }           → libera o login
//   remover     { id }           → tira da `admins` e bloqueia o login
//
// Por que "só quem está em `admins`": o cadastro de logins (Supabase Auth) é
// compartilhado com outros sistemas no mesmo projeto. Sem essa trava, um admin do
// Lab Dame conseguiria trocar a senha, desbloquear, bloquear ou ver o e-mail de
// logins que não são do Lab Dame. Login fora da `admins` é tratado como inexistente.
//
// Travas: ninguém age sobre a própria conta, e nunca fica menos de um admin ativo.
import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2'

// ---------------------------------------------------------------------------
// HTTP

/** Origem do site publicado (GitHub Pages da conta projetos-realbem). */
const ORIGENS_PRODUCAO = ['https://projetos-realbem.github.io']

/** `corsDev` liga localhost para testar o index.html local (variável CORS_DEV=1; desligado em produção). */
export type Opcoes = { corsDev?: boolean }

export function origemPermitida(origem: string, corsDev = false): boolean {
  if (ORIGENS_PRODUCAO.includes(origem)) return true
  return corsDev && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem)
}

/** Origem não permitida: o cabeçalho Allow-Origin é omitido (nunca o literal "null"). */
function cors(req: Request, opcoes: Opcoes): Record<string, string> {
  const origem = req.headers.get('origin') ?? ''
  const h: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  if (origemPermitida(origem, opcoes.corsDev)) h['Access-Control-Allow-Origin'] = origem
  return h
}

function jsonResp(req: Request, opcoes: Opcoes, status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors(req, opcoes), 'Content-Type': 'application/json' },
  })
}

/** Erro de negócio: status HTTP + mensagem em português para a tela. */
class ErroHttp extends Error {
  status: number
  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.status = status
  }
}

// ---------------------------------------------------------------------------
// Acesso

/**
 * E-mails da tabela `admins`, em minúsculas -> e-mail como está gravado.
 * Comparação exata em código (e não `ilike`), porque `_` e `%` num e-mail
 * viram curinga no `ilike` e poderiam casar com outro endereço.
 */
async function emailsAdmins(admin: SupabaseClient): Promise<Map<string, string>> {
  const { data, error } = await admin.from('admins').select('email')
  if (error) throw error
  const mapa = new Map<string, string>()
  for (const a of data ?? []) mapa.set(String(a.email).toLowerCase(), String(a.email))
  return mapa
}

async function ehAdmin(admin: SupabaseClient, email: string | undefined | null): Promise<boolean> {
  if (!email) return false
  return (await emailsAdmins(admin)).has(email.toLowerCase())
}

/** Valida a sessão do chamador e garante que ele é admin. Devolve o usuário. */
async function exigirAdmin(req: Request, admin: SupabaseClient): Promise<User> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) throw new ErroHttp(401, 'Sessão não informada.')
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user?.email) throw new ErroHttp(401, 'Sessão inválida ou expirada. Entre de novo.')
  if (!(await ehAdmin(admin, data.user.email))) throw new ErroHttp(403, 'Somente administradores podem gerenciar usuários.')
  return data.user
}

function texto(v: unknown, campo: string): string {
  if (typeof v !== 'string' || v.trim() === '') throw new ErroHttp(400, `Campo obrigatório: ${campo}.`)
  return v.trim()
}

function uuid(v: unknown, campo: string): string {
  const s = texto(v, campo)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    throw new ErroHttp(400, `Identificador inválido: ${campo}.`)
  }
  return s
}

// ---------------------------------------------------------------------------
// Senha provisória: sem caracteres ambíguos (0/O, 1/l/I), para ditar sem erro.

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'

/** Ex.: "Kp7m-Xq2a-9rTz" (3 grupos de 4, ~69 bits de aleatoriedade). */
function gerarSenhaProvisoria(): string {
  const grupos: string[] = []
  for (let g = 0; g < 3; g++) {
    let s = ''
    while (s.length < 4) {
      const b = crypto.getRandomValues(new Uint8Array(1))[0]
      // rejeição de amostra: sem viés de módulo
      if (b < 256 - (256 % ALFABETO.length)) s += ALFABETO[b % ALFABETO.length]
    }
    grupos.push(s)
  }
  return grupos.join('-')
}

// ---------------------------------------------------------------------------
// Usuários

type Usuario = {
  id: string
  email: string
  nome: string | null
  admin: boolean
  bloqueado: boolean
  ultimo_acesso: string | null
  criado_em: string
}

function bloqueado(u: User): boolean {
  const ate = (u as unknown as { banned_until?: string | null }).banned_until
  return !!ate && new Date(ate).getTime() > Date.now()
}

/**
 * Procura, no cadastro de logins, os e-mails pedidos (em minúsculas). Percorre as
 * páginas até achar todos ou até o fim, sem teto fixo de páginas: o fim é a página
 * vazia, `total` atingido ou uma página sem login novo (Auth que ignore `page`).
 * Não para por "página menor que perPage", porque o Auth pode limitar o tamanho.
 */
async function procurarLogins(admin: SupabaseClient, emails: Set<string>): Promise<Map<string, User>> {
  const achados = new Map<string, User>()
  const vistos = new Set<string>()
  for (let page = 1; achados.size < emails.size; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    const users = data?.users ?? []
    let novos = 0
    for (const u of users) {
      if (vistos.has(u.id)) continue
      vistos.add(u.id)
      novos++
      const e = u.email?.toLowerCase()
      if (e && emails.has(e) && !achados.has(e)) achados.set(e, u)
    }
    const total = (data as { total?: number } | null)?.total
    if (novos === 0 || (typeof total === 'number' && total > 0 && vistos.size >= total)) break
  }
  return achados
}

/** Parte da tabela `admins`: só esses logins aparecem. Os demais logins do projeto não. */
async function listar(admin: SupabaseClient): Promise<Usuario[]> {
  const admins = await emailsAdmins(admin)
  const logins = await procurarLogins(admin, new Set(admins.keys()))
  return [...logins.values()]
    .map((u) => ({
      id: u.id,
      email: u.email!,
      nome: (u.user_metadata?.nome as string | undefined) ?? null,
      // Mantido no retorno para a tela; aqui é sempre true.
      admin: true,
      bloqueado: bloqueado(u),
      ultimo_acesso: u.last_sign_in_at ?? null,
      criado_em: u.created_at,
    }))
    .sort((a, b) => a.email.localeCompare(b.email))
}

/** Busca um login que seja admin do Lab Dame. Fora da `admins`, responde como inexistente. */
async function buscarAdmin(admin: SupabaseClient, id: string): Promise<User> {
  const { data, error } = await admin.auth.admin.getUserById(id)
  if (error || !data.user) throw new ErroHttp(404, 'Usuário não encontrado.')
  if (!(await ehAdmin(admin, data.user.email))) throw new ErroHttp(404, 'Usuário não encontrado.')
  return data.user
}

/** Bloqueio "permanente" (100 anos) ou liberação. */
async function definirBloqueio(admin: SupabaseClient, id: string, bloquear: boolean) {
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: bloquear ? '876000h' : 'none' })
  if (error) throw error
}

async function definirSenhaProvisoria(admin: SupabaseClient, id: string): Promise<string> {
  const senha = gerarSenhaProvisoria()
  const { error } = await admin.auth.admin.updateUserById(id, { password: senha })
  if (error) throw error
  return senha
}

/** Garante que, sem contar `exceto`, ainda sobra pelo menos um admin que consegue entrar. */
async function exigirOutroAdminAtivo(admin: SupabaseClient, exceto: string) {
  const lista = await listar(admin)
  const restantes = lista.filter((u) => !u.bloqueado && u.id !== exceto)
  if (restantes.length === 0) throw new ErroHttp(400, 'Não dá para deixar o sistema sem nenhum administrador ativo.')
}

// ---------------------------------------------------------------------------
// Ações

const MSG_PROPRIA_CONTA = 'Para a sua própria conta, use "alterar minha senha" no cabeçalho.'

async function criar(admin: SupabaseClient, chamador: User, corpo: Record<string, unknown>) {
  const email = texto(corpo.email, 'e-mail').toLowerCase()
  const nome = typeof corpo.nome === 'string' && corpo.nome.trim() ? corpo.nome.trim() : null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroHttp(400, 'E-mail inválido.')
  // Sem isso, um admin bloqueado com token ainda válido se desbloquearia sozinho.
  if (email === chamador.email?.toLowerCase()) throw new ErroHttp(400, MSG_PROPRIA_CONTA)

  const jaAdmin = await ehAdmin(admin, email)
  const existente = (await procurarLogins(admin, new Set([email]))).get(email)

  // Login que já existe e não é admin do Lab Dame: pertence a outro sistema que usa
  // o mesmo cadastro. Não se troca senha, não se desbloqueia, não se inclui na `admins`.
  // A mensagem não diz por quê, para não revelar que o login existe em outro sistema.
  if (existente && !jaAdmin) {
    throw new ErroHttp(409, 'Não foi possível cadastrar este e-mail por aqui. Use outro e-mail ou fale com o responsável técnico.')
  }

  let id: string
  let novo = false
  if (existente) {
    // Já é admin do Lab Dame: equivale a "desbloquear + nova senha".
    id = existente.id
    if (nome) {
      const { error } = await admin.auth.admin.updateUserById(id, { user_metadata: { ...existente.user_metadata, nome } })
      if (error) throw error
    }
  } else {
    // Cria já confirmado (o projeto não envia e-mail), com uma senha aleatória que
    // ninguém conhece; logo abaixo ela vira a provisória que o admin vai entregar.
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: crypto.randomUUID() + crypto.randomUUID(),
      email_confirm: true,
      user_metadata: nome ? { nome } : undefined,
    })
    if (error || !data.user) {
      console.error('createUser falhou', error)
      throw new ErroHttp(502, 'Não foi possível criar o login agora. Tente novamente ou fale com o responsável técnico.')
    }
    id = data.user.id
    novo = true
  }

  if (!jaAdmin) {
    const { error } = await admin.from('admins').insert({ email })
    if (error) throw error
  }
  await definirBloqueio(admin, id, false)
  const senha = await definirSenhaProvisoria(admin, id)
  return { ok: true, id, novo, senha_provisoria: senha }
}

async function sobreOutro(admin: SupabaseClient, chamador: User, corpo: Record<string, unknown>): Promise<User> {
  const id = uuid(corpo.id, 'id')
  if (id === chamador.id) throw new ErroHttp(400, MSG_PROPRIA_CONTA)
  return await buscarAdmin(admin, id)
}

/** Atende uma requisição. `novoCliente` só é chamado depois do OPTIONS/método. */
export async function tratar(req: Request, novoCliente: () => SupabaseClient, opcoes: Opcoes = {}): Promise<Response> {
  const json = (status: number, corpo: unknown) => jsonResp(req, opcoes, status, corpo)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req, opcoes) })
  if (req.method !== 'POST') return json(405, { erro: 'Método não permitido.' })
  try {
    const admin = novoCliente()
    const chamador = await exigirAdmin(req, admin)
    const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const acao = texto(corpo.acao, 'acao')

    if (acao === 'listar') return json(200, { ok: true, usuarios: await listar(admin) })
    if (acao === 'criar') return json(200, await criar(admin, chamador, corpo))
    if (!['nova_senha', 'bloquear', 'desbloquear', 'remover'].includes(acao)) throw new ErroHttp(400, 'Ação inválida.')

    const alvo = await sobreOutro(admin, chamador, corpo)

    if (acao === 'nova_senha') {
      if (bloqueado(alvo)) throw new ErroHttp(400, 'Desbloqueie o usuário antes de gerar uma senha.')
      return json(200, { ok: true, senha_provisoria: await definirSenhaProvisoria(admin, alvo.id) })
    }
    if (acao === 'bloquear') {
      await exigirOutroAdminAtivo(admin, alvo.id)
      await definirBloqueio(admin, alvo.id, true)
      return json(200, { ok: true })
    }
    if (acao === 'desbloquear') {
      await definirBloqueio(admin, alvo.id, false)
      return json(200, { ok: true })
    }
    // remover
    await exigirOutroAdminAtivo(admin, alvo.id)
    const gravado = (await emailsAdmins(admin)).get(alvo.email!.toLowerCase())!
    const { error } = await admin.from('admins').delete().eq('email', gravado)
    if (error) throw error
    await definirBloqueio(admin, alvo.id, true)
    return json(200, { ok: true })
  } catch (e) {
    if (e instanceof ErroHttp) return json(e.status, { erro: e.message })
    console.error(e)
    return json(500, { erro: 'Erro interno. Tente novamente.' })
  }
}
