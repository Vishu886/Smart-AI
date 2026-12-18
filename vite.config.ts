import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createRequire } from 'module'
import type { IncomingMessage, ServerResponse } from 'http'

const require = createRequire(import.meta.url)

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = ''
    req.on('data', (chunk) => { raw += chunk })
    req.on('end', () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {})
      } catch {
        resolve({})
      }
    })
  })
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

function localBridgePlugin(): Plugin {
  const bridgePath = require.resolve('./electron/localBridge.cjs')
  delete require.cache[bridgePath]
  const bridge = require(bridgePath)
  const attachMiddleware = (middlewares: { use: (route: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void }) => {
    middlewares.use('/api/local/scan', async (_req, res) => {
      sendJson(res, 200, await bridge.scanLocalEnv())
    })
    middlewares.use('/api/local/usage', async (_req, res) => {
      sendJson(res, 200, await bridge.getLiveUsage())
    })
    middlewares.use('/api/local/run', async (req, res) => {
      const body = await readBody(req)
      sendJson(res, 200, await bridge.runAgentPrompt(body))
    })
    middlewares.use('/api/local/run-stream', async (req, res) => {
      const body = await readBody(req)
      res.statusCode = 200
      res.setHeader('Content-Type', 'text/event-stream')
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Connection', 'keep-alive')
      await bridge.runAgentPromptStream(body, (evt: unknown) => {
        res.write(`data: ${JSON.stringify(evt)}\n\n`)
      })
      res.end()
    })
    middlewares.use('/api/local/login', async (req, res) => {
      const body = await readBody(req)
      sendJson(res, 200, await bridge.triggerCliLogin(String(body.providerId || ''), null, Boolean(body.forceNew)))
    })
    middlewares.use('/api/local/verify', async (req, res) => {
      const body = await readBody(req)
      sendJson(res, 200, await bridge.verifyApiKey(body))
    })
    middlewares.use('/api/local/ollama', async (req, res) => {
      const body = await readBody(req)
      sendJson(res, 200, await bridge.testOllama(String(body.url || '')))
    })
    middlewares.use('/api/local/save-handover', async (req, res) => {
      const body = await readBody(req)
      sendJson(res, 200, bridge.saveHandoverFile(body))
    })
  }

  return {
    name: 'smart-ai-local-bridge',
    configureServer(server) {
      attachMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), localBridgePlugin()],
})
