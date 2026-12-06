import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // En dev, /api est relayé vers FastAPI : même origine, pas besoin de VITE_API_URL.
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
  build: {
    // ECharts (cœur + line/bar, déjà allégé dans src/charts/echarts.ts) + React ≈ 840 Ko,
    // 276 Ko gzip. L'import complet d'ECharts donnait 1,4 Mo. Seuil relevé en conséquence.
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
})
