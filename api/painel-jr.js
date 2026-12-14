// Função serverless (Vercel) — integração com o painel do JR (painel.ojralmeida.com.br).
// O CRM continua sendo a fonte da verdade: o painel lê as demandas, muda o status
// e anexa arquivos por aqui. Protegida por token próprio (PAINEL_JR_TOKEN) e pelo
// token do agente Muse (MUSE_TOKEN), que executa demandas de design pela mesma API.
//
// GET  ?id=<uuid>                         uma demanda
// GET                                      quadro (abertas + concluídas nos últimos 30 dias)
// POST { acao: 'status', id, status }
// POST { acao: 'assinar', id, nome }      URL assinada para o painel enviar o arquivo direto ao Storage
// POST { acao: 'anexar', id, path, nome, interno }

import { randomUUID, timingSafeEqual } from 'node:crypto'

const BUCKET = 'anexos'
const STATUS = ['a_fazer', 'em_andamento', 'em_revisao', 'entregue', 'aprovado', 'concluido']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SELECT = [
  'id', 'titulo', 'descricao', 'status', 'prazo', 'created_at',
  'cliente:clients(nome)',
  'responsavel:users!responsavel_id(nome)',
  'anexos:attachments(id,nome_arquivo,arquivo_url,interno,created_at)',
].join(',')

function tokenValido(recebido, esperado) {
  if (!recebido || !esperado) return false
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

function supa(path, init = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return fetch(`${process.env.VITE_SUPABASE_URL}${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...init.headers },
  })
}

async function lerDemanda(id) {
  const r = await supa(`/rest/v1/demands?select=${encodeURIComponent(SELECT)}&id=eq.${id}`)
  const data = await r.json()
  if (!r.ok) throw new Error(data?.message || 'Falha ao ler a demanda')
  return data[0] ?? null
}

export default async function handler(req, res) {
  const recebido = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  // trim: valor colado na Vercel pode vir com quebra de linha no fim
  // confere as duas chaves sempre, para o tempo de resposta não indicar qual bateu
  const aceitas = [process.env.PAINEL_JR_TOKEN, process.env.MUSE_TOKEN]
    .map((t) => tokenValido(recebido, t?.trim()))
  if (!aceitas.some(Boolean)) {
    return res.status(401).json({ error: 'Não autorizado' })
  }

  try {
    if (req.method === 'GET') {
      const { id } = req.query
      if (id) {
        if (!UUID.test(id)) return res.status(400).json({ error: 'id inválido' })
        const demanda = await lerDemanda(id)
        return demanda ? res.status(200).json(demanda) : res.status(404).json({ error: 'Não encontrada' })
      }
      const corte = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
      const query =
        `select=${encodeURIComponent(SELECT)}` +
        `&or=${encodeURIComponent(`(status.neq.concluido,created_at.gte.${corte})`)}` +
        '&order=created_at.desc&limit=300'
      const r = await supa(`/rest/v1/demands?${query}`)
      const data = await r.json()
      if (!r.ok) return res.status(502).json({ error: data?.message || 'Falha ao ler as demandas' })
      return res.status(200).json({ status: STATUS, demandas: data })
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' })

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    const { acao, id } = body
    if (!UUID.test(id || '')) return res.status(400).json({ error: 'id inválido' })

    if (acao === 'status') {
      if (!STATUS.includes(body.status)) return res.status(400).json({ error: 'Status inválido' })
      const r = await supa(`/rest/v1/demands?id=eq.${id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ status: body.status }),
      })
      if (!r.ok) return res.status(502).json({ error: 'Falha ao mudar o status' })
      return res.status(204).end()
    }

    if (!(await lerDemanda(id))) return res.status(404).json({ error: 'Demanda não encontrada' })

    if (acao === 'assinar') {
      const nome = String(body.nome || '').slice(0, 200)
      if (!nome) return res.status(400).json({ error: 'Informe o nome do arquivo' })
      const path = `${id}/${randomUUID()}-${nome.replace(/[^\w.\-]+/g, '_')}`
      const r = await supa(`/storage/v1/object/upload/sign/${BUCKET}/${path}`, { method: 'POST', body: '{}' })
      const data = await r.json()
      if (!r.ok || !data?.url) return res.status(502).json({ error: data?.message || 'Falha ao preparar o envio' })
      return res.status(200).json({ path, uploadUrl: `${process.env.VITE_SUPABASE_URL}/storage/v1${data.url}` })
    }

    if (acao === 'anexar') {
      const path = String(body.path || '')
      // Só aceita caminhos gerados pelo "assinar" desta mesma demanda
      if (!path.startsWith(`${id}/`) || path.includes('..') || !/^[\w.\-/]+$/.test(path)) {
        return res.status(400).json({ error: 'Caminho inválido' })
      }
      const arquivo_url = `${process.env.VITE_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`
      const existe = await fetch(arquivo_url, { method: 'HEAD' })
      if (!existe.ok) return res.status(400).json({ error: 'Arquivo não encontrado no Storage' })

      const ult = await supa(`/rest/v1/attachments?select=ordem&demand_id=eq.${id}&order=ordem.desc.nullslast&limit=1`)
      const ordem = ult.ok ? ((await ult.json())[0]?.ordem ?? 0) + 1 : undefined

      const r = await supa('/rest/v1/attachments', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          demand_id: id,
          arquivo_url,
          nome_arquivo: String(body.nome || path.split('/').pop()).slice(0, 200),
          interno: body.interno === true,
          ...(ordem !== undefined && { ordem }),
        }),
      })
      const data = await r.json()
      if (!r.ok) return res.status(502).json({ error: data?.message || 'Falha ao registrar o anexo' })
      return res.status(201).json(data[0])
    }

    return res.status(400).json({ error: 'Ação inválida' })
  } catch (e) {
    return res.status(500).json({ error: e.message })
  }
}
