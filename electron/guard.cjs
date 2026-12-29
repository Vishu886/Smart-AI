/**
 * The door in front of /api/local while `npm run dev` runs. Any website you have open can send requests to this
 * computer, so a request is only let in when it comes from our own page and carries the token of this start.
 */
const crypto = require('crypto');

const MAX_BODY = 20 * 1024 * 1024;
const same = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

/** null when the request is fine, otherwise [status, reason]. */
function refuse(req, { token, port }) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!hosts.includes(req.headers.host)) return [403, 'wrong host'];
  if (req.headers.origin !== `http://${req.headers.host}`) return [403, 'wrong origin'];
  if (req.method !== 'POST') return [405, 'POST only'];
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '')) return [415, 'JSON only'];
  if (!token || !same(req.headers['x-smart-ai-token'] || '', token)) return [403, 'wrong token'];
  return null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY) parts.push(chunk);
    });
    req.on('error', reject);
    req.on('end', () => {
      if (size > MAX_BODY) return reject(Object.assign(new Error('too large'), { status: 413 }));
      try {
        const data = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
        resolve(data);
      } catch {
        reject(Object.assign(new Error('not valid JSON'), { status: 400 }));
      }
    });
  });
}

/** routes: { name: async (body) => answer }, plus `run-stream` which gets (body, send, onClose). */
function createHandler({ token, getPort, routes }) {
  return async (req, res) => {
    const answer = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(data));
    };
    const no = refuse(req, { token, port: getPort() });
    if (no) return answer(no[0], { ok: false, error: no[1] });
    const name = String(req.url || '').split('?')[0].replace(/^\/+|\/+$/g, '');
    const route = Object.prototype.hasOwnProperty.call(routes, name) ? routes[name] : null;
    if (!route) return answer(404, { ok: false, error: 'unknown request' });
    try {
      const body = await readBody(req);
      if (name !== 'run-stream') return answer(200, await route(body));
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-store');
      let done = false;
      await route(body, (evt) => res.write(`data: ${JSON.stringify(evt)}\n\n`), (stop) => res.on('close', () => done || stop()));
      done = true;
      res.end();
    } catch (err) {
      if (res.headersSent) return res.end();
      answer(err.status || (err.invalid ? 400 : 500), { ok: false, error: err.message });
    }
  };
}

module.exports = { refuse, createHandler };
