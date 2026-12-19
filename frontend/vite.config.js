import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served from GitHub Pages under the repository name.
export default defineConfig({
  plugins: [react()],
  base: '/supply_demand_ai/',
  build: { chunkSizeWarningLimit: 700 },
})
