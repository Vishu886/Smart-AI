/**
 * API keys. They live in the main process only: the page can save, use and remove a key, never read one back.
 *
 * On disk they are encrypted with the key store of the operating system. If that is not available, a key is kept in
 * memory until the app closes and nothing is written.
 */
const { readJson, writeJson } = require('./files.cjs');

/** `safeStorage` from Electron, in one shape for both its newer async calls and its older ones. */
function electronCrypto(safeStorage, platform = process.platform) {
  return {
    async available() {
      try {
        // On Linux without a key store Electron "encrypts" with a password that anybody can look up.
        if (platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text') return false;
        return safeStorage.isAsyncEncryptionAvailable ? await safeStorage.isAsyncEncryptionAvailable() : safeStorage.isEncryptionAvailable();
      } catch {
        return false;
      }
    },
    encrypt: async (text) => (safeStorage.encryptStringAsync ? await safeStorage.encryptStringAsync(text) : safeStorage.encryptString(text)).toString('base64'),
    async decrypt(text) {
      const bytes = Buffer.from(text, 'base64');
      if (!safeStorage.decryptStringAsync) return safeStorage.decryptString(bytes);
      const res = await safeStorage.decryptStringAsync(bytes);
      return typeof res === 'string' ? res : res.result;
    },
  };
}

function createKeyStore({ file = null, crypto = null } = {}) {
  const session = new Map();
  const load = () => (file && readJson(file, null)?.keys) || {};
  const canSave = async () => Boolean(file && crypto && (await crypto.available()));

  const store = {
    canSave,
    async set({ id, provider, value }) {
      if (!(await canSave())) {
        session.set(id, { provider, value });
        return { ok: true, kept: 'session' };
      }
      const keys = load();
      keys[id] = { provider, data: await crypto.encrypt(value) };
      writeJson(file, { version: 1, keys });
      // Read it back before saying it is safe: old plain copies are erased on the strength of this answer.
      const again = load()[id];
      if (!again || (await crypto.decrypt(again.data)) !== value) return { ok: false, error: 'The key could not be read back after saving' };
      session.delete(id);
      return { ok: true, kept: 'encrypted' };
    },
    /** For the main process only. Never send what this returns to the page. */
    async get(id) {
      if (session.has(id)) return session.get(id);
      const saved = load()[id];
      if (!saved || !crypto) return null;
      try {
        return { provider: saved.provider, value: await crypto.decrypt(saved.data) };
      } catch {
        return null; // another user account or computer: the key has to be entered again
      }
    },
    list() {
      return [
        ...Object.entries(load()).map(([id, k]) => ({ id, provider: k.provider, kept: 'encrypted' })),
        ...[...session].map(([id, k]) => ({ id, provider: k.provider, kept: 'session' })),
      ];
    },
    remove(id) {
      session.delete(id);
      const keys = load();
      if (keys[id]) {
        delete keys[id];
        writeJson(file, { version: 1, keys });
      }
      return { ok: true };
    },
  };
  return store;
}

/** A copy without anything that is a key, however deep it is hidden. */
function withoutKeys(value) {
  if (Array.isArray(value)) return value.map(withoutKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([k]) => !/^(?:api_?key|openAiKey|secret|password)$/i.test(k)).map(([k, v]) => [k, withoutKeys(v)]));
}

const providerOfAccount = (id = '') => (/claude/.test(id) ? 'anthropic' : /gemini|agy/.test(id) ? 'gemini' : 'openai');

/** Version 1 wrote keys into the state file as plain text. Move them, and clean the file only when that worked. */
async function cleanOldStateFile(stateFile, store) {
  const old = readJson(stateFile);
  const withKeys = Array.isArray(old?.accounts) ? old.accounts.filter((a) => a && a.apiKey) : [];
  if (!withKeys.length) return { moved: 0, left: 0 };
  if (!(await store.canSave())) return { moved: 0, left: withKeys.length };
  for (const a of withKeys) {
    const res = await store.set({ id: String(a.id), provider: providerOfAccount(a.providerId), value: String(a.apiKey) });
    if (!res.ok || res.kept !== 'encrypted') return { moved: 0, left: withKeys.length };
  }
  writeJson(stateFile, withoutKeys(old));
  return { moved: withKeys.length, left: 0 };
}

module.exports = { createKeyStore, electronCrypto, withoutKeys, cleanOldStateFile, providerOfAccount };
