import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base './' para que Electron cargue los assets desde file://
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  // KaTeX, markdown-it y React en un solo bundle: ~800 kB es lo esperado.
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
})
