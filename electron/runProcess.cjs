/** Starts one program without a shell, gives it its input through stdin, and always says how it ended. */
const path = require('path');
const { spawn } = require('child_process');

const MAX_KEPT = 8 * 1024 * 1024;

/** These tools start programs of their own, so stopping means stopping the whole family. */
function killTree(child, platform = process.platform) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (platform === 'win32') {
    const taskkill = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
    spawn(taskkill, ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => child.kill());
    return;
  }
  const send = (signal) => {
    try {
      process.kill(-child.pid, signal);
    } catch {
      // already gone
    }
  };
  send('SIGTERM');
  setTimeout(() => send('SIGKILL'), 3000).unref();
}

function startProcess({ file, args = [], cwd, env = process.env, input = '', keepOpen = false, timeoutMs = 600000, onLine }) {
  let child;
  let ended = null; // 'timeout' | 'stopped'
  const result = new Promise((resolve) => {
    const out = { code: null, stdout: '', stderr: '', cut: false };
    try {
      child = spawn(file, args, {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        detached: process.platform !== 'win32',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ ...out, ended: 'error', error: err.message });
      return;
    }
    const timer = setTimeout(() => {
      ended ||= 'timeout';
      killTree(child);
    }, timeoutMs);

    const keep = (name, text) => {
      if (out[name].length < MAX_KEPT) out[name] += text;
      else out.cut = true;
    };
    let rest = '';
    // setEncoding keeps letters whole that arrive split over two chunks.
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (text) => {
      keep('stdout', text);
      if (!onLine) return;
      const lines = (rest + text).split(/\r?\n/);
      rest = lines.pop();
      lines.forEach((l) => l.trim() && onLine(l));
    });
    child.stderr.on('data', (text) => keep('stderr', text));
    child.stdin.on('error', () => {}); // the program may end without reading everything
    if (!keepOpen) child.stdin.end(input, 'utf8');

    let finished = false;
    const finish = (extra) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (onLine && rest.trim()) onLine(rest);
      resolve({ ...out, ended: ended || 'exit', ...extra });
    };
    child.on('error', (err) => finish({ ended: 'error', error: err.message }));
    child.on('close', (code, signal) => finish({ code, signal }));
  });
  return {
    result,
    /** Only with keepOpen, for a program that is talked to */
    write: (text) => child?.stdin.writable && child.stdin.write(text, 'utf8'),
    stop() {
      ended ||= 'stopped';
      if (child) killTree(child);
    },
  };
}

module.exports = { startProcess };
