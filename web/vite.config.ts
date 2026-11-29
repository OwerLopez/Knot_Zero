import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const groups: Record<string, string[]> = {
  three: ['three', 'three-stdlib', '@react-three', 'postprocessing', 'maath', 'camera-controls', 'troika'],
  charts: ['recharts', 'd3-', 'victory', 'lodash'],
  react: ['react', 'react-dom', 'scheduler'],
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
  build: {
    chunkSizeWarningLimit: 1300,
    rollupOptions: {
      output: {
        // dependencias pesadas en trozos propios: se cachean aparte del código de la app
        manualChunks(id) {
          // ayudantes de Vite/Rollup en un trozo propio: si caen dentro de «three», la portada lo descargaría entero
          if (id.includes('preload-helper') || id.includes('commonjsHelpers')) return 'runtime'
          const path = id.split(String.fromCharCode(92)).join('/') // normaliza rutas de Windows
          const at = path.lastIndexOf('/node_modules/')
          if (at < 0) return undefined
          const pkg = path.slice(at + 14)
          for (const [chunk, names] of Object.entries(groups)) {
            if (names.some((n) => (n.endsWith('-') ? pkg.startsWith(n) : pkg === n || pkg.startsWith(n + '/')))) return chunk
          }
          return undefined
        },
      },
    },
  },
})
