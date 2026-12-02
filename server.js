'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { LuckyDrawEngine, createDefaultProject } = require('./src/luckyDrawEngine');
const { GameRoomManager } = require('./src/gameRoomEngines');
const { createPunchCalmBridge } = require('./src/punchCalmBridge');

const PORT = parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PUNCH_CALM_DIR = path.join(PUBLIC_DIR, 'punch-calm');
const LUCKY_DRAW_FILE = path.join(DATA_DIR, 'lucky_draw_project.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadLuckyDrawProject() {
  try {
    if (fs.existsSync(LUCKY_DRAW_FILE)) {
      const raw = fs.readFileSync(LUCKY_DRAW_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Error loading lucky draw project:', e.message);
  }
  return createDefaultProject();
}

function saveLuckyDrawProject(project) {
  try {
    const tmp = `${LUCKY_DRAW_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(project, null, 2), 'utf8');
    fs.renameSync(tmp, LUCKY_DRAW_FILE);
  } catch (e) {
    console.error('Error saving lucky draw project:', e.message);
  }
}

// SSE Clients registry
const luckyDrawSseClients = new Set();
const roomSseClients = new Map(); // pin -> Set<{ res, sessionToken }>

function sendSse(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch (_) {}
}

function broadcastLuckyDraw() {
  const payload = {
    project: luckyEngine.project,
    summary: luckyEngine.getSummary(),
    reconcile: luckyEngine.reconcile()
  };
  for (const res of luckyDrawSseClients) {
    sendSse(res, 'state', payload);
  }
}

function broadcastRoom(room) {
  const set = roomSseClients.get(room.pin);
  if (!set || set.size === 0) return;
  for (const client of set) {
    const snap = roomManager.getPublicRoomSnapshot(room, client.sessionToken);
    sendSse(client.res, 'room.state', snap);
  }
}

const luckyEngine = new LuckyDrawEngine(loadLuckyDrawProject(), (prj) => {
  saveLuckyDrawProject(prj);
  broadcastLuckyDraw();
});

const roomManager = new GameRoomManager((room) => {
  broadcastRoom(room);
});

const punchCalmBridge = createPunchCalmBridge({
  dataDir: DATA_DIR,
  serverModulesDir: path.join(__dirname, 'games', 'punch-calm', 'server')
});

// 100ms authoritative game loop tick
const tickInterval = setInterval(() => {
  roomManager.tickRooms();
}, 100);
tickInterval.unref();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8'
};

const PUNCH_CALM_HTML_ALIASES = {
  '/': 'index.html',
  '/feedback': 'feedback.html',
  '/admin': 'admin.html',
  '/led': 'led.html',
  '/control': 'control.html',
  '/display': 'display.html',
  '/referee': 'referee.html',
  '/diag': 'diag.html'
};

function readJsonBody(req, maxBytes = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload quá lớn (>5MB)'));
        req.destroy();
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        reject(new Error('JSON không hợp lệ'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

const ROUTE_ALIAS = {
  '/': 'index.html',
  '/lucky-draw': 'lucky-draw.html',
  '/speed-racing': 'speed-racing.html',
  '/the-last-one': 'the-last-one.html',
  '/treasure-hunt': 'treasure-hunt.html',
  '/red-light-green-light': 'red-light-green-light.html'
};

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  try {
    // Health check
    if (pathname === '/api/health' || pathname === '/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'udika-games',
        version: '1.0.0',
        uptimeSec: Math.round(process.uptime()),
        rooms: Array.from(roomManager.rooms.values()).map((r) => ({
          pin: r.pin,
          gameType: r.gameType,
          name: r.name,
          status: r.status,
          players: r.players.size
        }))
      });
    }

    // ========================================================================
    // LUCKY DRAW API
    // ========================================================================
    if (pathname === '/api/lucky-draw/stream' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      luckyDrawSseClients.add(res);
      sendSse(res, 'state', {
        project: luckyEngine.project,
        summary: luckyEngine.getSummary(),
        reconcile: luckyEngine.reconcile()
      });
      req.on('close', () => luckyDrawSseClients.delete(res));
      return;
    }

    if (pathname === '/api/lucky-draw/state' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        project: luckyEngine.project,
        summary: luckyEngine.getSummary(),
        reconcile: luckyEngine.reconcile()
      });
    }

    if (pathname === '/api/lucky-draw/settings' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const prj = luckyEngine.updateSettings(body, body.actor || 'ADMIN');
      return sendJson(res, 200, { ok: true, project: prj, summary: luckyEngine.getSummary() });
    }

    if (pathname === '/api/lucky-draw/import' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const report = luckyEngine.importParticipants(body.rawText, body.mode || 'replace', body.actor || 'ADMIN');
      return sendJson(res, 200, {
        ok: true,
        report,
        summary: luckyEngine.getSummary()
      });
    }

    if (pathname === '/api/lucky-draw/prize' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (body.action === 'delete') {
        luckyEngine.deletePrize(body.id);
      } else {
        luckyEngine.savePrize(body);
      }
      return sendJson(res, 200, { ok: true, prizes: luckyEngine.project.prizes, summary: luckyEngine.getSummary() });
    }

    if (pathname === '/api/lucky-draw/lock' && req.method === 'POST') {
      const info = luckyEngine.lockProject('ADMIN');
      return sendJson(res, 200, { ok: true, ...info });
    }

    if (pathname === '/api/lucky-draw/draw' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const out = luckyEngine.executeDraw({
        requestId: body.requestId || `REQ_${crypto.randomUUID()}`,
        prizeId: body.prizeId,
        actor: body.actor || 'MC'
      });
      return sendJson(res, 200, { ok: true, ...out, summary: luckyEngine.getSummary() });
    }

    if (pathname === '/api/lucky-draw/replacement' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const out = luckyEngine.executeReplacementDraw({
        requestId: body.requestId || `REP_${crypto.randomUUID()}`,
        originalRoundId: body.originalRoundId,
        participantId: body.participantId,
        reason: body.reason,
        approvedBy: body.approvedBy,
        actor: body.actor || 'MC'
      });
      return sendJson(res, 200, { ok: true, ...out, summary: luckyEngine.getSummary() });
    }

    if (pathname === '/api/lucky-draw/animation' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const anim = luckyEngine.controlAnimation(body.action, body.actor || 'MC');
      return sendJson(res, 200, { ok: true, activeAnimation: anim });
    }

    if (pathname === '/api/lucky-draw/claim' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const w = luckyEngine.updateClaimStatus(body);
      return sendJson(res, 200, { ok: true, winner: w, reconcile: luckyEngine.reconcile() });
    }

    if (pathname === '/api/lucky-draw/reset' && req.method === 'POST') {
      luckyEngine.project = createDefaultProject();
      luckyEngine.persist();
      return sendJson(res, 200, { ok: true, project: luckyEngine.project, summary: luckyEngine.getSummary() });
    }

    if (pathname === '/api/lucky-draw/export.csv' && req.method === 'GET') {
      const csv = luckyEngine.exportCsvReport();
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="UDIKA_LuckyDraw_${luckyEngine.project.code}.csv"`
      });
      return res.end(csv);
    }

    // ========================================================================
    // REALTIME MULTIPLAYER ROOMS API (G01, G02, G03, G04)
    // ========================================================================
    if (pathname === '/api/rooms' && req.method === 'GET') {
      const list = Array.from(roomManager.rooms.values()).map((r) => ({
        roomId: r.roomId,
        pin: r.pin,
        gameType: r.gameType,
        name: r.name,
        status: r.status,
        playersCount: r.players.size
      }));
      return sendJson(res, 200, { ok: true, rooms: list });
    }

    if (pathname === '/api/rooms/create' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const room = roomManager.createRoom(body);
      return sendJson(res, 200, {
        ok: true,
        room: roomManager.getPublicRoomSnapshot(room)
      });
    }

    const roomMatch = pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]+)\/([a-z._-]+)$/);
    if (roomMatch) {
      const pin = roomMatch[1];
      const subAction = roomMatch[2];
      const room = roomManager.getRoomByPin(pin);
      if (!room) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy phòng chơi với mã PIN này' });

      if (subAction === 'stream' && req.method === 'GET') {
        const sessionToken = parsedUrl.searchParams.get('sessionToken') || null;
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        if (!roomSseClients.has(pin)) roomSseClients.set(pin, new Set());
        const client = { res, sessionToken };
        roomSseClients.get(pin).add(client);
        sendSse(res, 'room.state', roomManager.getPublicRoomSnapshot(room, sessionToken));
        req.on('close', () => {
          const set = roomSseClients.get(pin);
          if (set) set.delete(client);
        });
        return;
      }

      if (subAction === 'snapshot' && req.method === 'GET') {
        const sessionToken = parsedUrl.searchParams.get('sessionToken') || null;
        return sendJson(res, 200, {
          ok: true,
          snapshot: roomManager.getPublicRoomSnapshot(room, sessionToken)
        });
      }

      if (subAction === 'join' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const joined = roomManager.joinPlayer(pin, body);
        return sendJson(res, 200, {
          ok: true,
          resumed: joined.resumed,
          sessionToken: joined.player.sessionToken,
          playerId: joined.player.playerId,
          snapshot: roomManager.getPublicRoomSnapshot(room, joined.player.sessionToken)
        });
      }

      if (subAction === 'command' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const cmdOut = roomManager.handleHostCommand(pin, body);
        return sendJson(res, 200, {
          ok: true,
          ...cmdOut,
          snapshot: roomManager.getPublicRoomSnapshot(room)
        });
      }

      if (subAction === 'action' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const actOut = roomManager.handlePlayerAction(pin, body);
        broadcastRoom(room);
        return sendJson(res, 200, {
          ok: actOut.status === 'accepted',
          ack: actOut,
          snapshot: roomManager.getPublicRoomSnapshot(room, body.sessionToken)
        });
      }

      if (subAction === 'export.csv' && req.method === 'GET') {
        const csv = roomManager.exportRoomCsv(pin);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="UDIKA_${room.gameType}_PIN_${pin}.csv"`
        });
        return res.end(csv);
      }
    }

    // ========================================================================
    // PUNCH CALM (G05) — Subpath /punch-calm & Arena/Show Backend
    // ========================================================================
    if (pathname === '/punch-calm') {
      res.writeHead(301, { Location: `/punch-calm/${parsedUrl.search}` });
      return res.end();
    }

    if (pathname.startsWith('/punch-calm/')) {
      const subPath = pathname.slice('/punch-calm'.length);
      if (await punchCalmBridge.handleHttp(req, res, subPath, parsedUrl)) {
        return;
      }

      const cleanSub = subPath.replace(/\/+$/, '') || '/';
      const relFile = PUNCH_CALM_HTML_ALIASES[cleanSub] || subPath.replace(/^\/+/, '');
      const pcResolved = path.resolve(PUNCH_CALM_DIR, relFile);

      if (!pcResolved.startsWith(PUNCH_CALM_DIR)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }

      if (fs.existsSync(pcResolved) && fs.statSync(pcResolved).isFile()) {
        const ext = path.extname(pcResolved).toLowerCase();
        let cacheControl = 'no-cache';
        if (subPath.startsWith('/assets/')) {
          cacheControl = 'public, max-age=31536000, immutable';
        } else if (
          subPath.startsWith('/mediapipe/') ||
          subPath.startsWith('/fonts/') ||
          subPath.startsWith('/img/') ||
          subPath.startsWith('/audio/') ||
          subPath.startsWith('/icons/')
        ) {
          cacheControl = 'public, max-age=604800';
        }
        const headers = {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': cacheControl,
          'X-Content-Type-Options': 'nosniff'
        };
        if (ext === '.html') {
          headers['Permissions-Policy'] = 'camera=(self), microphone=(self)';
        }
        res.writeHead(200, headers);
        return fs.createReadStream(pcResolved).pipe(res);
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }

    // ========================================================================
    // STATIC FILES & PORTAL ROUTING
    // ========================================================================
    const cleanRoute = pathname.replace(/\/+$/, '') || '/';
    let targetFile = ROUTE_ALIAS[cleanRoute] || pathname.slice(1);
    const resolvedPath = path.resolve(PUBLIC_DIR, targetFile);

    if (!resolvedPath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
      const ext = path.extname(resolvedPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      return fs.createReadStream(resolvedPath).pipe(res);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message });
  }
});

server.on('upgrade', (req, socket) => {
  punchCalmBridge.handleUpgrade(req, socket);
});

if (require.main === module) {
  punchCalmBridge.init().catch(() => {});
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[UDIKA Games Suite] Server running on http://0.0.0.0:${PORT}`);
  });
  const onStop = () => {
    punchCalmBridge.shutdown();
    process.exit(0);
  };
  process.on('SIGINT', onStop);
  process.on('SIGTERM', onStop);
}

module.exports = { server, luckyEngine, roomManager, punchCalmBridge };
