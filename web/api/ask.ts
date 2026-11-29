import { ask, type Turn } from './_lib/assistant.js'
import { provider } from './_lib/llm.js'

export async function POST(request: Request): Promise<Response> {
  let body: { question?: unknown; ficha_id?: unknown; history?: unknown }
  try { body = await request.json() } catch { return Response.json({ detail: 'JSON inválido.' }, { status: 422 }) }
  const question = typeof body.question === 'string' ? body.question.trim() : ''
  if (question.length < 3 || question.length > 600) return Response.json({ detail: 'La pregunta debe tener entre 3 y 600 caracteres.' }, { status: 422 })
  const fichaId = typeof body.ficha_id === 'string' && /^QU\d+#\d+$/.test(body.ficha_id) ? body.ficha_id : null
  const history = (Array.isArray(body.history) ? body.history : []).slice(-12)
    .filter((t): t is Turn => !!t && typeof t === 'object' && ['user', 'assistant'].includes((t as Turn).role) && typeof (t as Turn).content === 'string')
    .map((t) => ({ role: t.role, content: t.content.slice(0, 4000) }))
  const llm = provider(request)
  if (!llm) return Response.json({ detail: 'asistente no configurado en el servidor' }, { status: 503 })
  try {
    return Response.json(await ask(llm, question, fichaId, history))
  } catch (error) {
    console.error('ask', error)
    return Response.json({ detail: `asistente no disponible: ${error instanceof Error ? error.message : error}` }, { status: 502 })
  }
}
