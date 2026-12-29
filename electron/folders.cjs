/** The folders the AI tools may work in: only those the user picked in the app's own folder window. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readJson, writeJson } = require('./files.cjs');

function realFolder(value, home = os.homedir()) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const full = /^~(?=$|[\\/])/.test(value) ? path.join(home, value.slice(1)) : value;
  if (!path.isAbsolute(full)) return null;
  try {
    const real = fs.realpathSync(full);
    return fs.statSync(real).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

function createFolderStore({ file = null, allowed = [], home = os.homedir(), scratch }) {
  let list = [...allowed.map((p) => ({ path: p })), ...((file && readJson(file, null)?.folders) || [])]
    .map((f) => ({ ...f, path: realFolder(f?.path, home) }))
    .filter((f) => f.path);
  const save = () => file && writeJson(file, { version: 1, folders: list });
  const entryFor = (real) =>
    list.find((f) => {
      const rel = path.relative(f.path, real);
      return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
    });

  return {
    list: () => list.map((f) => f.path),
    /** Call this only with a path that came from the system's own folder window. */
    approve(value) {
      const real = realFolder(value, home);
      if (!real) return null;
      if (!list.some((f) => f.path === real)) {
        list = [{ path: real }, ...list];
        save();
      }
      return real;
    },
    /** { path } to work in, or { error }. Without a folder the tools get an empty one of their own. */
    use(value) {
      if (value === undefined || value === null || value === '') {
        fs.mkdirSync(scratch, { recursive: true });
        return { path: fs.realpathSync(scratch), scratch: true };
      }
      const real = realFolder(value, home);
      if (!real) return { error: `The folder "${value}" was not found. Choose it again.` };
      if (!entryFor(real)) return { error: `"${value}" has not been allowed yet. Choose the folder once to allow it.` };
      return { path: real };
    },
    geminiTrust: (real) => list.find((f) => f.path === real)?.geminiTrust,
    setGeminiTrust(real, yes) {
      const own = list.find((f) => f.path === real);
      if (own) own.geminiTrust = Boolean(yes);
      else list.push({ path: real, geminiTrust: Boolean(yes) });
      save();
    },
  };
}

module.exports = { createFolderStore, realFolder };
