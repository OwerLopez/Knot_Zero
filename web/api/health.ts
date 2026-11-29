import { provider } from './_lib/llm.js'

export function GET(request: Request): Response {
  const llm = provider(request)
  return Response.json({
    version: 'serverless', results: true, lakehouse: false, measured: true,
    assistant: llm !== null, provider: llm?.name ?? null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
