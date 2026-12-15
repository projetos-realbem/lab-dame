// Gestão de usuários do Lab Dame (aba "Usuários").
//
// Roda com a chave de serviço, por isso só atende administradores: o chamador
// precisa de uma sessão válida do Supabase Auth e de e-mail na tabela `admins`.
// E só age sobre logins que também estão na `admins`. As regras e a lista de
// ações estão em regras.ts.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { tratar } from './regras.ts'

function clienteAdmin() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// CORS_DEV=1 libera localhost para testar o index.html local. Em produção, não definir.
const corsDev = Deno.env.get('CORS_DEV') === '1'

Deno.serve((req) => tratar(req, clienteAdmin, { corsDev }))
