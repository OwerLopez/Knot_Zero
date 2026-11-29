import { provider } from '../../_lib/llm.js'
import { normalizeId } from '../../_lib/measured.js'
import { generateReading } from '../../_lib/reading.js'

export async function POST(request: Request): Promise<Response> {
  const parts = new URL(request.url).pathname.split('/')
  const id = normalizeId(parts[parts.indexOf('fichas') + 1] ?? '')
  if (!id) return Response.json({ detail: 'Identificador de ficha inválido.' }, { status: 404 })
  const llm = provider(request)
  if (!llm) return Response.json({ detail: 'Gemini no está configurado en el servidor.' }, { status: 503 })
  try { return Response.json(await generateReading(llm, id)) } catch (error) {
    const status = (error as { status?: number }).status ?? 502
    return Response.json({ detail: error instanceof Error ? error.message : String(error) }, { status })
  }
}
