import http from 'http';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NASTY, load, sandbox } from './standIn';

const { createDevApi } = load('../electron/devServer.cjs');

let box: ReturnType<typeof sandbox>;
let api: { token: string; handler: http.RequestListener };
let server: http.Server;
let port = 0;

beforeEach(async () => {
  box = sandbox();
  api = createDevApi({
    getPort: () => port,
    cwd: box.project,
    home: box.home,
    env: box.env,
    platform: 'win32',
    fetch: async () => {
      throw new Error('no web in tests');
    },
  });
  server = http.createServer(api.handler);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as { port: number }).port;
});
afterEach(async () => {
  await new Promise((done) => server.close(done));
  box.clean();
});

function send(route: string, body: unknown, change: { method?: string; headers?: Record<string, string | undefined> } = {}) {
  const headers: Record<string, string> = {};
  const wanted: Record<string, string | undefined> = {
    Host: `localhost:${port}`,
    Origin: `http://localhost:${port}`,
    'Content-Type': 'application/json',
    'X-Smart-Ai-Token': api.token,
    ...change.headers,
  };
  for (const [k, v] of Object.entries(wanted)) if (v !== undefined) headers[k] = v;
  return new Promise<{ status: number; text: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: `/${route}`, method: change.method || 'POST', headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (t) => (text += t));
      res.on('end', () => resolve({ status: res.statusCode || 0, text, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(change.method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
  });
}
const run = (more: object = {}) => ({ runId: 'run-1', agentId: 'claude-cli', messages: [{ role: 'user', content: NASTY }], folderPath: box.project, ...more });

describe('the local address used by npm run dev', () => {
  it('answers our own page', async () => {
    const seen = box.tool('claude', "say({ type: 'result', subtype: 'success', result: 'hello' })");
    const res = await send('run-stream', run());
    expect(res.status).toBe(200);
    expect(res.text).toContain('"type":"end","ok":true,"output":"hello"');
    expect(seen().input).toBe(NASTY);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it.each([
    ['another website', { headers: { Origin: 'https://evil.example' } }, 403],
    ['a page on another port', { headers: { Origin: 'http://localhost:1' } }, 403],
    ['no origin', { headers: { Origin: undefined } }, 403],
    ['a sandboxed page', { headers: { Origin: 'null' } }, 403],
    ['another name that points at this computer', { headers: { Host: 'evil.example', Origin: 'http://evil.example' } }, 403],
    ['no token', { headers: { 'X-Smart-Ai-Token': undefined } }, 403],
    ['a wrong token', { headers: { 'X-Smart-Ai-Token': '0'.repeat(64) } }, 403],
    ['GET', { method: 'GET' }, 405],
    ['a plain form', { headers: { 'Content-Type': 'text/plain' } }, 415],
  ])('refuses %s, and starts nothing', async (_name, change, status) => {
    const seen = box.tool('claude', '');
    expect((await send('run-stream', run(), change)).status).toBe(status);
    expect(seen).toThrow();
  });

  it('refuses broken JSON, unknown requests and unknown programs', async () => {
    expect((await send('scan', '{')).status).toBe(400);
    expect((await send('constructor', {})).status).toBe(404);
    expect((await send('run-stream', run({ agentId: 'powershell' }))).text).toContain('"ok":false');
  });

  it('works only in the folders it was started with', async () => {
    const seen = box.tool('claude', "say({ type: 'result', subtype: 'success', result: 'hello' })");
    for (const folderPath of [box.home, path.join(box.project, '..'), 'project', '~']) {
      expect((await send('run-stream', run({ folderPath }))).text).toContain('"reason":"folder"');
    }
    expect(seen).toThrow();
  });

  it('never sends a saved key back', async () => {
    const saved = await send('save-key', { id: 'acct-1', provider: 'openai', value: 'sk-secret-123' });
    expect(JSON.parse(saved.text)).toEqual({ ok: true, kept: 'session' });
    const texts = [saved.text];
    for (const route of ['keys-info', 'scan', 'usage']) texts.push((await send(route, {})).text);
    for (const [route, body] of [['verify', { id: 'acct-1' }], ['models', { provider: 'openai', accountId: 'acct-1' }], ['run-stream', run({ accountId: 'acct-1' })]] as const) {
      texts.push((await send(route, body)).text);
    }
    expect(texts.join('\n')).toContain('acct-1');
    expect(texts.join('\n')).not.toContain('sk-secret-123');
  });
});
