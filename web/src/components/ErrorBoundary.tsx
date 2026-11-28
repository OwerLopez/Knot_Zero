import { Component, type ErrorInfo, type ReactNode } from 'react'

const RELOAD_KEY = 'knotzero.chunk-reload'
const isChunkError = (e: Error) => /dynamically imported module|Importing a module script failed|Loading chunk/i.test(e.message)

/**
 * Evita la pantalla en blanco: si tras un redespliegue falta un trozo diferido de la app,
 * recarga una sola vez; ante cualquier otro error muestra qué pasó y cómo seguir.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) { return { error } }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isChunkError(error) && !sessionStorage.getItem(RELOAD_KEY)) {
      sessionStorage.setItem(RELOAD_KEY, '1')
      window.location.reload()
      return
    }
    console.error('KnotZero: error en la vista', error, info.componentStack)
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="center" role="alert" style={{ flexDirection: 'column', gap: 12, padding: 24, textAlign: 'center' }}>
        <p>{isChunkError(error) ? 'Hay una versión nueva de KnotZero. Recarga la página para abrir esta vista.' : `Esta vista falló: ${error.message}`}</p>
        <button className="cta-btn" onClick={() => { sessionStorage.removeItem(RELOAD_KEY); window.location.reload() }}>Recargar la página</button>
      </div>
    )
  }
}
