// Texturas procedurales pre-renderizadas: adoquines, bloques de muro y columnas.
'use strict';
G.tex = (() => {
  const cache = {};
  const S = 48; // lado de la textura cuadrada de una baldosa
  const PAL = [ // piedra base, variación, mortero
    { stone: [74, 74, 78], vary: 18, mortar: [24, 23, 24], wall: [82, 80, 82] },     // criptas: pizarra gris
    { stone: [86, 70, 54], vary: 16, mortar: [30, 22, 16], wall: [92, 74, 56] },     // minas: roca parda
    { stone: [58, 72, 62], vary: 14, mortar: [18, 26, 20], wall: [64, 80, 70] },     // gruta: roca musgosa
    { stone: [78, 62, 60], vary: 16, mortar: [26, 18, 18], wall: [86, 70, 66] },     // ciudadela: losas rojizas
    { stone: [104, 96, 84], vary: 14, mortar: [50, 44, 36], wall: [118, 98, 74] },   // aldea: camino
  ];
  const c2 = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const col = (c, d = 0) => `rgb(${G.clamp(c[0] + d, 0, 255)},${G.clamp(c[1] + d, 0, 255)},${G.clamp(c[2] + d, 0, 255)})`;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function stone(ctx, x, y, w, h, base, rng, P) {
    const d = (rng() - 0.5) * P.vary * 2;
    rr(ctx, x + 1, y + 1, w - 2, h - 2, 3);
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, col(base, d + 14)); g.addColorStop(0.5, col(base, d)); g.addColorStop(1, col(base, d - 16));
    ctx.fillStyle = g; ctx.fill();
    // brillo y sombra del borde
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.stroke();
    // motas y grietas
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.12 + rng() * 0.15})`;
      ctx.fillRect(x + 2 + rng() * (w - 4), y + 2 + rng() * (h - 4), 1 + rng() * 2, 1);
    }
    if (rng() < 0.2) { ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h * rng()); ctx.lineTo(x + w * 0.5, y + h * 0.5); ctx.lineTo(x + w * 0.8, y + h * rng()); ctx.stroke(); }
  }

  // Textura cuadrada de suelo
  function floorSquare(zi, v) {
    const P = PAL[zi], rng = G.rng(1000 + zi * 31 + v), c = c2(S, S), x = c.getContext('2d');
    x.fillStyle = col(P.mortar); x.fillRect(0, 0, S, S);
    if (zi === 2) { // roca irregular
      for (let i = 0; i < 9; i++) { const w = 12 + rng() * 14, h = 10 + rng() * 12; stone(x, rng() * (S - w), rng() * (S - h), w, h, P.stone, rng, P); }
    } else if (zi === 3) { // losas grandes
      stone(x, 0, 0, 24, 24, P.stone, rng, P); stone(x, 24, 0, 24, 24, P.stone, rng, P);
      stone(x, 0, 24, 24, 24, P.stone, rng, P); stone(x, 24, 24, 24, 24, P.stone, rng, P);
    } else { // adoquines en hileras desplazadas
      const rows = 4, rh = S / rows;
      for (let r = 0; r < rows; r++) {
        let xx = r % 2 ? -rh * 0.6 : 0;
        while (xx < S) { const w = rh * (1 + rng() * 0.8); stone(x, xx, r * rh, w, rh, P.stone, rng, P); xx += w; }
      }
    }
    if (zi === 1 && v % 2) { x.fillStyle = 'rgba(60,40,20,.35)'; x.fillRect(0, 0, S, S); }
    // suciedad
    for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(0,0,0,${rng() * 0.18})`; x.beginPath(); x.arc(rng() * S, rng() * S, 2 + rng() * 6, 0, 7); x.fill(); }
    return c;
  }
  // Proyecta una textura cuadrada a un rombo isométrico 64x32
  function toIso(sq) {
    const c = c2(64, 32), x = c.getContext('2d');
    x.setTransform(32 / S, 16 / S, -32 / S, 16 / S, 32, 0); x.drawImage(sq, 0, 0);
    return c;
  }
  function floor(zi, v) {
    const k = `f${zi}_${v}`; if (!cache[k]) cache[k] = toIso(floorSquare(zi, v));
    return cache[k];
  }
  // Textura de cara de muro (bloques)
  function wallFace(zi, v, h) {
    const P = PAL[zi], rng = G.rng(5000 + zi * 17 + v), c = c2(32, h), x = c.getContext('2d');
    x.fillStyle = col(P.mortar); x.fillRect(0, 0, 32, h);
    const bh = 9;
    for (let r = 0; r * bh < h; r++) {
      let xx = r % 2 ? -8 : 0;
      while (xx < 32) { const w = 12 + rng() * 8; stone(x, xx, r * bh, w, bh, P.wall, rng, P); xx += w; }
    }
    return c;
  }
  // Bloque de muro completo: 64 x (h + 32), con la base en (32, h + 16)
  function wall(zi, v, h) {
    const k = `w${zi}_${v}_${h}`; if (cache[k]) return cache[k];
    const c = c2(64, h + 32), x = c.getContext('2d'), sx = 32, sy = h + 16;
    const L = wallFace(zi, v, h), R = wallFace(zi, v + 7, h);
    x.save(); x.setTransform(1, 0.5, 0, 1, sx - 32, sy - h - 16); x.drawImage(L, 0, 0); x.restore();
    x.save(); x.setTransform(1, -0.5, 0, 1, sx, sy + 16 - h); x.drawImage(R, 0, 0); x.restore();
    // sombreado de caras
    x.fillStyle = 'rgba(0,0,0,.42)'; x.beginPath(); x.moveTo(sx - 32, sy); x.lineTo(sx, sy + 16); x.lineTo(sx, sy + 16 - h); x.lineTo(sx - 32, sy - h); x.fill();
    x.fillStyle = 'rgba(0,0,0,.12)'; x.beginPath(); x.moveTo(sx + 32, sy); x.lineTo(sx, sy + 16); x.lineTo(sx, sy + 16 - h); x.lineTo(sx + 32, sy - h); x.fill();
    // remate superior
    const top = floor(zi, (v + 3) % 4);
    x.drawImage(top, sx - 32, sy - h - 16);
    x.fillStyle = 'rgba(255,255,255,.05)'; x.beginPath(); x.moveTo(sx, sy - h - 16); x.lineTo(sx + 32, sy - h); x.lineTo(sx, sy - h + 16); x.lineTo(sx - 32, sy - h); x.fill();
    // base oscura
    const g = x.createLinearGradient(0, sy - 10, 0, sy + 16); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
    x.fillStyle = g; x.beginPath(); x.moveTo(sx - 32, sy); x.lineTo(sx, sy + 16); x.lineTo(sx + 32, sy); x.lineTo(sx + 32, sy - 14); x.lineTo(sx, sy + 2); x.lineTo(sx - 32, sy - 14); x.fill();
    return cache[k] = c;
  }
  // Columna de piedra
  function pillar(zi) {
    const k = 'p' + zi; if (cache[k]) return cache[k];
    const P = PAL[zi], c = c2(44, 110), x = c.getContext('2d'), cx = 22;
    const g = x.createLinearGradient(cx - 11, 0, cx + 11, 0);
    g.addColorStop(0, col(P.wall, -40)); g.addColorStop(0.35, col(P.wall, 10)); g.addColorStop(0.7, col(P.wall, -10)); g.addColorStop(1, col(P.wall, -50));
    x.fillStyle = g; x.fillRect(cx - 10, 18, 20, 78);
    x.strokeStyle = 'rgba(0,0,0,.25)'; for (let y = 30; y < 96; y += 12) { x.beginPath(); x.moveTo(cx - 10, y); x.lineTo(cx + 10, y); x.stroke(); }
    const cap = (y, w) => {
      x.fillStyle = col(P.wall, 18); x.beginPath(); x.moveTo(cx, y - 7); x.lineTo(cx + w, y); x.lineTo(cx, y + 7); x.lineTo(cx - w, y); x.fill();
      x.fillStyle = col(P.wall, -30); x.beginPath(); x.moveTo(cx - w, y); x.lineTo(cx, y + 7); x.lineTo(cx, y + 13); x.lineTo(cx - w, y + 6); x.fill();
      x.fillStyle = col(P.wall, -12); x.beginPath(); x.moveTo(cx + w, y); x.lineTo(cx, y + 7); x.lineTo(cx, y + 13); x.lineTo(cx + w, y + 6); x.fill();
    };
    cap(10, 16); cap(96, 16);
    return cache[k] = c;
  }
  // Mancha de sangre
  function blood(v) {
    const k = 'b' + v; if (cache[k]) return cache[k];
    const c = c2(48, 24), x = c.getContext('2d'), rng = G.rng(900 + v);
    for (let i = 0; i < 9; i++) {
      x.fillStyle = `rgba(${90 + rng() * 50 | 0},6,6,${0.5 + rng() * 0.4})`;
      x.beginPath(); x.ellipse(24 + (rng() - 0.5) * 30, 12 + (rng() - 0.5) * 12, 2 + rng() * 8, 1 + rng() * 4, 0, 0, 7); x.fill();
    }
    return cache[k] = c;
  }
  return { floor, wall, pillar, blood };
})();
