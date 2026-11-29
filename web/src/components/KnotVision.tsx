import { useEffect, useState } from 'react'
import type { InferenceSession } from 'onnxruntime-web/wasm'
import { dec } from '../lib/rules'
import InfoTip from './InfoTip'

const assets = `${import.meta.env.BASE_URL}knot-reader/`
const accuracy = new Intl.NumberFormat('es-PE', { style: 'percent', maximumFractionDigits: 2 })
interface Metrics {
  width: number; height: number; places: number; classes: number
  test_renders: number; test_quipus: number; exact_accuracy: number; digit_accuracy: number; majority_accuracy: number
  examples: { file: string; value: number }[]
}

let session: Promise<{ ort: typeof import('onnxruntime-web/wasm'); reader: InferenceSession }> | undefined

function loadModel() {
  session ??= Promise.all([
    import('onnxruntime-web/wasm'),
    import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url'),
  ]).then(async ([ort, binary]) => {
    ort.env.wasm.numThreads = 1
    ort.env.wasm.wasmPaths = { wasm: binary.default }
    const reader = await ort.InferenceSession.create(assets + 'reader.onnx', { executionProviders: ['wasm'] })
    return { ort, reader }
  }).catch((error: unknown) => { session = undefined; throw error })
  return session
}

async function recognize(image: Blob, { width, height, places, classes }: Metrics) {
  const bitmap = await createImageBitmap(image)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  try {
    if (!ctx) throw new Error('El navegador no pudo preparar la imagen.')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(bitmap, 0, 0, width, height)
  } finally {
    bitmap.close()
  }
  const pixels = ctx.getImageData(0, 0, width, height).data
  const input = new Float32Array(width * height)
  for (let i = 0; i < input.length; i++) {
    input[i] = (0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2]) / 255
  }
  const { ort, reader } = await loadModel()
  const { digits } = await reader.run({ pixel: new ort.Tensor('float32', input, [1, 1, height, width]) })
  const scores = digits.data as Float32Array
  let value = 0
  for (let place = 0; place < places; place++) {
    const start = place * classes
    let best = 0
    for (let digit = 1; digit < classes; digit++) {
      if (scores[start + digit] > scores[start + best]) best = digit
    }
    value = value * classes + best
  }
  return { value, preview: canvas.toDataURL() }
}

export default function KnotVision() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<Awaited<ReturnType<typeof recognize>> | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    fetch(assets + 'metrics.json', { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error()
      setMetrics(await response.json())
    }).catch(() => { if (!controller.signal.aborted) setError('No se pudo cargar el experimento.') })
    return () => controller.abort()
  }, [])

  const example = metrics?.examples[selected]
  const read = async () => {
    if (!metrics || !example) return
    setBusy(true)
    setError('')
    setResult(null)
    try {
      let image: Blob
      if (file) {
        image = file
      } else {
        const response = await fetch(assets + example.file)
        if (!response.ok) throw new Error()
        image = await response.blob()
      }
      setResult(await recognize(image, metrics))
    } catch {
      setError('No se pudo leer la imagen. Prueba un ejemplo sintético o un archivo PNG, JPEG o WebP.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="knot-vision">
    <p className="lead-line">Lector ONNX evaluado con imágenes sintéticas. Las imágenes se procesan en este navegador.</p>
    {metrics && <>
      <h4>Prueba una cuerda <InfoTip label="Cómo se midió la exactitud" wide>
        <p>Se evaluó en {dec(metrics.test_renders)} renders basados en {dec(metrics.test_quipus)} quipus reservados.
          Con una sola cifra equivocada, el número completo cuenta como error. La referencia que siempre predice el valor más frecuente
          del entrenamiento acierta {accuracy.format(metrics.majority_accuracy)}.</p>
        <p>La exactitud corresponde al simulador. Las fotos reales requieren una evaluación aparte. Este lector experimental queda fuera de la evidencia de QuipuBLAST.</p>
      </InfoTip></h4>
      <p className="knot-vision-score"><b>{accuracy.format(metrics.exact_accuracy)}</b> de números completos · {accuracy.format(metrics.digit_accuracy)} por dígito en sintéticos</p>
      <div className="knot-vision-grid">
        {(result?.preview || (!file && example)) && <img className="knot-vision-preview" src={result?.preview ?? assets + example?.file}
          width={metrics.width} height={metrics.height} alt={file ? 'Cuerda de la imagen seleccionada' : 'Cuerda sintética con nudos decimales'} />}
        <div className="knot-vision-actions">
          <label>Ejemplo sintético <select value={selected} disabled={busy} onChange={(e) => {
            setFile(null); setSelected(Number(e.target.value)); setResult(null); setError('')
          }}>
            {metrics.examples.map((item, i) => <option key={item.file} value={i}>Cuerda {i + 1}</option>)}
          </select></label>
          <label>O abre una imagen <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; setResult(null); setError('') }} /></label>
          {file && <span className="small muted">{file.name}</span>}
          <small className="muted">Usa el encuadre de los ejemplos y coloca el extremo libre abajo.</small>
          <button type="button" disabled={busy} onClick={() => void read()}>{busy ? 'Leyendo los nudos…' : 'Leer la cuerda'}</button>
          {result && <output aria-live="polite">Lectura estimada <b>{dec(result.value)}</b>{!file && example && <> · valor del render {dec(example.value)}</>}</output>}
        </div>
      </div>
    </>}
    {!metrics && !error && <p role="status">Cargando el experimento…</p>}
    {error && <p role="alert">{error}</p>}
  </div>
}
