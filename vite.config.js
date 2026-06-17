import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // During `npm run dev`, proxy /api/* to the Express backend.
    // This means the dev server and the API run on different ports (5173 + 3001)
    // but the browser only ever sees one origin — no CORS, no hardcoded ports
    // in the frontend code.
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        // No rewrite — /api/decks → http://localhost:3001/api/decks  ✓
      },
    },
  },
})
