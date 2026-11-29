import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { answerLocally, suggestionsFor, type AssistantAnswer } from '../lib/localAssistant'
import type { Results } from '../lib/types'

const API = import.meta.env.VITE_API_URL ?? ''
const STORE = 'knotzero.chat.v1'

interface Msg { id: number; role: 'user' | 'assistant'; text: string; ficha: string | null; res?: AssistantAnswer; note?: string }
type Mode = 'checking' | 'gemini' | 'local'

/** Logo: una cuerda principal con tres colgantes anudados. */
/**
 * Logo de KnotZero: una cuerda colgante con cuatro nudos simples en la posición de las
 * centenas (400, la primera categoría de Huánuco: A₁ = 400 | 400) que termina en un lazo
 * vacío, el cero que en un quipu se escribe sin nudos. El anillo exterior es una cuerda torcida.
 */
export function KhipuMark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="khipu-mark" role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true} aria-label={title}>
      <circle cx="24" cy="24" r="21.6" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="24" cy="24" r="21.6" fill="none" stroke="var(--mark-cut, #15171f)" strokeWidth="2.4" strokeDasharray="1.1 3.1" opacity=".7" />
      <path d="M7.5 15.8C15.5 12.9 32.5 12.9 40.5 15.8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 14.4V27.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <g fill="currentColor">
        <ellipse cx="24" cy="17.9" rx="2.5" ry="1.15" /><ellipse cx="24" cy="20.4" rx="2.5" ry="1.15" />
        <ellipse cx="24" cy="22.9" rx="2.5" ry="1.15" /><ellipse cx="24" cy="25.4" rx="2.5" ry="1.15" />
      </g>
      <ellipse cx="24" cy="33.8" rx="4.4" ry="5.9" fill="none" stroke="currentColor" strokeWidth="2.3" />
    </svg>
  )
}

/** Texto con **negritas**, viñetas y marcas [n] convertidas en enlaces a la cita. */
function RichText({ text, msgId }: { text: string; msgId: number }) {
  const inline = (line: string, key: string): ReactNode[] =>
    line.split(/(\*\*[^*]+\*\*|\[\d+(?:,\s*\d+)*\])/g).filter(Boolean).map((part, i) => {
      if (part.startsWith('**')) return <b key={key + i}>{part.slice(2, -2)}</b>
      const cite = part.match(/^\[(\d+(?:,\s*\d+)*)\]$/)
      if (cite) return <sup key={key + i} className="cite-ref">{cite[1].split(/,\s*/).map((n, j) => (
        <Fragment key={n}>{j > 0 && ','}<a href={`#c-${msgId}-${n}`} onClick={(e) => { e.preventDefault(); document.getElementById(`c-${msgId}-${n}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }}>{n}</a></Fragment>
      ))}</sup>
      return <Fragment key={key + i}>{part}</Fragment>
    })
  return <>{text.split(/\n{2,}/).map((para, p) => {
    const lines = para.split('\n')
    if (lines.every((l) => /^\s*(•|-|\d+\.)\s/.test(l))) {
      return <ul key={p}>{lines.map((l, i) => <li key={i}>{inline(l.replace(/^\s*(•|-)\s/, ''), `${p}-${i}-`)}</li>)}</ul>
    }
    return <p key={p}>{lines.flatMap((l, i) => [i > 0 ? <br key={`br${i}`} /> : null, ...inline(l, `${p}-${i}-`)])}</p>
  })}</>
}

export default function ChatDock({
  results, fichaId, onOpenFicha,
}: { results: Results; fichaId: string | null; onOpenFicha: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('checking')
  const [preferLocal, setPreferLocal] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(STORE) ?? '[]') as Msg[] } catch { return [] }
  })
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [scope, setScope] = useState<'ficha' | 'general'>('ficha')
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)

  const isCandidate = !!fichaId && results.candidates.some((c) => c.ficha_id === fichaId)
  const activeFicha = scope === 'ficha' && fichaId ? fichaId : null
  const label = (id: string | null) => {
    if (!id) return 'Tema general'
    const c = results.candidates.find((x) => x.ficha_id === id)
    return id === 'QU1001#1' ? 'Huánuco QU1001' : c ? `${c.quipu_id} · ${c.okr_id ?? ''}` : id.replace('#1', '')
  }

  useEffect(() => {
    let alive = true
    fetch(`${API}/api/health`).then((r) => (r.ok ? r.json() : null))
      .then((h) => { if (alive) setMode(h?.assistant ? 'gemini' : 'local') })
      .catch(() => { if (alive) setMode('local') })
    return () => { alive = false }
  }, [])
  useEffect(() => { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-40))) }, [msgs])
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }) }, [msgs, busy])
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 60) }, [open])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) { setOpen(false); launcher.current?.focus() }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o) }
    }
    const onAsk = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail
      setOpen(true); setScope('ficha')
      if (detail) setQ(detail)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('knotzero:ask', onAsk)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('knotzero:ask', onAsk) }
  }, [open])

  const useGemini = mode === 'gemini' && !preferLocal
  const ask = useCallback(async (question: string) => {
    const text = question.trim()
    if (text.length < 3 || busy) return
    const id = Date.now()
    const history = msgs.slice(-6).map((m) => ({ role: m.role, content: m.text.slice(0, 3000) }))
    setMsgs((m) => [...m, { id, role: 'user', text, ficha: activeFicha }])
    setQ('')
    setBusy(true)
    let res: AssistantAnswer
    let note: string | undefined
    if (useGemini) {
      try {
        const r = await fetch(`${API}/api/ask`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: text.slice(0, 600), ficha_id: activeFicha, history }),
        })
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        res = await r.json() as AssistantAnswer
        const named = text.toUpperCase().match(/QU\d{4}/g) ?? []
        res.links = [...new Set([...(activeFicha && activeFicha !== 'QU1001#1' ? [activeFicha] : []),
          ...named.map((n) => `${n}#1`)])].filter((f) => results.candidates.some((c) => c.ficha_id === f))
      } catch (e) {
        res = answerLocally(text, results, activeFicha)
        note = `La IA en la nube no respondió (${(e as Error).message}); contesto con el motor local verificado.`
        // 401/403/503 = proveedor sin configurar: el resto de la sesión usa el motor local sin esperar
        if (/HTTP (401|403|502|503)/.test((e as Error).message)) setMode('local')
      }
    } else {
      await new Promise((r) => setTimeout(r, 280))
      res = answerLocally(text, results, activeFicha)
    }
    setMsgs((m) => [...m, { id: id + 1, role: 'assistant', text: res.answer, ficha: activeFicha, res, note }])
    setBusy(false)
  }, [busy, msgs, activeFicha, useGemini, results])

  useEffect(() => {
    const onAskNow = (e: Event) => { setOpen(true); void ask((e as CustomEvent<string>).detail) }
    window.addEventListener('knotzero:ask-now', onAskNow)
    return () => window.removeEventListener('knotzero:ask-now', onAskNow)
  }, [ask])

  const chips = useMemo(() => suggestionsFor(activeFicha, results), [activeFicha, results])
  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text.replace(/\[\d+(,\s*\d+)*\]|\*\*/g, ''))
    u.lang = 'es-PE'
    window.speechSynthesis.speak(u)
  }

  return (
    <>
      <button ref={launcher} className={`chat-launcher ${open ? 'is-open' : ''}`} onClick={() => setOpen((o) => !o)}
        aria-expanded={open} aria-controls="chat-dock" title="Pregúntale al quipu (Ctrl + K)">
        <span className="chat-launcher-badge"><KhipuMark size={34} /><i className="chat-launcher-ai">IA</i></span>
        <span className="chat-launcher-label"><b>KnotZero IA</b><small>Pregúntale al quipu</small></span>
      </button>
      <section id="chat-dock" className={`chat-dock ${open ? 'open' : ''}`} role="dialog" aria-label="Asistente: pregúntale al quipu" aria-hidden={!open}>
        <header className="chat-head">
          <KhipuMark size={30} />
          <div className="chat-title">
            <h2>KnotZero IA</h2>
            <p>
              <span className={`mode-dot ${useGemini ? 'live' : 'local'}`} />
              {mode === 'checking' ? 'Conectando…' : useGemini ? 'Gemini con citas y guardia numérica' : 'Motor local: sólo resultados publicados y fuentes citadas'}
            </p>
          </div>
          <button className="icon-btn" onClick={() => setMsgs([])} disabled={!msgs.length} title="Borrar la conversación" aria-label="Borrar la conversación">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V2.5h4V4M4.5 4l.7 9.5h5.6l.7-9.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
          </button>
          <button className="icon-btn" onClick={() => setOpen(false)} title="Cerrar (Esc)" aria-label="Cerrar el asistente">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" /></svg>
          </button>
        </header>
        <div className="chat-context">
          <span>Preguntando sobre</span>
          <div className="seg">
            <button className={scope === 'ficha' && fichaId ? 'on' : ''} disabled={!fichaId} onClick={() => setScope('ficha')}>{fichaId ? label(fichaId) : 'Ninguna ficha abierta'}</button>
            <button className={scope === 'general' || !fichaId ? 'on' : ''} onClick={() => setScope('general')}>Tema general</button>
          </div>
          {mode === 'gemini' && (
            <label className="local-toggle"><input type="checkbox" checked={preferLocal} onChange={(e) => setPreferLocal(e.target.checked)} /> Sólo motor local</label>
          )}
        </div>
        <div className="chat-log" ref={list} aria-live="polite">
          {!msgs.length && (
            <div className="chat-empty">
              <p>Pregunta en tus palabras. Cada respuesta cita su fuente y cada cifra se comprueba contra el motor de búsqueda.</p>
              {!isCandidate && fichaId && fichaId !== 'QU1001#1' && <p className="muted small">Esta ficha no tiene resultado evaluable; respondo sobre el tema general.</p>}
            </div>
          )}
          {msgs.map((m) => (
            <article key={m.id} className={`msg ${m.role}`}>
              {m.role === 'user' ? (
                <>
                  {m.ficha && <span className="msg-ctx">{label(m.ficha)}</span>}
                  <p>{m.text}</p>
                </>
              ) : (
                <>
                  {m.note && <p className="msg-note">{m.note}</p>}
                  {m.res && (
                    <span className={`guard ${m.res.guard.ok ? 'ok' : 'bad'}`}>
                      {m.res.guard.ok ? `${m.res.guard.checked} cifras comprobadas` : `Cifras sin verificar: ${m.res.guard.unverified?.join(', ')}`}
                      {' · '}{m.res.model ? m.res.model : 'motor local'}
                    </span>
                  )}
                  <div className="msg-body"><RichText text={m.text} msgId={m.id} /></div>
                  {m.res && m.res.citations.length > 0 && (
                    <ol className="cites">
                      {m.res.citations.map((c) => (
                        <li key={c.n} id={`c-${m.id}-${c.n}`} value={c.n}>
                          {c.url ? <a href={c.url} target="_blank" rel="noreferrer">{c.source}</a> : c.source}
                          <span>, {c.locator}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <div className="msg-actions">
                    {m.res?.links?.map((f) => <button key={f} onClick={() => onOpenFicha(f)}>Abrir {label(f)}</button>)}
                    <button onClick={() => void navigator.clipboard?.writeText(m.text)}>Copiar</button>
                    {'speechSynthesis' in window && <button onClick={() => speak(m.text)}>Escuchar</button>}
                    {m.res && m.res.trace.length > 0 && (
                      <details><summary>Cómo se obtuvo</summary><ul>{m.res.trace.map((t, i) => <li key={i}>{t}</li>)}</ul></details>
                    )}
                  </div>
                </>
              )}
            </article>
          ))}
          {busy && <div className="msg assistant typing" aria-label="Escribiendo"><i /><i /><i /></div>}
        </div>
        <div className="chat-chips">
          {chips.map((s) => <button key={s} disabled={busy} onClick={() => void ask(s)}>{s}</button>)}
        </div>
        <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void ask(q) }}>
          <textarea ref={input} value={q} rows={1} maxLength={600} placeholder="Escribe tu pregunta…"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(q) } }} />
          <button type="submit" disabled={busy || q.trim().length < 3} aria-label="Enviar pregunta">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 9h12M9 4l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </form>
        <p className="chat-foot">Una coincidencia es evidencia de estructura compatible, no una traducción.</p>
      </section>
    </>
  )
}
