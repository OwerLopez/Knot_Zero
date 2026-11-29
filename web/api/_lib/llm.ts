/**
 * Proveedor de lenguaje para las funciones serverless, sin secretos en el código.
 *
 * 1. GEMINI_API_KEY (variable de entorno del proyecto) → API de Gemini directa.
 * 2. Si no, Vercel AI Gateway autenticado con la identidad OIDC del propio despliegue
 *    (cabecera `x-vercel-oidc-token` o VERCEL_OIDC_TOKEN), o AI_GATEWAY_API_KEY si existe.
 * Si ninguno está disponible, `provider()` devuelve null y la web usa su motor local determinista.
 */
export const SYSTEM = `Eres el asistente científico de KnotZero, un proyecto que busca la estructura del
Quipu de Huánuco (1549) en quipus arqueológicos. Reglas estrictas:
- Responde en español, claro y breve (máx. 180 palabras). Tu público mezcla historiadores,
  arqueólogos y personas sin formación técnica: explica cada término estadístico en palabras
  sencillas la primera vez que lo uses. No saludes ni te dirijas a un "jurado".
- Usa SOLO la evidencia numerada. Cita cada afirmación con [n].
- NUNCA escribas un número que no aparezca literalmente en la evidencia.
- Una coincidencia es evidencia de estructura compatible, no una traducción del quipu.
- Nunca digas que se «descarta» o «demuestra» algo: un valor p pequeño sólo indica que el azar
  rara vez produce un parecido igual; dilo así.
- Si la evidencia no alcanza, dilo explícitamente.`

export interface Provider { name: string; generate: (prompt: string, opts?: { json?: boolean; temperature?: number }) => Promise<string>; model: () => string }

const GEMINI_MODELS = (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []).concat(['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3-flash', 'gemini-2.5-flash'])
const GATEWAY_MODELS = (process.env.AI_GATEWAY_MODEL ? [process.env.AI_GATEWAY_MODEL] : []).concat(['google/gemini-3-flash', 'google/gemini-2.5-flash'])

async function withTimeout(url: string, init: RequestInit, ms = 25000) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try { return await fetch(url, { ...init, signal: ctl.signal }) } finally { clearTimeout(t) }
}

export function provider(request: Request): Provider | null {
  const key = process.env.GEMINI_API_KEY
  if (key) {
    let used = GEMINI_MODELS[0]
    return {
      name: 'gemini', model: () => used,
      async generate(prompt, { json = false, temperature = 0.2 } = {}) {
        for (const model of GEMINI_MODELS) {
          const res = await withTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature, responseMimeType: json ? 'application/json' : 'text/plain' },
            }),
          }).catch(() => null)
          if (!res) continue
          if ([404, 429, 500, 503].includes(res.status)) continue
          if (!res.ok) throw new Error(`Gemini ${res.status}`)
          const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
          used = model
          return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
        }
        throw new Error('ningún modelo Gemini disponible')
      },
    }
  }
  const token = request.headers.get('x-vercel-oidc-token') ?? process.env.VERCEL_OIDC_TOKEN ?? process.env.AI_GATEWAY_API_KEY
  if (!token) return null
  let used = GATEWAY_MODELS[0]
  return {
    name: 'ai-gateway', model: () => used,
    async generate(prompt, { json = false, temperature = 0.2 } = {}) {
      let last = ''
      for (const model of GATEWAY_MODELS) {
        const res = await withTimeout('https://ai-gateway.vercel.sh/v1/chat/completions', {
          method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({
            model, temperature, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }],
            ...(json ? { response_format: { type: 'json_object' } } : {}),
          }),
        }).catch((e: unknown) => { last = String(e); return null })
        if (!res) continue
        if (!res.ok) { last = `${res.status} ${(await res.text()).slice(0, 160)}`; if ([401, 403].includes(res.status)) break; continue }
        const data = await res.json() as { choices?: { message?: { content?: string } }[] }
        used = model
        return data.choices?.[0]?.message?.content ?? ''
      }
      throw new Error(`AI Gateway no disponible: ${last}`)
    },
  }
}
