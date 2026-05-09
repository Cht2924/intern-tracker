import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const backendTarget = process.env.VITE_BACKEND_URL || 'http://127.0.0.1:8080'

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      // Keep relative frontend requests working in dev.
      '/api': {
        target: backendTarget,
      },
      '/uploads': {
        target: backendTarget,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
})
