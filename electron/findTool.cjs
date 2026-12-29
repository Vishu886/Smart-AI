/**
 * Finds a command line tool and says how to start it WITHOUT a shell.
 *
 * On Windows, tools installed with npm are .cmd files. Starting those needs cmd.exe, and cmd.exe would read the
 * characters & | % ^ in a prompt as commands. So we read the .cmd file, find the real program it points at, and
 * start that instead. If that is not possible the tool is reported as unusable; there is no fallback to a shell.
 */
const path = require('path');
const fs = require('fs');

const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

function pathFolders(env, platform) {
  const windows = platform === 'win32';
  const name = Object.keys(env).find((k) => (windows ? k.toLowerCase() === 'path' : k === 'PATH'));
  const raw = (name && env[name]) || '';
  return raw
    .split(windows ? ';' : ':')
    .map((d) => d.trim().replace(/^"(.*)"$/, '$1'))
    // A relative entry would mean "whatever folder we are in", which may be a project from the internet.
    .filter((d) => d && (path.isAbsolute(d) || path.win32.isAbsolute(d)) && !d.startsWith('.'));
}

function findNode(env, platform, nextTo) {
  const file = platform === 'win32' ? 'node.exe' : 'node';
  const folders = [nextTo, ...pathFolders(env, platform)].filter(Boolean);
  return folders.map((d) => path.join(d, file)).find(isFile) || null;
}

/** What an npm .cmd file really starts: "%dp0%\node_modules\...\cli.js" or an .exe. */
function readShim(shim) {
  let text;
  try {
    text = fs.readFileSync(shim, 'utf8');
  } catch {
    return null;
  }
  if (text.length > 20000) return null;
  const targets = [...text.matchAll(/"%(?:~dp0|dp0%)[\\/]*([^"%]+\.(?:c?js|mjs|exe))"/gi)]
    .map((m) => m[1])
    .filter((t) => !/^node\.exe$/i.test(t));
  const unique = [...new Set(targets)];
  if (unique.length !== 1) return null;
  const file = path.join(path.dirname(shim), ...unique[0].split(/[\\/]+/));
  return isFile(file) ? file : null;
}

/** { file, args, shown } to start the tool, { error } if it is there but cannot be started safely, or null. */
function findTool(name, { env = process.env, platform = process.platform } = {}) {
  let problem = null;
  for (const folder of pathFolders(env, platform)) {
    if (platform !== 'win32') {
      const file = path.join(folder, name);
      try {
        fs.accessSync(file, fs.constants.X_OK);
        if (isFile(file)) return { file, args: [], shown: file };
      } catch {
        // not here
      }
      continue;
    }
    const exe = path.join(folder, `${name}.exe`);
    if (isFile(exe)) return { file: exe, args: [], shown: exe };
    for (const ext of ['.cmd', '.bat']) {
      const shim = path.join(folder, name + ext);
      if (!isFile(shim)) continue;
      const target = readShim(shim);
      if (!target) {
        problem ||= { error: `Found ${shim}, but could not work out which program it starts. Reinstall ${name} and try again.` };
        continue;
      }
      if (/\.exe$/i.test(target)) return { file: target, args: [], shown: shim };
      const node = findNode(env, platform, folder);
      if (node) return { file: node, args: [target], shown: shim };
      problem ||= { error: `${name} needs Node.js, and node.exe was not found.` };
    }
  }
  return problem;
}

module.exports = { findTool, readShim, findNode, pathFolders };
