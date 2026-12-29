// Núcleo: utilidades, azar con semilla, constantes y sonido sintetizado.
'use strict';
const G = window.G = {};

G.TW = 64; G.TH = 32;            // tamaño de baldosa isométrica
G.MAP = 64;                       // tamaño del mapa en baldosas

// Generador pseudoaleatorio con semilla (mulberry32)
G.rng = function (seed) {
  let a = seed >>> 0;
  const r = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
};
G.R = G.rng((Math.random() * 1e9) | 0); // azar global del juego

G.hash = (x, y, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

G.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
G.dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
G.lerp = (a, b, t) => a + (b - a) * t;
G.fmt = n => Math.round(n).toLocaleString('es');

// ---------------- Sonido sintetizado (sin archivos) ----------------
G.audio = (() => {
  let ctx = null, master = null, drone = null, muted = false;
  try { muted = localStorage.getItem('abismo-mute') === '1'; } catch (e) { }
  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }
  function tone(freq, dur, type = 'square', vol = 0.15, slide = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.2, freq = 1200, q = 1) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = vol; s.buffer = buf; s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  const sfx = {
    swing: () => noise(0.12, 0.25, 900, 0.8),
    hit: () => { noise(0.1, 0.35, 400, 1); tone(110, 0.08, 'square', 0.08, -50); },
    miss: () => noise(0.08, 0.12, 2500, 2),
    bow: () => { tone(500, 0.06, 'triangle', 0.1, 300); noise(0.08, 0.1, 3000, 3); },
    fire: () => { noise(0.4, 0.3, 300, 0.5); tone(80, 0.3, 'sawtooth', 0.06, -30); },
    zap: () => { tone(1400, 0.15, 'sawtooth', 0.08, -1000); noise(0.15, 0.15, 4000, 2); },
    frost: () => { tone(900, 0.4, 'sine', 0.1, 600); noise(0.3, 0.1, 6000, 4); },
    heal: () => { tone(440, 0.15, 'sine', 0.1); setTimeout(() => tone(660, 0.25, 'sine', 0.1), 90); },
    potion: () => { tone(300, 0.1, 'sine', 0.12, 200); setTimeout(() => tone(500, 0.1, 'sine', 0.1, 200), 80); },
    gold: () => { tone(1200, 0.05, 'square', 0.05); setTimeout(() => tone(1600, 0.08, 'square', 0.05), 50); },
    item: () => tone(220, 0.12, 'triangle', 0.12, 80),
    unique: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.08), i * 90)); },
    die: () => { noise(0.35, 0.25, 250, 0.7); tone(140, 0.3, 'sawtooth', 0.06, -100); },
    hurt: () => { tone(160, 0.15, 'square', 0.1, -80); },
    level: () => { [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'square', 0.06), i * 110)); },
    stairs: () => { tone(200, 0.4, 'sine', 0.1, -120); },
    break: () => noise(0.2, 0.3, 700, 0.6),
    click: () => tone(800, 0.03, 'square', 0.04),
    portal: () => { tone(300, 0.6, 'sine', 0.08, 500); tone(450, 0.6, 'sine', 0.06, 700); },
    boss: () => { tone(55, 1.2, 'sawtooth', 0.12, -20); noise(1, 0.2, 150, 0.5); },
  };
  function setDrone(zone) {
    if (!ctx) return;
    if (drone) { try { drone.forEach(n => n.stop()); } catch (e) { } drone = null; }
    if (zone < 0) return;
    const base = [55, 49, 61.7, 41.2][zone] || 55;
    const t = ctx.currentTime, g = ctx.createGain(); g.gain.value = 0.035; g.connect(master);
    drone = [base, base * 1.5, base * 2.01].map((f, i) => {
      const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07 + i * 0.05; lg.gain.value = f * 0.01;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); o.connect(g); o.start(t);
      return o;
    });
  }
  return {
    init, setDrone,
    play: name => { try { sfx[name] && sfx[name](); } catch (e) { } },
    toggle() {
      muted = !muted; try { localStorage.setItem('abismo-mute', muted ? '1' : '0'); } catch (e) { }
      if (master) master.gain.value = muted ? 0 : 0.5; return muted;
    },
    get muted() { return muted; },
  };
})();
