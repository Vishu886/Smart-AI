/** Which programs and servers the user has allowed. Anything that changes about one of them makes it a new question. */
const crypto = require('crypto');
const { readJson, writeJson } = require('./files.cjs');

const MAX = 500;

/**
 * ask({ title, text, detail }) answers 'always', 'once' or false. Without it (npm run dev has no window of its own) the
 * page shows the question: `need` then gives back { ask }, and `answer` takes the reply for that one question.
 */
function createApprovals({ file = null, ask = null } = {}) {
  const always = new Set(((file && readJson(file, null)?.allowed) || []).filter((h) => typeof h === 'string'));
  const once = new Set();
  const open = new Map();
  const keep = (hash, reply) => {
    if (reply === 'once') once.add(hash);
    if (reply !== 'always') return;
    always.add(hash);
    if (file) writeJson(file, { version: 1, allowed: [...always].slice(-MAX) });
  };

  return {
    hashOf: (what) => crypto.createHash('sha256').update(JSON.stringify(what)).digest('hex'),
    /** null when it may go ahead, otherwise { refused } or { ask }. `what` is everything the decision is about. */
    async need(what, question) {
      const hash = this.hashOf(what);
      if (always.has(hash) || once.delete(hash)) return null;
      if (!ask) {
        open.set(hash, true);
        if (open.size > 50) open.delete(open.keys().next().value);
        return { ask: { id: hash, ...question } };
      }
      const reply = await ask(question);
      if (reply !== 'always' && reply !== 'once') return { refused: true };
      keep(hash, reply);
      once.delete(hash);
      return null;
    },
    answer({ id, reply }) {
      if (ask || !open.delete(id)) return { ok: false, error: 'This question is not open' };
      keep(id, reply);
      return { ok: true };
    },
  };
}

module.exports = { createApprovals };
