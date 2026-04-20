/**
 * ══════════════════════════════════════════════════════════════
 *  server.js — IPL Command Center Dev Server
 *  ─────────────────────────────────────────────────────────
 *  Serves index.html + static files at http://localhost:3000
 *  Proxies RapidAPI cricket calls through /api/* routes so the
 *  browser never has to deal with CORS headers.
 *
 *  Usage:
 *    node server.js
 *    Then open: http://localhost:3000
 *
 *  Requirements: Node ≥ 18 (uses built-in http + https)
 *  No npm install needed — zero dependencies.
 * ══════════════════════════════════════════════════════════════
 */

'use strict';

const http  = require('http');
const https = require('https');
const url   = require('url');
const fs    = require('fs');
const path  = require('path');

// ── CONFIG ───────────────────────────────────────────────────
const PORT         = 3000;
const ROOT         = __dirname;            // project root
const RAPID_HOST   = 'cricket-api-free-data.p.rapidapi.com';
const RAPID_KEY    = process.env.RAPIDAPI_KEY
                  || '7a0750c129mshc69de3e423cd969p1c80b0jsn0a334365cd03';

// ── MIME TYPES ───────────────────────────────────────────────
const MIME = {
  '.html' : 'text/html; charset=utf-8',
  '.css'  : 'text/css',
  '.js'   : 'application/javascript',
  '.json' : 'application/json',
  '.png'  : 'image/png',
  '.jpg'  : 'image/jpeg',
  '.svg'  : 'image/svg+xml',
  '.ico'  : 'image/x-icon',
  '.webp' : 'image/webp',
  '.woff2': 'font/woff2',
  '.woff' : 'font/woff',
};

// ── CORS HEADERS (for local use) ─────────────────────────────
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// ── RapidAPI PROXY ───────────────────────────────────────────
// /api/<endpoint>  →  https://RAPID_HOST/<endpoint>
function proxyRapidApi(endpoint, res) {
  const options = {
    hostname: RAPID_HOST,
    port    : 443,
    path    : `/${endpoint}`,
    method  : 'GET',
    headers : {
      'x-rapidapi-key' : RAPID_KEY,
      'x-rapidapi-host': RAPID_HOST,
      'Content-Type'   : 'application/json',
    },
  };

  console.log(`[proxy] → https://${RAPID_HOST}/${endpoint}`);

  const proxyReq = https.request(options, proxyRes => {
    let body = '';
    proxyRes.on('data', chunk => body += chunk);
    proxyRes.on('end', () => {
      cors(res);
      res.writeHead(proxyRes.statusCode, { 'Content-Type': 'application/json' });
      res.end(body);
      console.log(`[proxy] ← ${proxyRes.statusCode} (${body.length} bytes)`);
    });
  });

  proxyReq.on('error', err => {
    console.error('[proxy] error:', err.message);
    cors(res);
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: err.message }));
  });

  proxyReq.end();
}

// ── STATIC FILE SERVER ───────────────────────────────────────
function serveFile(filePath, res) {
  const ext  = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
}

// ── REQUEST HANDLER ──────────────────────────────────────────
const server = http.createServer((req, res) => {
  // Preflight
  if (req.method === 'OPTIONS') {
    cors(res); res.writeHead(204); res.end(); return;
  }

  const parsed   = url.parse(req.url);
  const pathname = decodeURIComponent(parsed.pathname);

  // ── /api/<cricket-endpoint> → RapidAPI proxy
  if (pathname.startsWith('/api/')) {
    const endpoint = pathname.slice(5);   // remove '/api/'
    proxyRapidApi(endpoint, res);
    return;
  }

  // ── Static files
  let filePath = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);

  // Security: prevent directory traversal
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  // If path is a directory, serve index.html from it
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  serveFile(filePath, res);
});

// ── START ────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log('\n' +
    '╔═══════════════════════════════════════════════════════╗\n' +
    '║   🏏  IPL Command Center — Dev Server                  ║\n' +
    '╠═══════════════════════════════════════════════════════╣\n' +
   `║   Local:  http://localhost:${PORT}                        ║\n` +
    '║   Mode:   Static files + RapidAPI proxy               ║\n' +
    '║                                                       ║\n' +
    '║   Live cricket data:  /api/cricket-matches-live       ║\n' +
    '║   Upcoming matches:   /api/cricket-matches-upcoming   ║\n' +
    '║   Recent matches:     /api/cricket-matches-recent     ║\n' +
    '║   Scorecard:          /api/cricket-match-scorecard    ║\n' +
    '║   Players by team:    /api/cricket-players?teamid=N   ║\n' +
    '╠═══════════════════════════════════════════════════════╣\n' +
    '║   Press Ctrl+C to stop                               ║\n' +
    '╚═══════════════════════════════════════════════════════╝\n'
  );
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n⚠️  Port ${PORT} is already in use.`);
    console.error(`   Try:  node server.js  (after killing the existing process)\n`);
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});
