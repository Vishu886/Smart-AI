/** What `npm run dev` offers the page in place of the desktop app. Used by vite.config.ts. */
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const { createBridge } = require('./localBridge.cjs');
const { createFolderStore } = require('./folders.cjs');
const { createKeyStore } = require('./keys.cjs');
const { createHandler } = require('./guard.cjs');
const { createApprovals } = require('./approvals.cjs');
const validate = require('./validate.cjs');

/**
 * A browser cannot tell us the full path of a folder, so in this mode the allowed folders are the one `npm run dev`
 * was started in, plus those in SMART_AI_FOLDERS (separated like PATH). Keys are only kept until the server stops.
 */
function createDevApi({ getPort, cwd = process.cwd(), env = process.env, ...rest }) {
  const token = crypto.randomBytes(32).toString('hex');
  const allowed = [cwd, ...String(env.SMART_AI_FOLDERS || '').split(path.delimiter)].filter(Boolean);
  const keys = createKeyStore();
  const folders = createFolderStore({ allowed, scratch: path.join(os.tmpdir(), `smart-ai-dev-${process.pid}`) });
  // There is no window of our own here, so the page shows the question. What was allowed counts until the server stops.
  const approvals = createApprovals();
  const bridge = createBridge({ approvals, env, folders, keys, askGeminiTrust: async () => env.SMART_AI_TRUST_GEMINI === '1' || undefined, ...rest });
  const handler = createHandler({
    token,
    getPort,
    routes: {
      scan: () => bridge.scanLocalEnv(),
      usage: () => bridge.getLiveUsage(),
      'keys-info': async () => ({ canSave: false, keys: keys.list(), oldKeysLeft: 0 }),
      'save-key': (body) => keys.set(validate.saveKey(body)),
      'remove-key': async (body) => keys.remove(validate.removeKey(body)),
      verify: (body) => bridge.verifyApiKey(body),
      models: (body) => bridge.modelsFor(body),
      ollama: (body) => bridge.testOllama(validate.ollama(body)),
      login: (body) => bridge.triggerCliLogin(body),
      stop: async (body) => bridge.stopRun(body),
      'check-server': (body) => bridge.checkServer(body),
      'run-command': (body) => bridge.runCommand(body),
      'can-run': async (body) => bridge.canRun(body),
      approve: async (body) => approvals.answer(validate.answer(body)),
      'save-handover': async (body) => bridge.saveHandoverFile(body),
      'run-stream': async (body, send, onClose) => {
        onClose(() => bridge.stopRun({ runId: body.runId }));
        const res = await bridge.runAgentPromptStream(body, send);
        send({ type: 'end', ...res });
      },
    },
  });
  return { token, handler, bridge };
}

module.exports = { createDevApi };
