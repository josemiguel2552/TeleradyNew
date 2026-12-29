// Motor gráfico por imágenes pre-renderizadas. Misma interfaz que G.render:
// init(canvas), draw(game, hover), screenToWorld, worldToScreen, W, H.
// No modifica reglas de juego: solo lee el estado y lo dibuja.
'use strict';
G.render2 = (() => {
  const TW = 128, TH = 64, HW = 64, HH = 32;
  let cv, ctx, W = 0, H = 0, DPR = 1, Z = 1, camX = 0, camY = 0;
  let tmp, tx, lmc, lmx;
  const A = { img: {}, env: null, chars: null, ready: false };
  const anim = new WeakMap();   // estado visual por entidad (dirección, fase de paso)

  // ---------- carga de recursos ----------
  function loadImg(src) {
    if (A.img[src]) return A.img[src];
    const im = new Image(); im.src = 'assets/' + src; A.img[src] = im; return im;
  }
  function load() {
    const M = G.ASSETS; A.env = M.env; A.chars = M.chars;
    const list = [...M.env.floors, ...Object.values(M.env.walls), ...Object.values(M.env.low || {}), ...Object.values(M.env.wallv || {}), ...Object.values(M.env.walls2 || {})];
    for (const k in M.env.props) { const p = M.env.props[k]; if (p.img) list.push(p.img); if (p.frames) list.push(...p.frames); }
    for (const k in M.chars) list.push(M.chars[k].img);
    for (const k in (M.decals || {})) list.push(M.decals[k].img);
    A.fx = M.fx || {}; for (const k in A.fx) list.push(A.fx[k].img);
    return Promise.all(list.map(s => new Promise(r => { const im = loadImg(s); if (im.complete) r(); else { im.onload = r; im.onerror = r; } })))
      .then(() => { A.ready = true; });
  }

  function init(canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    tmp = document.createElement('canvas'); tx = tmp.getContext('2d');
    lmc = document.createElement('canvas'); lmx = lmc.getContext('2d');
    const resize = () => {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      Z = W < 700 ? 0.72 : Math.max(0.55, Math.min(1.35, Math.min(W / 1060, H / 600)));
    };
    resize(); window.addEventListener('resize', resize);
    return load();
  }

  const iso = (x, y) => [(x - y) * HW, (x + y) * HH];
  const VW = () => W / Z, VH = () => H / Z;
  function screenToWorld(sx, sy) {
    const ix = (sx - W / 2) / Z + camX, iy = (sy - H / 2) / Z + camY;
    return [(ix / HW + iy / HH) / 2, (iy / HH - ix / HW) / 2];
  }
  function w2v(x, y) { const [ix, iy] = iso(x, y); return [ix - camX + VW() / 2, iy - camY + VH() / 2]; }
  function worldToScreen(x, y) { const [vx, vy] = w2v(x, y); return [vx * Z, vy * Z]; }

  // ---------- iluminación ----------
  // Luz por casilla con oclusión de muros; 0 = negro absoluto.
  let LT = null, LW = 0, LX0 = 0, LY0 = 0, VIS = null, FL = null, WM = null, WT = null;
  // Rayo de luz entre dos puntos continuos: lo cortan muros y objetos macizos (columnas, sarcófagos)
  function clearRay(L, blk, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), n = Math.ceil(d / 0.2);
    const scx = ax | 0, scy = ay | 0, tcx = bx | 0, tcy = by | 0;
    for (let k = 1; k < n; k++) {
      const x = (ax + dx * k / n) | 0, y = (ay + dy * k / n) | 0;
      if ((x === scx && y === scy) || (x === tcx && y === tcy)) continue;
      if (L.get(x, y) === G.TILE.WALL || blk.has(y * 4096 + x)) return false;
    }
    return true;
  }
  function computeLight(L, p, t, x0, y0, x1, y1) {
    LW = x1 - x0 + 1; const LH = y1 - y0 + 1; LX0 = x0; LY0 = y0;
    if (!LT || LT.length < LW * LH) { LT = new Float32Array(LW * LH); WT = new Float32Array(LW * LH); VIS = new Uint8Array(LW * LH); FL = new Float32Array(LW * LH * 4); WM = new Float32Array(LW * LH * 4); }
    LT.fill(0); WT.fill(0); VIS.fill(0); FL.fill(0); WM.fill(0);
    const px = p.x, py = p.y, pcx = px | 0, pcy = py | 0;
    const blk = new Set();
    for (const pr of L.props) if (pr.solid && pr.occlude !== false) blk.add(pr.y * 4096 + pr.x);
    const src = [{ x: px, y: py, r: Math.min(6.2, 4.4 + (p.light || 7) * 0.18), i: 0.82, warm: 0.12 }];
    for (const pr of L.props) if (pr.light) {
      const k = 1 + Math.sin(t * 9 + pr.x * 3) * 0.05 + Math.sin(t * 23 + pr.y) * 0.035;
      src.push({ x: pr.lx != null ? pr.lx : pr.x + 0.5, y: pr.ly != null ? pr.ly : pr.y + 0.5, r: (pr.lr || 6.2) * k, i: (pr.li || 1.05) * k, warm: 1 });
    }
    for (const pr of L.projectiles) src.push({ x: pr.x, y: pr.y, r: 2.6, i: 0.9, warm: 0.6 });
    for (const e of L.effects) if (e.type === 'explosion' || e.type === 'nova') src.push({ x: e.x, y: e.y, r: 1.5 + (e.r || 1), i: Math.min(1, e.life * 3), warm: 0.5 });
    const wall = (x, y) => L.get(x, y) === G.TILE.WALL;
    const N4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!L.in(x, y)) continue;
      const i = (y - y0) * LW + (x - x0);
      const isW = wall(x, y);
      let vis = false;
      if (!isW) vis = G.los(L, pcx, pcy, x, y);
      else for (const [dx, dy] of N4) { const nx = x + dx, ny = y + dy; if (!wall(nx, ny) && L.in(nx, ny) && G.los(L, pcx, pcy, nx, ny)) { vis = true; break; } }
      if (!vis) continue;
      VIS[i] = 1;
      if (isW) {
        // muro: luz que llega a sus caras visibles (vecinas sur y este)
        let l = 0;
        for (const s of src) {
          let best = 0;
          for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy; if (wall(nx, ny)) continue;
            const fx = x + 0.5 + dx * 0.52, fy = y + 0.5 + dy * 0.52, d = Math.hypot(fx - s.x, fy - s.y);
            if (d >= s.r || !clearRay(L, blk, s.x, s.y, nx + 0.5, ny + 0.5)) continue;
            const f = 1 - d / s.r; best = Math.max(best, s.i * Math.pow(f, 1.7));
          }
          if (best > 0) l = Math.min(1, l + best * (1 - l) * 0.35 + (best > l ? (best - l) * 0.65 : 0));
          WT[i] = Math.max(WT[i], best * s.warm);
        }
        LT[i] = l; continue;
      }
      // suelo: cuatro muestras por casilla, para sombras suaves detrás de columnas y esquinas
      let sum = 0;
      for (let q = 0; q < 4; q++) {
        const qx = x + 0.25 + (q & 1) * 0.5, qy = y + 0.25 + (q >> 1) * 0.5;
        let l = 0, w = 0;
        for (const s of src) {
          const d = Math.hypot(qx - s.x, qy - s.y); if (d >= s.r) continue;
          if (!clearRay(L, blk, s.x, s.y, qx, qy)) continue;
          const f = 1 - d / s.r, v = s.i * Math.pow(f, 1.7);
          l = Math.min(1, l + v * (1 - l) * 0.35 + (v > l ? (v - l) * 0.65 : 0)); w = Math.max(w, v * s.warm);
        }
        FL[i * 4 + q] = l; WM[i * 4 + q] = w; sum += l; if (w > WT[i]) WT[i] = w;
      }
      LT[i] = sum / 4;
    }
  }
  function lightAt(x, y) {
    const cx = x - 0.5, cy = y - 0.5, x0 = Math.floor(cx), y0 = Math.floor(cy), fx = cx - x0, fy = cy - y0;
    const g = (a, b) => { const i = (b - LY0) * LW + (a - LX0); return a < LX0 || b < LY0 || a - LX0 >= LW || i >= LT.length ? 0 : LT[i]; };
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  }
  function warmAt(x, y) {
    const cx = x - 0.5, cy = y - 0.5, x0 = Math.floor(cx), y0 = Math.floor(cy), fx = cx - x0, fy = cy - y0;
    const g = (a, b) => { const i = (b - LY0) * LW + (a - LX0); return a < LX0 || b < LY0 || a - LX0 >= LW || i < 0 || i >= WT.length ? 0 : WT[i]; };
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  }
  const cellW = (x, y) => { const i = (y - LY0) * LW + (x - LX0); return x < LX0 || y < LY0 || x - LX0 >= LW || i < 0 || i >= WT.length ? 0 : WT[i]; };
  const cellL = (x, y) => { const i = (y - LY0) * LW + (x - LX0); return x < LX0 || y < LY0 || x - LX0 >= LW || i < 0 || i >= LT.length ? 0 : LT[i]; };
  const cellV = (x, y) => { const i = (y - LY0) * LW + (x - LX0); return x < LX0 || y < LY0 || x - LX0 >= LW || i < 0 || i >= VIS.length ? 0 : VIS[i]; };
  const shade = l => Math.min(1, Math.pow(1 - Math.min(1, l), 1.45) * 1.03);   // oscuridad aplicada

  // Dibuja una imagen oscurecida (darkL a la izquierda, darkR a la derecha) y con opacidad alpha.
  function drawLit(img, sx, sy, sw, sh, dx, dy, dL, dR, alpha = 1, warm = 0) {
    if (dL >= 0.995 && dR >= 0.995) return;
    if (dL < 0.01 && dR < 0.01 && alpha >= 1 && warm < 0.03) { ctx.drawImage(img, sx, sy, sw, sh, dx, dy, sw, sh); return; }
    const w = Math.ceil(sw), h = Math.ceil(sh);
    if (tmp.width < w || tmp.height < h) { tmp.width = Math.max(tmp.width, w); tmp.height = Math.max(tmp.height, h); }
    tx.globalCompositeOperation = 'copy'; tx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    tx.globalCompositeOperation = 'source-atop';
    if (Math.abs(dL - dR) < 0.02) tx.fillStyle = `rgba(4,3,2,${dL})`;
    else { const g = tx.createLinearGradient(sw * 0.2, 0, sw * 0.8, 0); g.addColorStop(0, `rgba(4,3,2,${dL})`); g.addColorStop(1, `rgba(4,3,2,${dR})`); tx.fillStyle = g; }
    tx.fillRect(0, 0, sw, sh);
    if (warm >= 0.03) { tx.fillStyle = `rgba(255,128,40,${Math.min(0.2, warm * 0.2)})`; tx.fillRect(0, 0, sw, sh); }
    ctx.globalAlpha = alpha; ctx.drawImage(tmp, 0, 0, sw, sh, dx, dy, sw, sh); ctx.globalAlpha = 1;
  }

  // ---------- personajes ----------
  const DIRS = 8;
  function dirOf(dx, dy) {  // vector de juego -> índice de dirección del sprite
    const th = Math.atan2(-dx, -dy);
    return ((Math.round(th / (Math.PI / 4)) % DIRS) + DIRS) % DIRS;
  }
  function spriteFor(e, isPlayer) {
    if (isPlayer) return 'warrior';
    if (e.sprite) return e.sprite;
    return e.def && e.def.shape === 'skel' ? 'skeleton_a' : null;
  }
  function animState(e) {
    let s = anim.get(e); if (!s) { s = { lx: e.x, ly: e.y, dir: 3, ph: 0 }; anim.set(e, s); }
    const dx = e.x - s.lx, dy = e.y - s.ly, d = Math.hypot(dx, dy);
    if (d > 0.002) { s.dir = dirOf(dx, dy); s.ph = (s.ph + d / 0.75) % 1; s.mv = 1; } else s.mv = Math.max(0, (s.mv || 0) - 0.2);
    s.lx = e.x; s.ly = e.y; return s;
  }
  function drawChar(key, dir, animName, f, sx, sy, light, alpha = 1, sc = 1, wm = 0) {
    const C = A.chars[key]; if (!C) return false;
    const img = A.img[C.img]; let col = 0;
    for (const a of C.order) { if (a === animName) break; col += C.anims[a]; }
    const n = C.anims[animName]; col += Math.max(0, Math.min(n - 1, f));
    const dk = shade(light);
    if (sc === 1) drawLit(img, col * C.fw, dir * C.fh, C.fw, C.fh, Math.round(sx - C.ax), Math.round(sy - C.ay), dk, dk, alpha, wm);
    else { ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc); drawLit(img, col * C.fw, dir * C.fh, C.fw, C.fh, -C.ax, -C.ay, dk, dk, alpha); ctx.restore(); }
    return true;
  }

  // ---------- dibujo principal ----------
  function draw(g, hover) {
    if (!A.ready) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height); return; }
    const L = g.L, p = g.player, t = performance.now() / 1000, now = performance.now();
    const [pix, piy] = iso(p.x, p.y), hudH = (document.getElementById('hud') || {}).offsetHeight || 0;
    camX = pix; camY = piy - 36 + hudH / 2 / Z;   // centrado en el área visible sobre el panel
    ctx.setTransform(DPR * Z, 0, 0, DPR * Z, 0, 0); ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW(), VH());
    const R = Math.ceil(Math.max(VW(), VH()) / HH / 2) + 3;
    const cx = p.x | 0, cy = p.y | 0, x0 = cx - R, x1 = cx + R, y0 = cy - R, y1 = cy + R;
    computeLight(L, p, t, x0, y0, x1, y1);
    const T = G.TILE, wall = (x, y) => L.get(x, y) === T.WALL;
    const onScreen = (sx, sy, m = 140) => sx > -m && sx < VW() + m && sy > -m && sy < VH() + 260;

    // 1) suelo (también bajo los muros con cara visible)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!L.in(x, y) || !cellV(x, y)) continue;
      const [sx, sy] = w2v(x + 0.5, y + 0.5); if (!onScreen(sx, sy)) continue;
      const N = A.env.floorN, fl = A.env.floors, img = A.img[fl[(((y % N) + N) % N) * N + (((x % N) + N) % N)]];
      ctx.drawImage(img, Math.round(sx - 66), Math.round(sy - 34));
    }
    // decales de suelo: sangre, restos
    for (const d of L.decals || []) {
      if (!cellV(d.x | 0, d.y | 0)) continue;
      const im = G.ASSETS.decals && A.img[G.ASSETS.decals['blood' + (d.v % 3)].img];
      const [sx, sy] = w2v(d.x, d.y);
      if (im) { const s = 0.6 + d.s * 0.35; ctx.drawImage(im, sx - im.width * s / 2, sy - im.height * s / 2, im.width * s, im.height * s); }
    }
    // cadáveres con animación de muerte
    const corpseDraw = [];
    for (const c of L.corpses) {
      if (!cellV(c.x | 0, c.y | 0)) continue;
      const key = c.sprite || (c.shape === 'skel' ? 'skeleton_a' : null); if (!key) continue;
      const n = A.chars[key].anims.death, f = Math.min(n - 1, Math.floor((now - (c.born || 0)) / 90));
      corpseDraw.push({ c, key, f, n });
    }
    // oscuridad del suelo: mapa de luz suavizado
    groundDarkness(L, x0, y0, x1, y1);
    for (const { c, key, f } of corpseDraw) { const [sx, sy] = w2v(c.x, c.y); drawChar(key, c.dir || 0, 'death', f, sx, sy, lightAt(c.x, c.y), 1, 1, warmAt(c.x, c.y)); }

    // 2) objetos erguidos ordenados por profundidad
    const items = [];
    const add = (depth, fn) => items.push([depth, fn]);
    const pd = p.x + p.y;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!L.in(x, y) || !wall(x, y) || !cellV(x, y)) continue;
      // sólo se une a muros con cara visible: los macizos interiores no forman almenas
      const wf = (a, b) => wall(a, b) && L.isWallFace(a, b);
      const mask = (wf(x, y - 1) ? 1 : 0) | (wf(x + 1, y) ? 2 : 0) | (wf(x, y + 1) ? 4 : 0) | (wf(x - 1, y) ? 8 : 0);
      add(x + y + 0.98, () => {
        const [sx, sy] = w2v(x + 0.5, y + 0.5); if (!onScreen(sx, sy)) return;
        // muro del lado de la cámara (sus caras visibles no dan a suelo visible): versión baja
        const outS = wall(x, y + 1) || !cellV(x, y + 1), outE = wall(x + 1, y) || !cellV(x + 1, y);
        const inN = !wall(x, y - 1) && cellV(x, y - 1), inW = !wall(x - 1, y) && cellV(x - 1, y);
        const low = outS && outE && (inN || inW || (!wall(x - 1, y - 1) && cellV(x - 1, y - 1)));
        let img = A.img[(low ? A.env.low : A.env.walls)[mask]];
        if (!low && A.env.walls2) { const ph = (((mask & 10) || !(mask & 5) ? x : y) % 4 + 4) % 4, w2 = A.env.walls2[mask + '_' + ph]; if (w2 && A.img[w2]) img = A.img[w2]; }
        if (!low) {
          // variantes: contrafuerte, nicho, ruina, cadenas, reja... (fijadas por el nivel o elegidas por posición)
          const key = x + ',' + y; let kind = L.wallDeco && L.wallDeco[key];
          const faceOk = mask === 10 ? !wall(x, y + 1) : mask === 5 ? !wall(x + 1, y) : false;
          if (kind == null && faceOk) { const hsh = ((x * 73856093) ^ (y * 19349663)) >>> 0; if (hsh % 100 < 20) kind = ['buttress', 'niche', 'ruin', 'buttress', 'banner', 'relief'][(hsh >> 8) % 6]; }
          if (kind) {
            const pr = A.env.props[kind], wv = A.env.wallv && A.env.wallv[mask + '_' + kind];
            if (pr) img = A.img[pr.img]; else if (wv && faceOk) img = A.img[wv];
          }
        }
        const lL = !wall(x, y + 1) ? cellL(x, y + 1) : cellL(x - 1, y + 1) * 0.6;
        const lR = !wall(x + 1, y) ? cellL(x + 1, y) : cellL(x + 1, y - 1) * 0.6;
        // muro entre la cámara y el jugador: se vuelve translúcido
        const [px2, py2] = w2v(p.x, p.y);
        const front = x + y > pd + 0.3 && Math.abs(sx - px2) < 92 && py2 < sy && py2 > sy - 170;
        drawLit(img, 0, 0, img.width, img.height, Math.round(sx - 68), Math.round(sy - 166), low ? shade(cellL(x - 1, y - 1) * 0.7) : shade(lL), low ? shade(cellL(x - 1, y - 1) * 0.7) : shade(lR), front && !low ? 0.32 : 1, low ? 0 : Math.max(cellW(x, y), cellW(x, y + 1), cellW(x + 1, y)));
      });
    }
    for (const pr of L.props) {
      if (pr.x < x0 || pr.x > x1 || pr.y < y0 || pr.y > y1) continue;
      const P = A.env.props[pr.sprite]; if (!P) continue;
      if (!cellV(pr.x, pr.y) && !pr.onWall) continue;
      add(pr.x + pr.y + (pr.onWall ? 0.99 : 0.5), () => {
        const [sx, sy] = w2v(pr.x + 0.5, pr.y + 0.5); if (!onScreen(sx, sy)) return;
        const img = A.img[P.img];
        const l = pr.onWall ? 0.9 : Math.max(pr.minLight || 0, lightAt(pr.x + 0.5, pr.y + 0.5), lightAt(pr.x + 1.05, pr.y + 0.6) * 0.9, lightAt(pr.x + 0.6, pr.y + 1.05) * 0.9, lightAt(pr.x - 0.05, pr.y + 0.5) * 0.7, lightAt(pr.x + 0.5, pr.y - 0.05) * 0.7);
        if (pr.sprite.startsWith('arch')) {
          const lL = cellL(pr.x, pr.y + 1) || cellL(pr.x, pr.y), lR = cellL(pr.x + 1, pr.y) || cellL(pr.x, pr.y);
          drawLit(img, 0, 0, img.width, img.height, Math.round(sx - P.ax), Math.round(sy - P.ay), shade(Math.max(lL, cellL(pr.x, pr.y))), shade(Math.max(lR, cellL(pr.x, pr.y))));
        } else if (pr.onWall) {
          const k = 1.5; ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k);
          drawLit(img, 0, 0, img.width, img.height, -P.ax, -P.ay, shade(l), shade(l)); ctx.restore();
          if (pr.light) flame(sx + (P.flame[0] - P.ax) * k, sy + (P.flame[1] - P.ay) * k, t + pr.x);
        } else {
          drawLit(img, 0, 0, img.width, img.height, Math.round(sx - P.ax), Math.round(sy - P.ay), shade(l), shade(l), 1, warmAt(pr.x + 0.5, pr.y + 0.5));
          if (hover.prop === pr) {
            const nm = { sarco: 'Sarcófago', altar: 'Altar', barrel: 'Barril', chest: 'Cofre' }[pr.type];
            if (nm) { ctx.font = '14px "IM Fell English SC",serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(nm, sx + 1, sy - P.ay + 18); ctx.fillStyle = '#e8d3a0'; ctx.fillText(nm, sx, sy - P.ay + 17); }
          }
        }
      });
    }
    // objetos en el suelo
    for (const fi of L.items) {
      if (!cellV(fi.x | 0, fi.y | 0)) continue;
      add(fi.x + fi.y - 0.3, () => drawFloorItem(fi, hover.item === fi, lightAt(fi.x, fi.y)));
    }
    // monstruos
    for (const m of L.monsters) {
      if (!cellV(m.x | 0, m.y | 0)) continue;
      add(m.x + m.y, () => {
        const s = animState(m), key = spriteFor(m); if (!key) return;
        m.dir = s.dir;
        const [sx, sy] = w2v(m.x, m.y), l = lightAt(m.x, m.y);
        let an = 'idle', f = Math.floor(t * 4 + (m.anim || 0)) % 4;
        const NA = A.chars[key].anims;
        if (m.atk > 0) { an = 'attack'; m.dir = s.dir = dirOf(p.x - m.x, p.y - m.y); f = Math.floor((1 - m.atk / 0.3) * NA.attack); }
        else if (m.flash > 0) { an = 'hit'; f = Math.floor((1 - m.flash / 0.15) * NA.hit); }
        else if (s.mv > 0.5) { an = 'walk'; f = Math.floor(s.ph * NA.walk); }
        if (hover.monster === m) { ctx.save(); ctx.globalAlpha = 0.5; ellipse(sx, sy, 26, 11, 'rgba(160,20,10,.9)'); ctx.restore(); }
        drawChar(key, s.dir, an, f, sx, sy, Math.max(l, 0.04), 1, 1, warmAt(m.x, m.y));
      });
    }
    // jugador
    add(p.x + p.y, () => {
      const s = animState(p), [sx, sy] = w2v(p.x, p.y), l = lightAt(p.x, p.y);
      if (p.target && p.target.m && p.swing > 0) s.dir = dirOf(p.target.m.x - p.x, p.target.m.y - p.y);
      let an = 'idle', f = Math.floor(t * 3) % 4;
      const NA = A.chars.warrior.anims;
      if (p.dead) { an = 'death'; f = NA.death - 1; }
      else if (p.swing > 0) { an = 'attack'; f = Math.floor((1 - p.swing / 0.3) * NA.attack); }
      else if (p.hurtFlash > 0.04) { an = 'hit'; f = Math.floor((1 - p.hurtFlash / 0.25) * NA.hit); }
      else if (s.mv > 0.5) { an = 'walk'; f = Math.floor(s.ph * NA.walk); }
      drawChar('warrior', s.dir, an, f, sx, sy, Math.max(l, 0.55), 1, 1, warmAt(p.x, p.y));
    });
    for (const pr of L.projectiles) add(pr.x + pr.y, () => drawProjectile(pr, t));
    items.sort((a, b) => a[0] - b[0]); for (const [, fn] of items) fn();

    // 3) efectos pre-renderizados (onda, explosión, nube, rayo) y textos de combate
    for (const e of L.effects) {
      const [sx, sy] = w2v(e.x, e.y), k = Math.min(0.999, e.t / (e.life || 1));
      if (e.type === 'text') { ctx.font = 'bold 15px "IM Fell English SC",serif'; ctx.textAlign = 'center'; ctx.fillStyle = e.color || '#e8d8b0'; ctx.globalAlpha = Math.min(1, (1 - k) * 2.5); ctx.fillText(e.text, sx, sy - 100 - k * 30); ctx.globalAlpha = 1; }
      else if (e.type === 'nova') drawFx('nova', k, sx, sy, (e.r || 1) / A.fx.nova.r, e.color || '#d9c8a0', 1);
      else if (e.type === 'explosion') drawFx('explosion', k, sx, sy, (e.r || 1.5) / A.fx.explosion.r, e.color && e.color !== '#ff7a1a' && e.color !== '#ff8a2a' && e.color !== '#ff5a2a' ? e.color : null, 1);
      else if (e.type === 'cloud') { const f = (t * 6) % 1; drawFx('cloud', f, sx, sy, (e.r || 1.6) / A.fx.cloud.r, null, Math.min(1, (e.life - e.t) * 1.5, e.t * 3) * 0.6); }
      else if (e.type === 'bolt') drawBolt(e, k);
    }
    // 4) acabado: viñeta, tinte cálido, grano
    finish();
    if (p.hurtFlash > 0) { ctx.fillStyle = `rgba(120,0,0,${p.hurtFlash * 0.6})`; ctx.fillRect(0, 0, VW(), VH()); }
    if (G.input && G.input.showMap) automap(L, p);
  }

  // ---------- efectos ----------
  let fxc = null, fxx = null;
  function tinted(img, sx, sy, w, h, col) {   // copia teñida (multiplicada) de un fotograma
    if (!fxc) { fxc = document.createElement('canvas'); fxx = fxc.getContext('2d'); }
    if (fxc.width < w || fxc.height < h) { fxc.width = Math.max(fxc.width, w); fxc.height = Math.max(fxc.height, h); }
    fxx.globalCompositeOperation = 'copy'; fxx.drawImage(img, sx, sy, w, h, 0, 0, w, h);
    fxx.globalCompositeOperation = 'multiply'; fxx.fillStyle = col; fxx.fillRect(0, 0, w, h);
    fxx.globalCompositeOperation = 'destination-in'; fxx.drawImage(img, sx, sy, w, h, 0, 0, w, h);
    return fxc;
  }
  function drawFx(key, k, x, y, sc, col, alpha, rot = 0) {
    const F = A.fx[key]; if (!F) return;
    const img = A.img[F.img], i = Math.min(F.n - 1, Math.floor(k * F.n));
    let src = img, sx = i * F.fw, sy = 0;
    if (col) { src = tinted(img, sx, 0, F.fw, F.fh, col); sx = 0; }
    ctx.save(); ctx.globalCompositeOperation = F.blend === 'lighter' ? 'lighter' : 'source-over'; ctx.globalAlpha = alpha;
    ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(sc, sc);
    ctx.drawImage(src, sx, sy, F.fw, F.fh, -F.ax, -F.ay, F.fw, F.fh);
    ctx.restore();
  }
  const PROJ_TINT = { poison: '#7fe04a', bolt: '#9fd0ff' };
  function drawProjectile(pr, t) {
    const [sx, sy] = w2v(pr.x, pr.y), vx = (pr.vx - pr.vy) * HW, vy = (pr.vx + pr.vy) * HH, ang = Math.atan2(vy, vx);
    if (pr.kind === 'arrow' && A.fx.arrow) {
      const F = A.fx.arrow, a = Math.atan2(-pr.vy, pr.vx), d = ((Math.round(a / (Math.PI * 2 / F.dirs)) % F.dirs) + F.dirs) % F.dirs;
      const l = Math.max(0.35, lightAt(pr.x, pr.y)), img = A.img[F.img];
      drawLit(img, d * F.fw, 0, F.fw, F.fh, Math.round(sx - F.ax), Math.round(sy - 39 - F.ay), shade(l), shade(l));
      return;
    }
    const F = A.fx.fireball; if (!F) return;
    const k = ((t * 12 + pr.x) % F.n) / F.n, sc = pr.kind === 'fire' ? 1 : 0.75;
    drawFx('fireball', k, sx, sy - 35, sc, PROJ_TINT[pr.kind] || null, 1, ang);
    glow(sx, sy - 35, 26 * sc, pr.kind === 'fire' ? '255,120,30' : pr.kind === 'poison' ? '110,220,60' : '140,190,255', 0.5);
  }
  function drawBolt(e, k) {
    const [ax, ay] = w2v(e.x, e.y), [bx, by] = w2v(e.x2, e.y2);
    const rnd = (i) => { const v = Math.sin(i * 91.7 + e.x * 13.1 + Math.floor(k * 6) * 7.3) * 43758.5; return v - Math.floor(v) - 0.5; };
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [wd, al, colr] of [[7, 0.18, '120,170,255'], [3, 0.55, '170,210,255'], [1.2, 1, '240,248,255']]) {
      ctx.strokeStyle = `rgba(${colr},${al * (1 - k)})`; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(ax, ay - 40);
      const n = 9; for (let i = 1; i < n; i++) { const f = i / n; ctx.lineTo(ax + (bx - ax) * f + rnd(i) * 26, ay - 40 + (by - ay) * f + rnd(i + 30) * 18); }
      ctx.lineTo(bx, by - 40); ctx.stroke();
    }
    ctx.restore(); glow(bx, by - 40, 30, '150,200,255', 1 - k);
  }
  function ellipse(x, y, rx, ry, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }
  function glow(x, y, r, rgb, a) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${0.55 * a})`); g.addColorStop(0.4, `rgba(${rgb},${0.18 * a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
  }
  function flame(x, y, t) {
    const F = A.env.props.flame, i = Math.floor(t * 12) % F.frames.length, im = A.img[F.frames[i]];
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(im, x - F.ax * 0.8, y - F.ay * 0.8 + 6, F.w * 0.8, F.h * 0.8);
    ctx.restore();
    glow(x, y - 10, 34 + Math.sin(t * 13) * 3, '255,130,40', 0.5);
  }
  function drawFloorItem(fi, hov, l) {
    const [sx, sy] = w2v(fi.x, fi.y), it = fi.item;
    const ic = G.ASSETS.icons && G.ASSETS.icons[G.iconKey ? G.iconKey(it) : ''];
    let im = ic && A.img[ic];
    if (ic && !im) { im = A.img[ic] = new Image(); im.src = 'assets/' + ic; }
    if (im && im.complete && im.naturalWidth) { drawLit(im, 0, 0, im.width, im.height, sx - im.width / 2, sy - im.height + 8, shade(Math.max(l, 0.3)), shade(Math.max(l, 0.3))); }
    else ellipse(sx, sy - 3, 6, 3, '#c8a050');
    if (hov || (G.input && G.input.altHeld) || it.rarity === 'unique') {
      const name = it.name || ''; ctx.font = '13px "IM Fell English SC",serif'; ctx.textAlign = 'center';
      const w = ctx.measureText(name).width + 10; ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(sx - w / 2, sy - 44, w, 17);
      ctx.fillStyle = G.itemColor ? G.itemColor(it) : '#ddd'; ctx.fillText(name, sx, sy - 31);
    }
  }

  // Oscuridad del suelo: casillas en un lienzo pequeño, escaladas con suavizado.
  let wmc = null, wmx = null;
  function groundDarkness(L, x0, y0, x1, y1) {
    const s = 1 / 8, w = Math.ceil(VW() * s) + 2, h = Math.ceil(VH() * s) + 2;
    if (lmc.width !== w || lmc.height !== h) { lmc.width = w; lmc.height = h; }
    if (!wmc) { wmc = document.createElement('canvas'); wmx = wmc.getContext('2d'); }
    if (wmc.width !== w || wmc.height !== h) { wmc.width = w; wmc.height = h; }
    lmx.setTransform(1, 0, 0, 1, 0, 0); lmx.globalCompositeOperation = 'copy'; lmx.fillStyle = 'rgba(0,0,0,1)'; lmx.fillRect(0, 0, w, h);
    wmx.setTransform(1, 0, 0, 1, 0, 0); wmx.clearRect(0, 0, w, h);
    lmx.setTransform(s, 0, 0, s, 0, 0); wmx.setTransform(s, 0, 0, s, 0, 0);
    lmx.globalCompositeOperation = 'destination-out';
    const qw = HW / 2 + 1, qh = HH / 2 + 0.5;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!cellV(x, y) || L.get(x, y) === G.TILE.WALL) continue;
      const i = (y - LY0) * LW + (x - LX0);
      for (let q = 0; q < 4; q++) {
        const [sx, sy] = w2v(x + 0.25 + (q & 1) * 0.5, y + 0.25 + (q >> 1) * 0.5);
        const a = 1 - shade(FL[i * 4 + q]);
        if (a > 0.004) { lmx.fillStyle = `rgba(0,0,0,${a})`; lmx.beginPath(); lmx.moveTo(sx, sy - qh); lmx.lineTo(sx + qw, sy); lmx.lineTo(sx, sy + qh); lmx.lineTo(sx - qw, sy); lmx.closePath(); lmx.fill(); }
        const wv = WM[i * 4 + q];
        if (wv > 0.02) { wmx.fillStyle = `rgba(255,120,30,${Math.min(1, wv)})`; wmx.beginPath(); wmx.moveTo(sx, sy - qh); wmx.lineTo(sx + qw, sy); wmx.lineTo(sx, sy + qh); wmx.lineTo(sx - qw, sy); wmx.closePath(); wmx.fill(); }
      }
    }
    lmx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    // calidez de las antorchas: tiñe el suelo iluminado, sin halos (se aplica antes de oscurecer)
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.38; ctx.filter = 'blur(5px)';
    ctx.drawImage(wmc, 0, 0, w, h, 0, 0, w / s, h / s);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.filter = 'blur(5px)';
    ctx.drawImage(lmc, 0, 0, w, h, 0, 0, w / s, h / s);
    ctx.filter = 'none'; ctx.restore();
  }

  let grain = null;
  function finish() {
    const vw = VW(), vh = VH();
    const vg = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, vw, vh);
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(255,236,214)'; ctx.fillRect(0, 0, vw, vh); ctx.restore();
    if (!grain) {
      grain = document.createElement('canvas'); grain.width = grain.height = 128;
      const gx = grain.getContext('2d'), im = gx.createImageData(128, 128);
      for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255 | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 18; }
      gx.putImageData(im, 0, 0); grain.pat = ctx.createPattern(grain, 'repeat');
    }
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.translate(-(Math.random() * 128 | 0), -(Math.random() * 128 | 0));
    ctx.fillStyle = grain.pat; ctx.fillRect(0, 0, vw + 128, vh + 128); ctx.restore();
  }

  function automap(L, p) {
    ctx.save(); ctx.globalAlpha = 0.8;
    const s = 6, vw = VW(), vh = VH(), ox = vw / 2 - (p.x - p.y) * s, oy = vh / 2 - (p.x + p.y) * s / 2;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (!L.explored[L.idx(x, y)] || L.get(x, y) !== G.TILE.WALL || !L.isWallFace(x, y)) continue;
      ctx.fillStyle = '#a88a5a'; ctx.fillRect(ox + (x - y) * s - 2, oy + (x + y) * s / 2 - 1, 4, 2);
    }
    ctx.fillStyle = '#e8d8b0'; ctx.beginPath(); ctx.arc(vw / 2, vh / 2, 3, 0, 7); ctx.fill(); ctx.restore();
  }

  return { init, draw, screenToWorld, worldToScreen, get W() { return W; }, get H() { return H; }, get ready() { return A.ready; } };
})();
