'use strict';

window.UDIKA = {
  audioCtx: null,
  soundEnabled: localStorage.getItem('udika_sfx') !== 'off',
  reducedMotion:
    localStorage.getItem('udika_rm') === 'on' ||
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
  _activeFloats: 0,
  _maxFloats: 8, // Pooled cap per create-game-vfx & game-ui-design

  initA11yBar() {
    document.documentElement.setAttribute('data-reduced-motion', this.reducedMotion ? 'true' : 'false');
    const topbar = document.querySelector('.topbar');
    if (!topbar || document.getElementById('udika-a11y-bar')) return;

    const wrap = document.createElement('div');
    wrap.id = 'udika-a11y-bar';
    wrap.className = 'a11y-controls';
    wrap.innerHTML = `
      <button type="button" class="icon-pill" id="btn-toggle-sfx" title="Bật/Tắt âm thanh sự kiện" aria-label="Bật hoặc tắt âm thanh">
        ${this.soundEnabled ? '🔊 Âm thanh' : '🔇 Tắt tiếng'}
      </button>
      <button type="button" class="icon-pill" id="btn-toggle-rm" title="Giảm hiệu ứng chuyển động (Accessibility)" aria-label="Chế độ giảm chuyển động">
        ${this.reducedMotion ? '🛡️ Tĩnh' : '✨ Hiệu ứng'}
      </button>
    `;
    topbar.appendChild(wrap);

    document.getElementById('btn-toggle-sfx').addEventListener('click', () => {
      this.soundEnabled = !this.soundEnabled;
      localStorage.setItem('udika_sfx', this.soundEnabled ? 'on' : 'off');
      document.getElementById('btn-toggle-sfx').textContent = this.soundEnabled ? '🔊 Âm thanh' : '🔇 Tắt tiếng';
      if (this.soundEnabled) this.playSfx('tick');
    });

    document.getElementById('btn-toggle-rm').addEventListener('click', () => {
      this.reducedMotion = !this.reducedMotion;
      localStorage.setItem('udika_rm', this.reducedMotion ? 'on' : 'off');
      document.documentElement.setAttribute('data-reduced-motion', this.reducedMotion ? 'true' : 'false');
      document.getElementById('btn-toggle-rm').textContent = this.reducedMotion ? '🛡️ Tĩnh' : '✨ Hiệu ứng';
    });
  },

  initAudio() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) this.audioCtx = new AudioContext();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  },

  haptic(pattern = 15) {
    if (this.reducedMotion) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  },

  playSfx(type = 'tick') {
    if (!this.soundEnabled) return;
    try {
      this.initAudio();
      const ctx = this.audioCtx;
      if (!ctx) return;
      const now = ctx.currentTime;

      if (type === 'tick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const pitch = 560 + (Math.random() * 90 - 45);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(pitch, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.045);
      } else if (type === 'boost') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(720, now + 0.18);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      } else if (type === 'win' || type === 'fanfare') {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = i === notes.length - 1 ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(freq, now + i * 0.075);
          g.gain.setValueAtTime(0.15, now + i * 0.075);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.42);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(now + i * 0.075);
          o.stop(now + i * 0.075 + 0.44);
        });
      } else if (type === 'alert' || type === 'penalty') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.linearRampToValueAtTime(115, now + 0.26);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.29);
      } else if (type === 'green') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(659.25, now);
        osc.frequency.setValueAtTime(987.77, now + 0.07);
        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.23);
      }
    } catch (_) {}
  },

  /**
   * Trauma-based screen shake using summed sines (game-feel & WCAG safe)
   */
  shakeElement(el, trauma = 0.5) {
    if (!el || this.reducedMotion) return;
    let currentTrauma = Math.min(1, Math.max(0.1, trauma));
    let t = 0;
    const step = () => {
      currentTrauma -= 0.065;
      if (currentTrauma <= 0) {
        el.style.transform = '';
        return;
      }
      t += 0.48;
      const shake = currentTrauma * currentTrauma;
      const dx = (12 * shake * Math.sin(t * 1.7)).toFixed(1);
      const dy = (8 * shake * Math.sin(t * 2.3)).toFixed(1);
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },

  /**
   * Spawn pooled floating score/feedback number (game-ui-design Damage Number Pattern)
   */
  spawnFloatingText(anchorElOrEvent, text, variant = 'gain') {
    if (this.reducedMotion || this._activeFloats >= this._maxFloats) return;
    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;

    if (anchorElOrEvent && typeof anchorElOrEvent.clientX === 'number' && anchorElOrEvent.clientX > 0) {
      x = anchorElOrEvent.clientX;
      y = anchorElOrEvent.clientY;
    } else if (anchorElOrEvent && typeof anchorElOrEvent.getBoundingClientRect === 'function') {
      const rect = anchorElOrEvent.getBoundingClientRect();
      x = rect.left + rect.width / 2 + (Math.random() * 36 - 18);
      y = rect.top + rect.height * 0.35;
    }

    this._activeFloats++;
    const node = document.createElement('div');
    node.className = `floating-number ${variant}`;
    node.textContent = text;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    document.body.appendChild(node);

    setTimeout(() => {
      node.remove();
      this._activeFloats = Math.max(0, this._activeFloats - 1);
    }, 730);
  },

  /**
   * Render SVG circular countdown ring HTML
   */
  renderTimerRing(remainingSec, maxSec = 15) {
    const r = 28;
    const circ = 2 * Math.PI * r;
    const ratio = Math.min(1, Math.max(0, remainingSec / Math.max(1, maxSec)));
    const offset = (circ * (1 - ratio)).toFixed(1);
    const urgent = remainingSec > 0 && remainingSec <= 3.0;
    const strokeColor = urgent ? '#ef4444' : 'var(--brand-bright)';
    return `
      <div class="timer-ring-wrap">
        <svg class="timer-ring-svg" viewBox="0 0 68 68">
          <circle class="timer-ring-bg" cx="34" cy="34" r="${r}"></circle>
          <circle class="timer-ring-fg" cx="34" cy="34" r="${r}"
            style="stroke:${strokeColor};stroke-dasharray:${circ.toFixed(1)};stroke-dashoffset:${offset}"></circle>
        </svg>
        <span class="timer-ring-text" style="${urgent ? 'color:#fca5a5' : ''}">${remainingSec.toFixed(1)}s</span>
      </div>
    `;
  },

  rankBadgeHtml(rank) {
    const cls = rank === 1 ? 'rank-pill rank-1' : rank === 2 ? 'rank-pill rank-2' : rank === 3 ? 'rank-pill rank-3' : 'rank-pill';
    const crown = rank === 1 ? '👑' : `#${rank}`;
    return `<span class="${cls}">${crown}</span>`;
  },

  /**
   * Show Stage Join Link & PIN Modal for MC/LED projection
   */
  showJoinModal(pin, gameTitle, path) {
    const existing = document.getElementById('udika-qr-modal');
    if (existing) existing.remove();
    const joinUrl = `${window.location.origin}${path}?pin=${encodeURIComponent(pin)}&role=player`;
    const qrApi = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=${encodeURIComponent(joinUrl)}`;

    const backdrop = document.createElement('div');
    backdrop.id = 'udika-qr-modal';
    backdrop.className = 'udika-modal-backdrop';
    backdrop.innerHTML = `
      <div class="udika-modal pop-anim" role="dialog" aria-modal="true">
        <div class="badge badge-gold" style="margin-bottom:10px">QUÉT QR THAM GIA TRỰC TIẾP</div>
        <h3 style="font-size:1.35rem;margin-bottom:6px">${this.escapeHtml(gameTitle)}</h3>
        <div style="font-family:var(--font-mono);font-size:2rem;font-weight:800;color:var(--brand-bright);letter-spacing:4px;margin-bottom:14px">
          PIN: ${this.escapeHtml(pin)}
        </div>
        <div style="background:#fff;padding:12px;border-radius:16px;display:inline-block;margin-bottom:14px">
          <img src="${qrApi}" alt="QR Tham Gia Phòng ${this.escapeHtml(pin)}" width="210" height="210" style="display:block" />
        </div>
        <div style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-secondary);word-break:break-all;background:var(--bg-inset);padding:10px;border-radius:8px;margin-bottom:16px">
          ${this.escapeHtml(joinUrl)}
        </div>
        <div style="display:flex;gap:10px;justify-content:center">
          <button type="button" class="btn btn-gold" id="btn-copy-join">📋 Sao Chép Link</button>
          <button type="button" class="btn btn-outline" id="btn-close-qr">Đóng</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    document.getElementById('btn-close-qr').addEventListener('click', () => backdrop.remove());
    document.getElementById('btn-copy-join').addEventListener('click', () => {
      navigator.clipboard?.writeText(joinUrl);
      this.toast('Đã sao chép đường dẫn tham gia!', 'success');
    });
  },

  toast(msg, type = 'info') {
    let box = document.getElementById('udika-toast-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'udika-toast-box';
      box.className = 'toast-container';
      document.body.appendChild(box);
    }
    const item = document.createElement('div');
    item.className = 'toast pop-anim';
    if (type === 'error') item.style.borderLeftColor = '#ef4444';
    if (type === 'success') item.style.borderLeftColor = '#10b981';
    item.textContent = msg;
    box.appendChild(item);
    setTimeout(() => item.remove(), 3600);
  },

  async api(url, method = 'GET', body = null) {
    const opts = { method, headers: {} };
    if (body !== null) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    const data = await res.json();
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || data.ack?.reason || `Lỗi HTTP ${res.status}`);
    }
    return data;
  },

  escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  confettiBurst() {
    if (this.reducedMotion) return;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9998';
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const colors = ['#fde047', '#f59e0b', '#10b981', '#06b6d4', '#f43f5e', '#ffffff'];
    // Pooled capped particle burst (create-game-vfx)
    const particles = Array.from({ length: 90 }, () => ({
      x: canvas.width / 2 + (Math.random() - 0.5) * 260,
      y: canvas.height * 0.36,
      vx: (Math.random() - 0.5) * 18,
      vy: -Math.random() * 15 - 5,
      size: 6 + Math.random() * 7,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 6.28,
      vrot: (Math.random() - 0.5) * 0.28
    }));
    let frames = 0;
    const render = () => {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.38;
        p.vx *= 0.99;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, 1 - frames / 115);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.58);
        ctx.restore();
      }
      if (frames < 115) requestAnimationFrame(render);
      else canvas.remove();
    };
    requestAnimationFrame(render);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  window.UDIKA.initA11yBar();
});
