/**
 * The saved chats, tasks and settings: one file with a version, never with keys in it.
 *
 * Version 1.4.0 wrote smart-ai-state.json. Only its name for the user was ever kept up to date, so nothing else is
 * read from it. The new state has its own file, because the old one may still hold keys that wait to be moved.
 */
const fs = require('fs');
const { readJson, writeJson } = require('./files.cjs');
const { withoutKeys } = require('./keys.cjs');

const VERSION = 2;

function createStateStore({ file, oldFile, now = Date.now }) {
  let locked = null;
  return {
    load() {
      if (!fs.existsSync(file)) return { state: null, oldUserName: readJson(oldFile)?.userName };
      // A file that cannot be opened now, because another program holds it, is not damaged. This throws, and the page can try again.
      const text = fs.readFileSync(file, 'utf8');
      let state = null;
      try {
        state = JSON.parse(text);
      } catch {
        // Set aside below
      }
      if (!state || typeof state !== 'object' || !Number.isInteger(state.version)) {
        // Never write over something that could not be read.
        const aside = `${file}.${now()}.damaged`;
        fs.renameSync(file, aside);
        return { state: null, problem: `The saved chats could not be read. They were set aside as ${aside}` };
      }
      if (state.version > VERSION) {
        locked = 'The saved chats belong to a newer version of Smart AI. Nothing is saved until you update.';
        return { state: null, problem: locked, locked: true };
      }
      return { state };
    },
    save(state) {
      if (locked) return { ok: false, error: locked };
      if (state.version !== VERSION) return { ok: false, error: 'This is not a state this version can save' };
      writeJson(file, withoutKeys(state));
      return { ok: true };
    },
  };
}

module.exports = { createStateStore, VERSION };
