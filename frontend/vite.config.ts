import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Guard for libraries that expect Node's `global` in the browser.
  // The original blank-page crash came from sockjs-client, now removed.
  define: { global: 'globalThis' },
  plugins: [react(), tailwindcss()],
})
