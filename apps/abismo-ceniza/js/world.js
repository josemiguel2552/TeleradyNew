// Mundo: generación de niveles, aldea, búsqueda de caminos y línea de visión.
'use strict';
const T = G.TILE = { WALL: 0, FLOOR: 1, DOWN: 2, UP: 3, PORTAL: 4, STONE: 5, WATER: 6 };

class Level {
  constructor(depth, seed) {
    this.depth = depth; this.seed = seed; this.w = G.MAP; this.h = G.MAP;
    this.tiles = new Uint8Array(this.w * this.h);
    this.explored = new Uint8Array(this.w * this.h);
    this.light = new Float32Array(this.w * this.h);
    this.monsters = []; this.items = []; this.props = []; this.projectiles = []; this.effects = []; this.corpses = [];
    this.portal = null; this.bossDead = false;
  }
  idx(x, y) { return y * this.w + x; }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.in(x, y) ? this.tiles[y * this.w + x] : T.WALL; }
  set(x, y, v) { if (this.in(x, y)) this.tiles[y * this.w + x] = v; }
  walk(x, y) { const t = this.get(x, y); return t !== T.WALL && t !== T.WATER; }
  // ¿hay suelo caminable en coordenadas continuas?
  free(fx, fy) { return this.walk(Math.floor(fx), Math.floor(fy)); }
  // Bloqueo para props sólidos (barriles, cofres)
  solidAt(x, y) { return this.props.some(p => p.solid && !p.broken && p.x === x && p.y === y); }
  passable(x, y) { return this.walk(x, y) && !this.solidAt(x, y); }
  isWallFace(x, y) {
    if (this.get(x, y) !== T.WALL) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.walk(x + dx, y + dy)) return true;
    return false;
  }
}
G.Level = Level;

function carveRect(L, x0, y0, w, h, v = T.FLOOR) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) L.set(x, y, v);
}
function carveCorridor(L, ax, ay, bx, by, width, rng) {
  let x = ax, y = ay;
  const horizFirst = rng.chance(0.5);
  const step = (tx, ty) => {
    while (x !== tx || y !== ty) {
      if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y);
      carveRect(L, x, y, width, width);
    }
  };
  if (horizFirst) { step(bx, ay); step(bx, by); } else { step(ax, by); step(bx, by); }
}

function genRooms(L, rng, opts) {
  const rooms = [];
  for (let tries = 0; tries < 400 && rooms.length < opts.count; tries++) {
    const w = rng.int(opts.min, opts.max), h = rng.int(opts.min, opts.max);
    const x = rng.int(2, L.w - w - 3), y = rng.int(2, L.h - h - 3);
    if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  rooms.sort((a, b) => (a.cx + a.cy) - (b.cx + b.cy));
  for (const r of rooms) carveRect(L, r.x, r.y, r.w, r.h);
  for (let i = 1; i < rooms.length; i++) carveCorridor(L, rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy, opts.corr, rng);
  // Algunos bucles extra
  for (let i = 0; i < opts.loops; i++) {
    const a = rng.pick(rooms), b = rng.pick(rooms);
    if (a !== b) carveCorridor(L, a.cx, a.cy, b.cx, b.cy, opts.corr, rng);
  }
  if (opts.pillars) for (const r of rooms) {
    if (r.w >= 9 && r.h >= 9) for (let y = r.y + 2; y < r.y + r.h - 2; y += 3) for (let x = r.x + 2; x < r.x + r.w - 2; x += 3) {
      if (Math.abs(x - r.cx) > 1 || Math.abs(y - r.cy) > 1) L.set(x, y, T.WALL);
    }
  }
  if (opts.water) for (const r of rooms) {
    if (rng.chance(0.25) && r.w > 6 && r.h > 6) carveRect(L, r.x + 2, r.y + 2, r.w - 4, 2, T.WATER);
  }
  return rooms;
}

function genCaves(L, rng) {
  const W = L.w, H = L.h;
  let g = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) g[y * W + x] = rng() < 0.55 ? 1 : 0;
  for (let it = 0; it < 5; it++) {
    const n = new Uint8Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += g[(y + dy) * W + x + dx];
      n[y * W + x] = c >= 5 ? 1 : 0;
    }
    g = n;
  }
  for (let i = 0; i < W * H; i++) L.tiles[i] = g[i] ? T.FLOOR : T.WALL;
  // Quedarse con la región más grande
  const comp = new Int32Array(W * H).fill(-1); let best = -1, bestSize = 0, id = 0;
  for (let i = 0; i < W * H; i++) {
    if (L.tiles[i] !== T.FLOOR || comp[i] >= 0) continue;
    const q = [i]; comp[i] = id; let size = 0;
    while (q.length) {
      const c = q.pop(); size++;
      const cx = c % W, cy = (c / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, ni = ny * W + nx;
        if (L.in(nx, ny) && L.tiles[ni] === T.FLOOR && comp[ni] < 0) { comp[ni] = id; q.push(ni); }
      }
    }
    if (size > bestSize) { bestSize = size; best = id; }
    id++;
  }
  for (let i = 0; i < W * H; i++) if (L.tiles[i] === T.FLOOR && comp[i] !== best) L.tiles[i] = T.WALL;
  // Pozas decorativas de agua
  for (let i = 0; i < 6; i++) {
    const x = rng.int(4, W - 6), y = rng.int(4, H - 6);
    if (L.get(x, y) === T.FLOOR) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) {
      let ok = true;
      for (let ey = -1; ey <= 1; ey++) for (let ex = -1; ex <= 1; ex++) if (L.get(x + dx + ex, y + dy + ey) === T.WALL) ok = false;
      if (ok) L.set(x + dx, y + dy, T.WATER);
    }
  }
}

// BFS de distancias desde un punto
G.bfs = function (L, sx, sy) {
  const d = new Int32Array(L.w * L.h).fill(-1), q = [L.idx(sx, sy)]; d[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % L.w, cy = (c / L.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!L.walk(nx, ny)) continue;
      const ni = L.idx(nx, ny);
      if (d[ni] < 0) { d[ni] = d[c] + 1; q.push(ni); }
    }
  }
  return d;
};

function openSpot(L, x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (L.get(x + dx, y + dy) !== T.FLOOR) return false;
  return true;
}

G.generateLevel = function (depth) {
  const seed = (G.R() * 1e9) | 0, rng = G.rng(seed);
  const L = new Level(depth, seed), zone = G.zoneOf(depth), zi = G.zoneIndex(depth);
  const bossLevel = depth % 6 === 0;
  let rooms = [];
  if (zone.gen === 'rooms') rooms = genRooms(L, rng, { count: 14, min: 4, max: 9, corr: 1, loops: 3 });
  else if (zone.gen === 'mines') rooms = genRooms(L, rng, { count: 11, min: 5, max: 10, corr: 2, loops: 4, water: true });
  else if (zone.gen === 'citadel') rooms = genRooms(L, rng, { count: 10, min: 7, max: 13, corr: 2, loops: 3, pillars: true });
  else genCaves(L, rng);

  // Punto de inicio
  let start;
  if (rooms.length) start = [rooms[0].cx, rooms[0].cy];
  else {
    const fl = []; for (let y = 2; y < L.h - 2; y++) for (let x = 2; x < L.w - 2; x++) if (openSpot(L, x, y)) fl.push([x, y]);
    start = fl.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]))[0];
  }
  const dist = G.bfs(L, start[0], start[1]);
  // Escalera de bajada en el punto alcanzable más lejano con espacio alrededor
  let far = null, fd = -1;
  for (let y = 2; y < L.h - 2; y++) for (let x = 2; x < L.w - 2; x++) {
    const d = dist[L.idx(x, y)];
    if (d > fd && openSpot(L, x, y)) { fd = d; far = [x, y]; }
  }
  L.set(start[0], start[1], T.UP); L.up = start;
  L.down = far;
  if (depth < G.MAX_DEPTH && !bossLevel) L.set(far[0], far[1], T.DOWN);
  L.bossLevel = bossLevel;

  // Monstruos
  const floors = [];
  for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
    const d = dist[L.idx(x, y)];
    if (L.get(x, y) === T.FLOOR && d > 7) floors.push([x, y, d]);
  }
  const packs = 11 + Math.min(8, depth >> 1);
  for (let p = 0; p < packs && floors.length; p++) {
    const [px, py] = rng.pick(floors);
    const type = rng.pick(zone.mon), n = G.MONSTERS[type].ai === 'exploder' ? rng.int(2, 3) : rng.int(2, 5);
    const champion = rng.chance(0.08 + depth * 0.004);
    for (let i = 0; i < n; i++) {
      const x = px + rng.int(-2, 2), y = py + rng.int(-2, 2);
      if (L.get(x, y) === T.FLOOR) L.monsters.push(G.makeMonster(type, depth, x + 0.5, y + 0.5, champion));
    }
  }
  if (bossLevel) {
    const b = G.makeMonster(zone.boss, depth, far[0] + 0.5, far[1] + 0.5);
    L.monsters.push(b); L.boss = b;
  }

  // Objetos de escenario: barriles/urnas, cofres, altares, huesos y velas
  for (let i = 0; i < 26; i++) {
    const [x, y] = rng.pick(floors.length ? floors : [start]);
    if (L.get(x, y) !== T.FLOOR || L.props.some(p => p.x === x && p.y === y)) continue;
    const r = rng();
    if (r < 0.6) L.props.push({ type: 'barrel', x, y, solid: true, var: rng.int(0, 2) });
    else if (r < 0.82) L.props.push({ type: 'chest', x, y, solid: true, gold: rng.chance(0.2) });
    else L.props.push({ type: 'altar', x, y, solid: true, kind: rng.pick(['fuerza', 'presteza', 'piel', 'arcano']) });
  }
  // Columnas en salas grandes, braseros junto a las paredes, sarcófagos y montones de huesos
  const free = (x, y) => L.get(x, y) === T.FLOOR && !L.props.some(p => p.x === x && p.y === y) && !(x === far[0] && y === far[1]);
  for (const r of rooms) {
    if (r.w >= 7 && r.h >= 7 && zone.gen !== 'citadel' && rng.chance(0.6)) {
      for (const [x, y] of [[r.x + 1, r.y + 1], [r.x + r.w - 2, r.y + 1], [r.x + 1, r.y + r.h - 2], [r.x + r.w - 2, r.y + r.h - 2]])
        if (free(x, y)) L.props.push({ type: 'pillar', x, y, solid: true });
    }
    if (rng.chance(0.7)) {
      const x = r.cx + rng.pick([-2, 2]), y = r.cy + rng.pick([-2, 2]);
      if (free(x, y)) L.props.push({ type: 'brazier', x, y, solid: true, light: true });
    }
    if (zone.gen === 'rooms' && rng.chance(0.3)) {
      const x = r.cx + rng.int(-1, 1), y = r.cy + rng.int(-1, 1);
      if (free(x, y)) L.props.push({ type: 'sarco', x, y, solid: true });
    }
  }
  if (!rooms.length) for (let i = 0; i < 14; i++) {
    const [x, y] = rng.pick(floors);
    if (free(x, y)) L.props.push({ type: 'brazier', x, y, solid: true, light: true });
  }
  for (let i = 0; i < 18; i++) {
    const [x, y] = rng.pick(floors);
    if (free(x, y)) L.props.push({ type: 'bonepile', x, y, solid: false, var: rng.int(0, 5) });
  }
  L.decals = [];
  for (let i = 0; i < 40; i++) {
    const [x, y] = rng.pick(floors); L.decals.push({ x: x + rng(), y: y + rng(), v: rng.int(0, 5), s: 0.8 + rng() * 0.8 });
  }
  for (let i = 0; i < 70; i++) {
    const x = rng.int(1, L.w - 2), y = rng.int(1, L.h - 2);
    if (L.get(x, y) === T.FLOOR) L.props.push({ type: rng.pick(['bones', 'bones', 'candle', 'rubble']), x, y, solid: false, var: rng.int(0, 3) });
  }
  return L;
};

// Aldea de Valdera
G.generateTown = function () {
  const L = new Level(0, 7), rng = G.rng(7);
  L.town = true;
  carveRect(L, 12, 12, 40, 40);
  // Casas (bloques de muro) y árboles en el borde
  const houses = [[16, 16, 5, 4], [40, 15, 6, 4], [44, 28, 4, 6], [16, 40, 6, 5], [30, 16, 3, 3]];
  for (const [x, y, w, h] of houses) carveRect(L, x, y, w, h, T.WALL);
  for (let i = 0; i < 40; i++) {
    const x = rng.int(13, 50), y = rng.int(13, 50);
    if (Math.abs(x - 30) > 8 || Math.abs(y - 30) > 8) if (rng.chance(0.4)) L.set(x, y, T.WALL);
  }
  // Pozo de la plaza
  L.set(30, 28, T.WATER); L.set(31, 28, T.WATER); L.set(30, 29, T.WATER); L.set(31, 29, T.WATER);
  // Entrada a las criptas
  carveRect(L, 38, 40, 4, 4); L.set(40, 42, T.DOWN); L.down = [40, 42];
  L.start = [30, 32];
  // Piedras de paso (se activan al vencer jefes)
  L.stones = [[24, 30, 7], [24, 32, 13], [24, 34, 19]];
  // Camino central
  L.path = true;
  for (let i = 0; i < 30; i++) {
    const x = rng.int(13, 50), y = rng.int(13, 50);
    if (L.get(x, y) === T.FLOOR) L.props.push({ type: rng.pick(['flower', 'grass', 'grass']), x, y, solid: false, var: rng.int(0, 3) });
  }
  for (const [x, y] of [[29, 26], [33, 26], [29, 31], [33, 31], [38, 39], [42, 39]]) L.props.push({ type: 'torch', x, y, solid: true });
  return L;
};

// ---------------- A* (8 direcciones, sin cortar esquinas) ----------------
G.findPath = function (L, sx, sy, tx, ty, maxNodes = 3000, allowTargetBlocked = true) {
  if (sx === tx && sy === ty) return [];
  const W = L.w, N = W * L.h;
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [], push = (i, f) => {
    heap.push([f, i]); let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break;[heap[p], heap[c]] = [heap[c], heap[p]]; c = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last; let c = 0;
      for (; ;) {
        const l = 2 * c + 1, r = l + 1; let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;[heap[m], heap[c]] = [heap[c], heap[m]]; c = m;
      }
    }
    return top[1];
  };
  const h = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy); };
  const s = sy * W + sx, t = ty * W + tx;
  g[s] = 0; push(s, h(sx, sy));
  let n = 0, bestI = s, bestH = h(sx, sy);
  while (heap.length && n++ < maxNodes) {
    const c = pop();
    if (closed[c]) continue; closed[c] = 1;
    if (c === t) { bestI = t; break; }
    const cx = c % W, cy = (c / W) | 0;
    const hc = h(cx, cy); if (hc < bestH) { bestH = hc; bestI = c; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy, ni = ny * W + nx;
      const isT = ni === t;
      if (!L.in(nx, ny) || (!L.passable(nx, ny) && !(isT && allowTargetBlocked && L.walk(nx, ny)))) continue;
      if (dx && dy && (!L.passable(cx + dx, cy) || !L.passable(cx, cy + dy))) continue;
      const ng = g[c] + (dx && dy ? 1.414 : 1);
      if (ng < g[ni]) { g[ni] = ng; from[ni] = c; push(ni, ng + h(nx, ny)); }
    }
  }
  const path = []; let c = bestI;
  while (c !== s && c >= 0) { path.push([c % W, (c / W) | 0]); c = from[c]; }
  return path.reverse();
};

// Línea de visión entre dos baldosas (Bresenham)
G.los = function (L, x0, y0, x1, y1) {
  x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  for (; ;) {
    if (x0 === x1 && y0 === y1) return true;
    if (L.get(x0, y0) === T.WALL) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
};

// Ilumina alrededor del jugador y marca lo explorado
G.updateLight = function (L, px, py, radius) {
  L.light.fill(0);
  if (L.town) { L.light.fill(1); L.explored.fill(1); return; }
  const R = Math.ceil(radius), cx = px | 0, cy = py | 0;
  for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
    if (!L.in(x, y)) continue;
    const d = G.dist(px, py, x + 0.5, y + 0.5);
    if (d > radius) continue;
    // Las paredes se ven si alguna baldosa vecina es visible
    let vis = G.los(L, cx, cy, x, y);
    if (!vis && L.get(x, y) === T.WALL) {
      const ox = Math.sign(cx - x), oy = Math.sign(cy - y);
      vis = (L.walk(x + ox, y) && G.los(L, cx, cy, x + ox, y)) || (L.walk(x, y + oy) && G.los(L, cx, cy, x, y + oy)) ||
        (L.walk(x + ox, y + oy) && G.los(L, cx, cy, x + ox, y + oy));
    }
    if (vis) {
      const i = L.idx(x, y);
      L.light[i] = Math.pow(1 - d / radius, 0.8);
      L.explored[i] = 1;
    }
  }
  // Braseros: iluminan su alrededor si el jugador puede ver esa zona
  const LR = 3.6;
  for (const p of L.props) {
    if (!p.light || G.dist(px, py, p.x, p.y) > radius + 6) continue;
    if (!G.los(L, cx, cy, p.x, p.y)) continue;
    for (let y = p.y - 4; y <= p.y + 4; y++) for (let x = p.x - 4; x <= p.x + 4; x++) {
      if (!L.in(x, y)) continue;
      const d = G.dist(p.x, p.y, x, y); if (d > LR) continue;
      if (!G.los(L, p.x, p.y, x, y) && L.get(x, y) !== T.WALL) continue;
      if (L.get(x, y) !== T.WALL && !G.los(L, cx, cy, x, y)) continue;
      const i = L.idx(x, y), l = 0.85 * (1 - d / LR);
      if (l > L.light[i]) L.light[i] = l;
      L.explored[i] = 1;
    }
  }
};
