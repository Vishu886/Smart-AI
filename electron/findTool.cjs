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
  // npm's own npm.cmd and npx.cmd are written by hand and keep their program in a variable.
  const own = text.match(/"NP[MX]_CLI_JS=%~dp0[\\/]*(node_modules[\\/]npm[\\/]bin[\\/]np[mx]-cli\.js)"/i);
  const unique = own ? [own[1]] : [...new Set(targets)];
  if (unique.length !== 1) return null;
  const file = path.join(path.dirname(shim), ...unique[0].split(/[\\/]+/));
  return isFile(file) ? file : null;
}

/** How to start one .exe, .cmd or .bat, or null / { error }. */
function windowsProgram(file, env, platform, name) {
  if (!isFile(file)) return null;
  if (!/\.(?:cmd|bat)$/i.test(file)) return { file, args: [], shown: file };
  const target = readShim(file);
  if (!target) return { error: `Found ${file}, but could not work out which program it starts. Reinstall ${name} and try again.` };
  if (/\.exe$/i.test(target)) return { file: target, args: [], shown: file };
  const node = findNode(env, platform, path.dirname(file));
  return node ? { file: node, args: [target], shown: file } : { error: `${name} needs Node.js, and node.exe was not found.` };
}

/** The same for a full path. */
function findExact(file, { env = process.env, platform = process.platform } = {}) {
  if (platform === 'win32') return /\.(?:exe|cmd|bat)$/i.test(file) ? windowsProgram(file, env, platform, path.basename(file)) : windowsProgram(`${file}.exe`, env, platform, file);
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return isFile(file) ? { file, args: [], shown: file } : null;
  } catch {
    return null;
  }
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
    for (const ext of ['.exe', '.cmd', '.bat']) {
      const found = windowsProgram(path.join(folder, name + ext), env, platform, name);
      if (found?.file) return found;
      problem ||= found;
    }
  }
  return problem;
}

module.exports = { findTool, findExact, readShim, findNode, pathFolders };
