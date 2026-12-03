import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'

const threeVersion: string = JSON.parse(readFileSync(new URL('./node_modules/three/package.json', import.meta.url), 'utf8')).version

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/ — the deploy workflow sets BASE_PATH
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  define: { __THREE_REV__: JSON.stringify(threeVersion.split('.')[1]) },
  server: { port: 5173, host: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
  },
})
