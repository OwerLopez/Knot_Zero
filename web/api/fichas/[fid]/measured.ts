import { openLarge } from '../../_lib/large.js'
import { loadMeasured, normalizeId } from '../../_lib/measured.js'

export async function GET(request: Request): Promise<Response> {
  const parts = new URL(request.url).pathname.split('/')
  const id = normalizeId(parts[parts.indexOf('fichas') + 1] ?? '')
  if (!id) return Response.json({ detail: 'Identificador de ficha inválido.' }, { status: 404 })
  try {
    const body = loadMeasured(await openLarge(), id)
    return Response.json(body, { headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } })
  } catch (error) {
    console.error('measured', id, error)
    return Response.json({ detail: 'Edición Large no disponible en el servidor.' }, { status: 503 })
  }
}
