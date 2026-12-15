// Connects the Command Center handler to Node's HTTP server (Fly, local dev) and to Vercel's serverless functions.
import { createHandler } from './handler.mjs';
import { productionStoreFromEnv } from './loginTable.mjs';

const PREFIX = '/api/command';
const MAX_BODY = 16 * 1024;
const MAX_STATS_BODY = 1_000_000; // a statistics export uploaded by the administrator
const MAX_IMAGE_BODY = 1_000_000; // a picture: a franchise team's logo, a new player's picture in the Trade Window

function readBody(req, max = MAX_BODY) {
  // Vercel has usually parsed a JSON body already
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve(null);
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

// the platform's own header first (Fly and Vercel set these themselves); a client-supplied X-Forwarded-For is only a last resort
const clientIp = (req) =>
  req.headers['fly-client-ip'] || req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || (req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';

/** (req, res) => Promise — answers requests under /api/command; the caller decides which requests reach it. */
/** `afterWrite()` (optional) is called after every request that changed something (not for signing in or out), e.g. to refresh the mirror sheet. */
export function commandCenterRequestListener({ store = productionStoreFromEnv(), env = process.env, afterWrite } = {}) {
  const handle = createHandler({ store, env });
  return async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    // On Vercel a rewrite sends /api/command/<anything> to /api/command-center?p=<anything>, so multi-segment routes always reach us
    const routed = url.pathname === '/api/command-center' ? url.searchParams.get('p') : null;
    const path = routed !== null ? `/${routed}` : url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : url.pathname;
    let body = null;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      try {
        body = await readBody(req, path.startsWith('/admin/series-stats/') ? MAX_STATS_BODY : /\/trade\/sign\/?$|\/franchise\/[^/]+\/teams\/\d+\/?$/.test(path) ? MAX_IMAGE_BODY : MAX_BODY);
      } catch {
        res.writeHead(400, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ error: { code: 'bad_request', message: 'Invalid request.' } }));
      }
    }
    const out = await handle({
      method: req.method ?? 'GET',
      path: path.split('/').filter(Boolean).map(decodeURIComponent),
      headers: req.headers,
      body,
      query: Object.fromEntries([...url.searchParams].filter(([k]) => k !== 'p')),
      ip: clientIp(req),
    });
    res.writeHead(out.status, out.headers);
    res.end(JSON.stringify(out.body));
    if (afterWrite && req.method !== 'GET' && req.method !== 'HEAD' && out.status < 400 && !/^\/(login|logout)\/?$/.test(path)) {
      try {
        afterWrite();
      } catch {
        /* a failed refresh never affects the request */
      }
    }
  };
}
