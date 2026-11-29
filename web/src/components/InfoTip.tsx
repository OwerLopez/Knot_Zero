import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Ícono de información (i): el texto largo queda a un gesto de distancia.
 * Escritorio: aparece al pasar el cursor o al enfocar con teclado. Táctil: se abre y cierra al tocar.
 * Se dibuja en un portal con posición fija, así nunca lo recorta un panel con desplazamiento.
 */
export default function InfoTip({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number; above: boolean } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const id = useId()
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect()
    if (!b) return
    const width = Math.min(wide ? 460 : 340, window.innerWidth - 24)
    const left = Math.max(12, Math.min(b.left + b.width / 2 - width / 2, window.innerWidth - width - 12))
    const spaceAbove = b.top - 20
    const spaceBelow = window.innerHeight - b.bottom - 20
    const above = spaceBelow < 240 && spaceAbove > spaceBelow
    setPos({
      top: above ? b.top - 8 : b.bottom + 8,
      left,
      width,
      maxHeight: Math.max(0, above ? spaceAbove : spaceBelow),
      above,
    })
  }, [wide])

  useLayoutEffect(() => { if (open) place() }, [open, place])
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      const t = e.target as Node
      if (e.type === 'keydown' ? (e as KeyboardEvent).key === 'Escape' : !btn.current?.contains(t) && !pop.current?.contains(t)) {
        setOpen(false); setPinned(false)
      }
    }
    const reflow = () => place()
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    window.addEventListener('scroll', reflow, true)
    window.addEventListener('resize', reflow)
    return () => {
      document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close)
      window.removeEventListener('scroll', reflow, true); window.removeEventListener('resize', reflow)
    }
  }, [open, place])
  useEffect(() => () => clearTimeout(hideTimer.current), [])

  const show = () => { clearTimeout(hideTimer.current); setOpen(true) }
  const hide = () => {
    clearTimeout(hideTimer.current)
    if (!pinned) hideTimer.current = setTimeout(() => setOpen(false), 120)
  }

  return (
    <>
      <button ref={btn} type="button" className={`infotip ${open ? 'on' : ''}`} aria-label={label} aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') show() }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide() }}
        onFocus={show} onBlur={hide}
        onClick={(e) => {
          e.stopPropagation()
          clearTimeout(hideTimer.current)
          setOpen(!pinned)
          setPinned(!pinned)
        }}>
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="8" cy="4.9" r="1" fill="currentColor" />
          <path d="M8 7.2v4.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      {open && pos && createPortal(
        <div ref={pop} id={id} role="tooltip" className={`infotip-pop ${pos.above ? 'above' : ''}`}
          style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
          onPointerEnter={show} onPointerLeave={hide}>
          <b>{label}</b>
          <div>{children}</div>
        </div>,
        document.body,
      )}
    </>
  )
}
