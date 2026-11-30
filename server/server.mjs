// Outage Planner: serves public/ and a small sync API for devices on the home network.
//   GET /api/state -> { rev, updated, device, data }
//   PUT /api/state   { baseRev, device, data } -> { rev, updated } | 409 + current state
// Devices can sync here or with the private GitHub data repo (chosen in each device's Settings).
import http from 'node:http';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 8796);
const DATA_DIR = process.env.DATA_DIR || 'data';
const SYNC_TOKEN = process.env.SYNC_TOKEN || '';
const KEEP = 30; // previous versions kept in data/history
const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const stateFile = path.join(DATA_DIR, 'state.json');
const histDir = path.join(DATA_DIR, 'history');
fs.mkdirSync(histDir, { recursive: true });

let cur = { rev: 0, updated: null, device: null, data: null };
try { cur = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
};

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store', ...CORS, ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

function saveState(next) {
  if (cur.data) fs.writeFileSync(path.join(histDir, `state-${String(cur.rev).padStart(6, '0')}.json`), JSON.stringify(cur));
  fs.writeFileSync(stateFile + '.tmp', JSON.stringify(next));
  fs.renameSync(stateFile + '.tmp', stateFile);
  const old = fs.readdirSync(histDir).sort();
  for (const f of old.slice(0, Math.max(0, old.length - KEEP))) fs.unlinkSync(path.join(histDir, f));
  cur = next;
}

async function api(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (SYNC_TOKEN && req.headers.authorization !== `Bearer ${SYNC_TOKEN}`) return send(res, 401, 'Unauthorized');
  if (req.method === 'GET') return send(res, 200, cur);
  if (req.method !== 'PUT') return send(res, 405, 'Method not allowed');
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 10e6) return send(res, 413, 'Too large');
    chunks.push(c);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(res, 400, 'Bad JSON'); }
  if (!body || typeof body.data !== 'object' || body.data === null) return send(res, 400, 'Missing data');
  if (body.baseRev !== cur.rev) return send(res, 409, cur);
  const next = { rev: cur.rev + 1, updated: new Date().toISOString(), device: String(body.device || '').slice(0, 60), data: body.data };
  saveState(next);
  send(res, 200, { rev: next.rev, updated: next.updated });
}

async function staticFile(req, res, pathname) {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(publicDir, p));
  if (!file.startsWith(publicDir)) return send(res, 403, 'Forbidden');
  try {
    const buf = await readFile(file);
    const ext = path.extname(file);
    send(res, 200, buf, {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' || p.endsWith('sw.js') ? 'no-cache' : 'max-age=3600',
    });
  } catch { send(res, 404, 'Not found'); }
}

http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://local');
    if (pathname === '/api/state') return await api(req, res);
    return await staticFile(req, res, pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, 'Server error');
  }
}).listen(PORT, () => console.log(`Outage Planner on :${PORT}${SYNC_TOKEN ? ' (sync token required)' : ''}`));
