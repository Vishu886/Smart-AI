/** Turns a command the user typed into a program and its arguments. There is no shell, so shell signs are refused. */
const path = require('path');
const { findTool, findExact } = require('./findTool.cjs');

const SHELL_SIGN = /[|&;<>`\r\n]/;

/** { words } or { error }. Quotes keep spaces together. A backslash is a normal letter, because Windows paths are full of them. */
function split(text) {
  const words = [];
  let word = null;
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && text[i + 1] === '"') word += text[++i];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word ??= '';
    } else if (/[ \t]/.test(c)) {
      if (word !== null) words.push(word);
      word = null;
    } else if (SHELL_SIGN.test(c) || (c === '$' && text[i + 1] === '(')) {
      return { error: `Only one program can be started, without a shell. Remove "${c.trim() || 'the line break'}", or put it in quotes if it belongs to the text.` };
    } else word = (word ?? '') + c;
  }
  if (quote) return { error: 'A quote is not closed' };
  if (word !== null) words.push(word);
  if (!words.length || !words[0]) return { error: 'The command is empty' };
  if (words.some((w) => w.includes('${'))) return { error: 'Variables like ${NAME} are not filled in. Write the value itself.' };
  if (/^\w+=/.test(words[0])) return { error: 'The command has to start with the program. Variables cannot be set in front of it.' };
  return { words };
}

/** { file, args, shown } to start it, or { error }. */
function readCommand(text, { env, platform }) {
  const { words, error } = split(text);
  if (error) return { error };
  const [name, ...args] = words;
  const isPath = /[\\/]/.test(name);
  if (isPath && !(path.isAbsolute(name) || (platform === 'win32' && path.win32.isAbsolute(name)))) {
    return { error: `Give the full path of ${name}, or only its name if it is in PATH` };
  }
  const found = isPath ? findExact(name, { env, platform }) : findTool(name.replace(platform === 'win32' ? /\.(?:exe|cmd|bat)$/i : /$^/, ''), { env, platform });
  if (!found) return { error: `${name} is not installed, or not in PATH`, missing: true };
  if (found.error) return { error: found.error, missing: true };
  return { file: found.file, args: [...found.args, ...args], shown: words };
}

/** For the approval window: nothing invisible, and clear where one argument ends. */
const visible = (text) => String(text).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => `\\u{${c.codePointAt(0).toString(16)}}`);
const showWords = (words) => words.map((w) => (/^[\w@%+=:,./\\-]+$/.test(w) ? w : `"${visible(w)}"`)).join(' ');

module.exports = { split, readCommand, showWords, visible };
