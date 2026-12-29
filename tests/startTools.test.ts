import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NASTY, load, sandbox } from './standIn';

const { findTool } = load('../electron/findTool.cjs');
const { startProcess } = load('../electron/runProcess.cjs');

let box: ReturnType<typeof sandbox>;
beforeEach(() => {
  box = sandbox();
});
afterEach(() => box.clean());

const find = (name: string, env = box.env) => findTool(name, { env, platform: 'win32' });

describe('starting a tool that npm installed as a .cmd file', () => {
  it('hands over a prompt with special characters byte for byte', async () => {
    const seen = box.tool('claude', 'say({ ok: true })');
    const tool = find('claude');
    expect(tool.file).toMatch(/node\.exe$/);
    for (const prompt of [NASTY, NASTY.repeat(1000)]) {
      const out = await startProcess({ file: tool.file, args: [...tool.args, NASTY], cwd: box.project, env: box.env, input: prompt }).result;
      expect(out).toMatchObject({ ended: 'exit', code: 0 });
      expect(Buffer.from(seen().input).equals(Buffer.from(prompt))).toBe(true);
      expect(seen().args).toEqual([NASTY]);
    }
    expect(fs.readdirSync(box.project)).toEqual([]);
  });

  it('prefers a real .exe', () => {
    box.tool('codex', '');
    fs.writeFileSync(path.join(box.bin, 'codex.exe'), '');
    expect(find('codex').file).toBe(path.join(box.bin, 'codex.exe'));
  });

  it('follows a .cmd file that starts an .exe', () => {
    fs.mkdirSync(path.join(box.bin, 'node_modules', 'x'), { recursive: true });
    const exe = path.join(box.bin, 'node_modules', 'x', 'claude.exe');
    fs.writeFileSync(exe, '');
    fs.writeFileSync(path.join(box.bin, 'claude.cmd'), '@"%~dp0\\node_modules\\x\\claude.exe" %*\r\n');
    expect(find('claude')).toMatchObject({ file: exe, args: [] });
  });

  it('refuses a .cmd file it cannot read instead of using a shell', () => {
    fs.writeFileSync(path.join(box.bin, 'agy.cmd'), '@echo off\r\nstart something %*\r\n');
    expect(find('agy').file).toBeUndefined();
    expect(find('agy').error).toContain('agy');
  });

  it('never looks in the current folder or in relative PATH entries', () => {
    box.tool('gemini', '');
    const before = process.cwd();
    process.chdir(box.bin); // so that each of these entries would really lead to the tool
    try {
      expect(find('gemini', { PATH: `.;..\\npm;../npm;;${box.env.PATH.split(';')[1]}` })).toBeNull();
      expect(find('gemini', {})).toBeNull();
    } finally {
      process.chdir(before);
    }
  });
});

describe('ending a program', () => {
  it('stops it after the time limit, together with what it started', async () => {
    const mark = path.join(box.root, 'child');
    box.tool(
      'slow',
      `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(`setInterval(() => require('fs').writeFileSync(${JSON.stringify(mark)}, String(Date.now())), 50)`)}], { stdio: 'ignore' });
setInterval(() => {}, 1000);`
    );
    const tool = find('slow');
    const out = await startProcess({ file: tool.file, args: tool.args, cwd: box.project, env: box.env, timeoutMs: 1500 }).result;
    expect(out.ended).toBe('timeout');
    await new Promise((r) => setTimeout(r, 400));
    const last = fs.readFileSync(mark, 'utf8');
    await new Promise((r) => setTimeout(r, 400));
    expect(fs.readFileSync(mark, 'utf8')).toBe(last);
  });

  it('says so when the program cannot be started', async () => {
    const out = await startProcess({ file: path.join(box.root, 'nothing'), cwd: box.project }).result;
    expect(out.ended).toBe('error');
  });
});
