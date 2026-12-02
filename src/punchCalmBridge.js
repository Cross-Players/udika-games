'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

const VERSION = '0.9.0-rc.8';
const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self)'
};

const MEDIA_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav'
};

function sniffMedia(b) {
  const h = b.subarray(0, 16);
  const hex = h.toString('hex');
  if (hex.startsWith('89504e47')) return ['png', 'image/png'];
  if (hex.startsWith('ffd8ff')) return ['jpg', 'image/jpeg'];
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
  if (h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WAVE') return ['wav', 'audio/wav'];
  if (h.toString('latin1', 4, 8) === 'ftyp') return h.toString('latin1', 8, 11) === 'M4A' ? ['m4a', 'audio/mp4'] : ['mp4', 'video/mp4'];
  if (hex.startsWith('1a45dfa3')) return ['webm', 'video/webm'];
  if (h.toString('latin1', 0, 3) === 'ID3' || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return ['mp3', 'audio/mpeg'];
  if (h.toString('latin1', 0, 4) === 'OggS') return ['ogg', 'audio/ogg'];
  return null;
}

function createPunchCalmBridge({ dataDir, serverModulesDir }) {
  const pcDataDir = path.join(dataDir, 'punch-calm');
  const mediaDir = path.join(pcDataDir, 'media');
  const playsFile = path.join(pcDataDir, 'plays.json');
  fs.mkdirSync(mediaDir, { recursive: true });

  let playsCount = 0;
  try {
    if (fs.existsSync(playsFile)) {
      const parsed = JSON.parse(fs.readFileSync(playsFile, 'utf8'));
      if (typeof parsed.plays === 'number' && Number.isFinite(parsed.plays)) {
        playsCount = parsed.plays;
      }
    }
  } catch (_) {}

  function savePlays() {
    try {
      const tmp = `${playsFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ plays: playsCount }), 'utf8');
      fs.renameSync(tmp, playsFile);
    } catch (_) {}
  }

  let readyPromise = null;
  let state = null;

  async function init() {
    if (state) return state;
    if (readyPromise) return readyPromise;

    readyPromise = (async () => {
      const modUrl = (file) => pathToFileURL(path.join(serverModulesDir, file)).href;
      const [arenaMod, wsMod, resultsMod, storeMod, showMod] = await Promise.all([
        import(modUrl('arena.mjs')),
        import(modUrl('ws.mjs')),
        import(modUrl('results.mjs')),
        import(modUrl('store.mjs')),
        import(modUrl('show.mjs'))
      ]);

      const { Arena, LIMITS, eventKeyHash } = arenaMod;
      const { acceptUpgrade } = wsMod;
      const { toCsv, leaderboard } = resultsMod;
      const { Store } = storeMod;
      const { ShowControl } = showMod;

      const store = new Store(pcDataDir, {
        log: (m) => console.log(`[PunchCalm] ${m}`)
      });

      const conns = new Map();
      let nextId = 1;
      const arena = new Arena({
        send: (id, msg) => {
          const c = conns.get(id);
          if (!c) return;
          if (msg.t === 'scores' && c.backlog > 256 * 1024) return;
          c.send(JSON.stringify(msg));
        },
        audit: (e) => store.append('audit.jsonl', e),
        onResult: (r) => store.append('results.jsonl', r, true)
      });

      const savedRooms = store.readJson('rooms.json');
      if (savedRooms) {
        arena.restore(savedRooms);
        console.log(`[PunchCalm] Restored ${arena.rooms.size} arena room(s)`);
      }

      const sweepTimer = setInterval(() => arena.sweep(), 250);
      sweepTimer.unref();

      const saveTimer = setInterval(() => {
        if (!arena.dirty) return;
        arena.dirty = false;
        store.writeAtomic('rooms.json', JSON.stringify(arena.dump()), (e) => {
          if (e) arena.dirty = true;
        });
      }, 2000);
      saveTimer.unref();

      // Show Control PINs (persisted in data/punch-calm/show-config.json)
      let cfg = store.readJson('show-config.json') || {};
      const genPin = () => String(crypto.randomInt(100000, 1000000));
      let changed = false;
      for (const k of ['operator', 'referee', 'admin']) {
        if (!/^\d{6,12}$/.test(String(cfg[k] || ''))) {
          cfg[k] = genPin();
          changed = true;
        }
      }
      if (changed) {
        store.writeAtomicSync('show-config.json', JSON.stringify(cfg, null, 2));
        try {
          fs.chmodSync(path.join(pcDataDir, 'show-config.json'), 0o600);
        } catch (_) {}
      }
      const pins = {
        operator: process.env.SHOW_OPERATOR_PIN || cfg.operator,
        referee: process.env.SHOW_REFEREE_PIN || cfg.referee,
        admin: process.env.SHOW_ADMIN_PIN || cfg.admin
      };

      const showConns = new Map();
      let nextShowId = 1;
      let showSaveTimer = null;
      const show = new ShowControl({
        arena,
        pins,
        send: (id, msg) => showConns.get(id)?.send(JSON.stringify(msg)),
        audit: (e) => store.append('show-audit.jsonl', e),
        persist: (d) => {
          clearTimeout(showSaveTimer);
          showSaveTimer = setTimeout(() => store.writeAtomic('show.json', JSON.stringify(d)), 200);
        }
      });
      show.restore(store.readJson('show.json'));
      const showTickTimer = setInterval(() => show.tickLive(), 250);
      showTickTimer.unref();

      state = {
        arena,
        show,
        store,
        conns,
        showConns,
        pins,
        LIMITS,
        eventKeyHash,
        acceptUpgrade,
        toCsv,
        leaderboard,
        nextConnId: () => nextId++,
        nextShowConnId: () => nextShowId++
      };
      return state;
    })().catch((err) => {
      readyPromise = null;
      console.error('[PunchCalm] Failed to initialize Arena/Show bridge:', err);
      throw err;
    });

    return readyPromise;
  }

  function sendJson(res, code, obj) {
    res.writeHead(code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SEC
    });
    res.end(JSON.stringify(obj));
  }

  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const bearer = (req) => (/^Bearer\s+(.+)$/i.exec(req.headers.authorization || '')?.[1] || '').trim();
  const latest = (rs) => [...new Map(rs.map((r) => [r.match, r])).values()];
  const ADMIN_KEY = process.env.ARENA_ADMIN_KEY || '';

  function roomOfToken(st, tok) {
    if (!tok || tok.length < 16) return null;
    const h = sha(tok);
    for (const r of st.arena.rooms.values()) {
      for (const m of r.members.values()) {
        if (m.tokenHash === h) return r;
      }
    }
    return null;
  }

  function pinRole(st, req) {
    const v = /^Pin\s+(\d{6,12})$/i.exec(req.headers.authorization || '')?.[1];
    if (!v) return null;
    return (
      ['admin', 'operator'].find((r) =>
        crypto.timingSafeEqual(Buffer.from(v.padEnd(12)), Buffer.from(String(st.pins[r]).padEnd(12)))
      ) || null
    );
  }

  function uploadMedia(st, req, res) {
    if (!pinRole(st, req)) return sendJson(res, 403, { error: 'Cần mã PIN điều khiển' });
    const LIMIT = 400 * 1024 * 1024;
    const tmp = path.join(mediaDir, `.up-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
    const out = fs.createWriteStream(tmp);
    const hash = crypto.createHash('sha256');
    let size = 0;
    let head = Buffer.alloc(0);
    let failed = false;

    const fail = (code, msg) => {
      if (failed) return;
      failed = true;
      out.destroy();
      fs.rm(tmp, { force: true }, () => {});
      if (!res.headersSent) sendJson(res, code, { error: msg });
      req.resume();
    };

    req.on('data', (d) => {
      size += d.length;
      if (size > LIMIT) return fail(413, 'Tệp quá lớn (tối đa 400 MB)');
      if (head.length < 16) head = Buffer.concat([head, d.subarray(0, 16)]);
      hash.update(d);
    });
    req.on('error', () => fail(400, 'Tải lên bị gián đoạn'));
    out.on('error', (e) => fail(507, `Không ghi được tệp (${e.code})`));
    req.pipe(out);
    out.on('finish', () => {
      if (failed) return;
      const kind = sniffMedia(head);
      if (!kind) return fail(415, 'Chỉ nhận ảnh PNG/JPG/WebP, video MP4/WebM, âm thanh MP3/M4A/OGG/WAV');
      const id = `${hash.digest('hex').slice(0, 32)}.${kind[0]}`;
      fs.rename(tmp, path.join(mediaDir, id), (e) => {
        if (e) return fail(507, `Không lưu được tệp (${e.code})`);
        sendJson(res, 200, { id, size, kind: kind[1].split('/')[0] });
      });
    });
  }

  function serveMedia(req, res, filePath, mime) {
    fs.stat(filePath, (e, st) => {
      if (e || !st.isFile()) return sendJson(res, 404, { error: 'not found' });
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      let start = 0;
      let end = st.size - 1;
      if (range) {
        start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
        end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
        if (start > end || start >= st.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
          return res.end();
        }
      }
      const rs = fs.createReadStream(filePath, { start, end });
      rs.on('error', () => res.destroy());
      res.writeHead(range ? 206 : 200, {
        'Content-Type': mime,
        'Content-Length': end - start + 1,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000, immutable',
        ...(range ? { 'Content-Range': `bytes ${start}-${end}/${st.size}` } : {}),
        ...SEC
      });
      rs.pipe(res);
    });
  }

  async function handleHttp(req, res, subPath, parsedUrl) {
    if (subPath === '/api/plays') {
      if (req.method === 'POST') {
        playsCount += 1;
        savePlays();
      }
      sendJson(res, 200, { plays: playsCount });
      return true;
    }

    if (!subPath.startsWith('/arena/') && !subPath.startsWith('/show/')) {
      return false;
    }

    const st = await init();

    if (subPath === '/arena/health') {
      sendJson(res, st.store.healthy ? 200 : 503, {
        ok: st.store.healthy,
        version: VERSION,
        rooms: st.arena.rooms.size,
        devices: st.conns.size,
        uptimeS: Math.round(process.uptime()),
        storage: st.store.status(),
        limits: { maxPlayers: st.LIMITS.maxPlayers }
      });
      return true;
    }

    if (subPath === '/arena/netinfo') {
      sendJson(res, 200, {
        version: VERSION,
        ips: [],
        port: null,
        httpsPort: null,
        lanHttps: [],
        connectPage: [],
        secure: true,
        devices: st.conns.size
      });
      return true;
    }

    let m = subPath.match(/^\/arena\/api\/rooms\/(\d{6})\/logo$/);
    if (m) {
      const r = st.arena.rooms.get(m[1]);
      const mm = r?.logo && /^data:(image\/[a-z]+);base64,(.+)$/.exec(r.logo);
      if (!mm) {
        sendJson(res, 404, { error: 'không có logo' });
        return true;
      }
      res.writeHead(200, { 'Content-Type': mm[1], 'Cache-Control': 'public, max-age=86400', ...SEC });
      res.end(Buffer.from(mm[2], 'base64'));
      return true;
    }

    m = subPath.match(/^\/arena\/api\/rooms\/(\d{6})\/results\.csv$/);
    if (m) {
      const r = roomOfToken(st, bearer(req));
      if (!r || r.code !== m[1]) {
        sendJson(res, 403, { error: 'Cần phiên thành viên của phòng này.' });
        return true;
      }
      const rows = latest(st.store.readLines('results.jsonl')).filter((x) => x.room === m[1]);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="punchcalm-phong-${m[1]}.csv"`,
        'Cache-Control': 'no-store',
        ...SEC
      });
      res.end(st.toCsv(rows));
      return true;
    }

    if (subPath === '/arena/api/leaderboard') {
      const q = Object.fromEntries(parsedUrl.searchParams);
      const auth = req.headers.authorization || '';
      let scope = null;
      if (ADMIN_KEY && auth === `Admin ${ADMIN_KEY}`) {
        scope = () => true;
      } else if (/^EventKey\s+/i.test(auth)) {
        const h = st.eventKeyHash(auth.replace(/^EventKey\s+/i, ''));
        scope = (x) => x.eventKeyHash === h;
      } else {
        const r = roomOfToken(st, bearer(req));
        if (r) scope = r.eventKeyHash ? (x) => x.eventKeyHash === r.eventKeyHash : (x) => x.room === r.code;
      }
      if (!scope) {
        sendJson(res, 403, { error: 'Cần phiên của một phòng, Mã sự kiện hoặc khoá quản trị.' });
        return true;
      }
      sendJson(res, 200, st.leaderboard(latest(st.store.readLines('results.jsonl')).filter(scope), q));
      return true;
    }

    if (subPath === '/arena/api/results.csv') {
      if (!ADMIN_KEY || (req.headers.authorization || '') !== `Admin ${ADMIN_KEY}`) {
        sendJson(res, 403, { error: 'Cần ARENA_ADMIN_KEY.' });
        return true;
      }
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="punchcalm-arena-ket-qua.csv"',
        ...SEC
      });
      res.end(st.toCsv(latest(st.store.readLines('results.jsonl'))));
      return true;
    }

    if (subPath === '/show/api/local-pins') {
      // Trên VPS công cộng không tự điền PIN — người vận hành nhập PIN từ show-config.json / env
      sendJson(res, 403, { error: 'forbidden' });
      return true;
    }

    if (subPath === '/show/api/media' && req.method === 'GET') {
      if (!pinRole(st, req)) {
        sendJson(res, 403, { error: 'Cần mã PIN điều khiển' });
        return true;
      }
      const list = fs
        .readdirSync(mediaDir)
        .filter((f) => /^[a-f0-9]{16,64}\.[a-z0-9]+$/.test(f))
        .map((f) => ({
          id: f,
          size: fs.statSync(path.join(mediaDir, f)).size,
          kind: MEDIA_MIME[f.split('.').pop()]?.split('/')[0] || 'other'
        }));
      sendJson(res, 200, { media: list });
      return true;
    }

    if (subPath === '/show/api/media' && req.method === 'POST') {
      uploadMedia(st, req, res);
      return true;
    }

    const mm = subPath.match(/^\/show\/media\/([a-f0-9]{16,64}\.(png|jpg|jpeg|webp|mp4|webm|mp3|m4a|ogg|wav))$/);
    if (mm) {
      serveMedia(req, res, path.join(mediaDir, mm[1]), MEDIA_MIME[mm[2]]);
      return true;
    }

    sendJson(res, 404, { error: 'not found' });
    return true;
  }

  async function handleUpgrade(req, socket) {
    const url = req.url || '';
    const isArena = url.startsWith('/punch-calm/arena/ws');
    const isShow = url.startsWith('/punch-calm/show/ws');
    if (!isArena && !isShow) {
      socket.destroy();
      return;
    }

    try {
      const st = await init();
      if (isArena) {
        if (st.conns.size > 3000) return socket.end('HTTP/1.1 503 Busy\r\n\r\n');
        const ws = st.acceptUpgrade(req, socket, { maxPayload: st.LIMITS.maxMsgBytes });
        if (!ws) return;
        const id = st.nextConnId();
        st.conns.set(id, ws);
        st.arena.connect(id);
        ws.onmessage = (text) => {
          if (!st.arena.handle(id, text)) ws.close(1008, 'rate');
        };
        ws.onclose = () => {
          st.conns.delete(id);
          st.arena.disconnect(id);
        };
        return;
      }

      if (isShow) {
        if (st.showConns.size > 200) return socket.end('HTTP/1.1 503 Busy\r\n\r\n');
        const ws = st.acceptUpgrade(req, socket, { maxPayload: 200 * 1024 });
        if (!ws) return;
        const id = st.nextShowConnId();
        st.showConns.set(id, ws);
        st.show.connect(id);
        ws.onmessage = (text) => {
          if (!st.show.handle(id, text)) ws.close(1008, 'rate');
        };
        ws.onclose = () => {
          st.showConns.delete(id);
          st.show.disconnect(id);
        };
      }
    } catch (err) {
      console.error('[PunchCalm] WebSocket upgrade error:', err.message);
      socket.destroy();
    }
  }

  function shutdown() {
    if (!state) return;
    try {
      state.store.writeAtomicSync('rooms.json', JSON.stringify(state.arena.dump()));
      state.store.writeAtomicSync('show.json', JSON.stringify(state.show.dump()));
      state.store.drainSync();
    } catch (_) {}
  }

  return { init, handleHttp, handleUpgrade, shutdown };
}

module.exports = { createPunchCalmBridge };
