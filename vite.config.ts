import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { keepSaves } from './tools/keep-saves.mjs'

export default defineConfig({
  plugins: [react(), keepSaves()],
  build: { chunkSizeWarningLimit: 1500 },
})
