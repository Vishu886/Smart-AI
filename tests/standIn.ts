/**
 * Stand-in AI tools. No test may ever start a real one or read the real home folder: that would use up somebody's
 * limits. The tools are laid out the way npm does it on Windows, so the same tests run on Windows and Linux.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';

export const load = createRequire(import.meta.url);

// The form npm itself writes (cmd-shim).
const cmdShim = (js: string) =>
  [
    '@ECHO off', 'GOTO start', ':find_dp0', 'SET dp0=%~dp0', 'EXIT /b', ':start', 'SETLOCAL', 'CALL :find_dp0', '',
    'IF EXIST "%dp0%\\node.exe" (', '  SET "_prog=%dp0%\\node.exe"', ') ELSE (', '  SET "_prog=node"', '  SET PATHEXT=%PATHEXT:;.JS;=;%', ')', '',
    `endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\${js.replace(/\//g, '\\')}" %*`, '',
  ].join('\r\n');

export function sandbox() {
  // A space and an ampersand in the folder name, as in "C:\Users\A & B".
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'smart ai & test-')));
  const dir = (name: string) => {
    const full = path.join(root, name);
    fs.mkdirSync(full, { recursive: true });
    return full;
  };
  const home = dir('home');
  const bin = dir('npm');
  const nodeDir = dir('node');
  const nodeExe = path.join(nodeDir, 'node.exe');
  if (process.platform === 'win32') fs.copyFileSync(process.execPath, nodeExe);
  else fs.symlinkSync(process.execPath, nodeExe);

  return {
    root,
    home,
    bin,
    project: dir('project'),
    dir,
    env: {
      PATH: `${bin};${nodeDir}`,
      HOME: home,
      USERPROFILE: home,
      ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
    } as Record<string, string>,
    /** `code` may use `input` (all of stdin), `args` and `say(object)`. What it got is saved in <name>.seen.json. */
    tool(name: string, code: string) {
      const js = path.join(bin, 'node_modules', name, 'cli.cjs');
      fs.mkdirSync(path.dirname(js), { recursive: true });
      const seen = path.join(root, `${name}.seen.json`);
      fs.writeFileSync(
        js,
        `const fs = require('fs');
const input = fs.readFileSync(0).toString('utf8');
const args = process.argv.slice(2);
fs.writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ input, args, cwd: process.cwd(), trust: process.env.GEMINI_CLI_TRUST_WORKSPACE }));
const say = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
${code}
`
      );
      fs.writeFileSync(path.join(bin, `${name}.cmd`), cmdShim(`${name}/cli.cjs`));
      return () => JSON.parse(fs.readFileSync(seen, 'utf8')) as { input: string; args: string[]; cwd: string; trust?: string };
    },
    clean: () => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }),
  };
}

/** Anything a shell would trip over. */
export const NASTY =
  '--version "double" \'single\' `back` $HOME $(id) %PATH% !x! & echo hacked | more < in > out ^ ; \\ \\"\nsecond line\r\nthird\ttab ünïcödé 日本語 🚀 "%dp0%"';
