import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

// Only for the built app: Vite's own page in dev mode needs inline scripts.
const CONTENT_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Lets the page in `npm run dev` use the AI tools on this computer. `vite preview` gets nothing: it only shows screens. */
function localBridge(): Plugin {
  let token = ''
  return {
    name: 'smart-ai-local-bridge',
    configureServer(server) {
      const { createDevApi } = require('./electron/devServer.cjs')
      const api = createDevApi({
        getPort: () => {
          const at = server.httpServer?.address()
          return at && typeof at === 'object' ? at.port : 0
        },
      })
      token = api.token
      server.middlewares.use('/api/local', api.handler)
      server.httpServer?.on('close', () => api.bridge.stopAll())
    },
    transformIndexHtml(_html, ctx) {
      if (ctx.server) return [{ tag: 'meta', attrs: { name: 'smart-ai-token', content: token }, injectTo: 'head' }]
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_POLICY }, injectTo: 'head-prepend' }]
    },
  }
}

export default defineConfig({
  base: './',
  // `cors: false` and 127.0.0.1 keep other websites and other computers from reading the page, and the token in it.
  server: { host: '127.0.0.1', cors: false },
  preview: { host: '127.0.0.1', cors: false },
  plugins: [react(), tailwindcss(), localBridge()],
})
