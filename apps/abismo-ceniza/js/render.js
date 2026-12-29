// Dibujo isométrico procedural: baldosas, muros, criaturas, efectos y mapa.
'use strict';
G.render = (() => {
  let cv, ctx, W = 0, H = 0, VW = 0, VH = 0, Z = 1.35, DPR = 1, camX = 0, camY = 0, lm = null, lx = null, grain = null;
  const HW = 32, HH = 16; // medio ancho / medio alto de baldosa

  function init(canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    const resize = () => {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      Z = Math.min(W, H) < 560 ? 1.15 : 1.4; VW = W / Z; VH = H / Z;
    };
    resize(); window.addEventListener('resize', resize);
  }
  const iso = (x, y) => [(x - y) * HW, (x + y) * HH];
  // Pantalla -> mundo
  function screenToWorld(sx, sy) {
    const ix = (sx - W / 2) / Z + camX, iy = (sy - H / 2) / Z + camY;
    return [(ix / HW + iy / HH) / 2, (iy / HH - ix / HW) / 2];
  }
  function worldToScreen(x, y) { const [ix, iy] = iso(x, y); return [ix - camX + VW / 2, iy - camY + VH / 2]; }
  function toScreen(x, y) { const [vx, vy] = worldToScreen(x, y); return [vx * Z, vy * Z]; }

  const rgb = (c, k, add = [0, 0, 0]) => `rgb(${Math.min(255, c[0] * k + add[0]) | 0},${Math.min(255, c[1] * k + add[1]) | 0},${Math.min(255, c[2] * k + add[2]) | 0})`;

  function diamond(x, y) {
    ctx.beginPath(); ctx.moveTo(x, y - HH); ctx.lineTo(x + HW, y); ctx.lineTo(x, y + HH); ctx.lineTo(x - HW, y); ctx.closePath();
  }

  function shadeDiamond(sx, sy, b) {
    if (b >= 1) return;
    ctx.fillStyle = `rgba(0,0,0,${1 - b})`; diamond(sx, sy); ctx.fill();
  }
  function drawFloor(L, x, y, sx, sy, b, zone) {
    const t = L.get(x, y), v = G.hash(x, y, L.seed), zi = L.town ? 0 : G.zoneIndex(L.depth);
    if (t === G.TILE.WATER) {
      ctx.fillStyle = rgb([22, 40, 54], b * 1.2); diamond(sx, sy); ctx.fill();
      ctx.strokeStyle = `rgba(150,200,230,${0.25 * b})`; ctx.beginPath();
      const o = Math.sin(performance.now() / 600 + x + y) * 4; ctx.moveTo(sx - 12 + o, sy); ctx.lineTo(sx + 8 + o, sy); ctx.stroke();
      return;
    }
    if (L.town) {
      const road = (Math.abs(x - 31) < 2 && y > 14 && y < 50) || (Math.abs(y - 30) < 2 && x > 14 && x < 50);
      if (road) ctx.drawImage(G.tex.floor(4, (v * 4) | 0), sx - HW, sy - HH);
      else { ctx.fillStyle = v < 0.5 ? '#3a4a2a' : '#40522e'; diamond(sx, sy); ctx.fill(); }
      return;
    }
    ctx.drawImage(G.tex.floor(zi, (v * 4) | 0), sx - HW, sy - HH);
    if (t === G.TILE.DOWN || t === G.TILE.UP) {
      for (let i = 0; i < 4; i++) {
        const s2 = 1 - i * 0.2;
        ctx.fillStyle = t === G.TILE.DOWN ? `rgba(0,0,0,${0.35 + i * 0.18})` : `rgba(140,130,115,${0.5 - i * 0.08})`;
        ctx.beginPath(); ctx.moveTo(sx, sy - HH * s2); ctx.lineTo(sx + HW * s2, sy); ctx.lineTo(sx, sy + HH * s2); ctx.lineTo(sx - HW * s2, sy); ctx.fill();
      }
    }
    shadeDiamond(sx, sy, b);
  }

  function drawWall(L, x, y, sx, sy, b, zone, low) {
    const v = G.hash(x, y, L.seed + 1);
    if (L.town) { // árboles o casas
      const house = (x >= 16 && x < 21 && y >= 16 && y < 20) || (x >= 40 && x < 46 && y >= 15 && y < 19) || (x >= 44 && x < 48 && y >= 28 && y < 34) || (x >= 16 && x < 22 && y >= 40 && y < 45) || (x >= 30 && x < 33 && y >= 16 && y < 19);
      if (!house) {
        ctx.fillStyle = '#3a2a1c'; ctx.fillRect(sx - 3, sy - 22, 6, 22);
        ctx.fillStyle = v < 0.5 ? '#2f4a2a' : '#365530';
        ctx.beginPath(); ctx.ellipse(sx, sy - 40, 20, 26, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(sx + 6, sy - 34, 12, 18, 0, 0, 7); ctx.fill();
        return;
      }
    }
    const h = low ? 12 : (L.town ? 52 : 60);
    const zi = L.town ? 4 : G.zoneIndex(L.depth);
    const img = G.tex.wall(zi, (v * 4) | 0, h);
    ctx.drawImage(img, sx - HW, sy - h - HH);
    if (b < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - b})`;
      ctx.beginPath(); ctx.moveTo(sx, sy - HH - h); ctx.lineTo(sx + HW, sy - h); ctx.lineTo(sx + HW, sy); ctx.lineTo(sx, sy + HH);
      ctx.lineTo(sx - HW, sy); ctx.lineTo(sx - HW, sy - h); ctx.closePath(); ctx.fill();
    }
  }

  // ---------------- Criaturas ----------------
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${Math.min(255, (n >> 16) * k) | 0},${Math.min(255, ((n >> 8) & 255) * k) | 0},${Math.min(255, (n & 255) * k) | 0})`;
  }

  function drawCreature(sx, sy, shape, col, size, anim, facing, b, flash, moving, atk, extra) {
    const s = size * 22, bob = moving ? Math.sin(anim * 10) * 2 : Math.sin(anim * 2) * 1;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(facing, 1);
    // sombra
    { const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.9); sg.addColorStop(0, 'rgba(0,0,0,.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.scale(1, 0.42); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, s * 0.9, 0, 7); ctx.fill(); ctx.restore(); }
    const vg = ctx.createRadialGradient(-s * 0.4, -s * 1.3, s * 0.1, 0, -s * 0.6, s * 1.7);
    vg.addColorStop(0, shade(col, 1.55)); vg.addColorStop(0.5, col); vg.addColorStop(1, shade(col, 0.35));
    const C = flash ? '#ffffff' : vg, D = flash ? '#ffffff' : shade(col, b * 0.6), E = flash ? '#fff' : `rgba(255,${(80 * b) | 0},40,${b})`;
    const legs = moving ? Math.sin(anim * 10) * s * 0.18 : 0, lunge = atk > 0 ? s * 0.25 : 0;
    ctx.fillStyle = C; ctx.strokeStyle = D; ctx.lineWidth = Math.max(2, s * 0.12); ctx.lineCap = 'round';
    switch (shape) {
      case 'skel': case 'zombie': case 'robe': case 'knight': case 'king': {
        ctx.restore(); ctx.save(); ctx.translate(sx, sy); ctx.scale(facing, 1);
        const o = { s: s * 1.12, anim, moving, swing: atk > 0 ? 1 - Math.min(1, atk / 0.35) : 0, flash, skin: '#c49a7a', body: col };
        const ai = extra && extra.ai;
        if (shape === 'skel') Object.assign(o, { skeleton: true, eyes: '#ff4a2a', weapon: ai === 'ranged' ? { kind: 'bow' } : { kind: 'blade' } });
        if (shape === 'zombie') Object.assign(o, { hunch: 0.35, skin: G.figure.sh(col, 1.25), body: col, legs: G.figure.sh(col, 0.6), eyes: '#d8e07a', hair: '#2a241c', weapon: extra && extra.boss ? { kind: 'axe', two: true } : null });
        if (shape === 'robe') Object.assign(o, { robe: true, hood: G.figure.sh(col, 0.75), eyes: ai === 'healer' ? '#8aff6a' : '#ffb04a', trim: '#8a6a30', weapon: { kind: 'staff', rarity: ai === 'healer' ? 'magic' : 'unique' } });
        if (shape === 'knight') Object.assign(o, { metal: col, helm: G.figure.sh(col, 1.1), legs: G.figure.sh(col, 0.8), boot: '#222', eyes: '#9ad8ff', weapon: { kind: 'blade' }, shieldCol: '#3a3c44', shieldRim: '#8a8c94', cape: '#3a1a1a' });
        if (shape === 'king') Object.assign(o, { metal: '#2c2624', helm: '#3a3230', legs: '#241e1c', boot: '#120e0c', cape: '#7a1a0c', crown: true, eyes: '#ffb03a', weapon: { kind: 'blade', two: true, rarity: 'unique' } });
        G.figure.draw(ctx, o);
        break;
      }
      case 'beast': {
        ctx.beginPath(); ctx.ellipse(0, -s * 0.55 + bob, s * 0.75, s * 0.35, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.7 + lunge, -s * 0.7 + bob, s * 0.3, s * 0.22, 0, 0, 7); ctx.fill();
        ctx.beginPath();
        for (const lx of [-0.45, -0.2, 0.2, 0.45]) { ctx.moveTo(s * lx, -s * 0.35); ctx.lineTo(s * lx + (lx < 0 ? legs : -legs), 0); }
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-s * 0.7, -s * 0.6 + bob); ctx.quadraticCurveTo(-s * 1.1, -s * 0.9, -s * 1.15, -s * 0.5); ctx.stroke();
        ctx.fillStyle = E; ctx.fillRect(s * 0.82 + lunge, -s * 0.78 + bob, s * 0.08, s * 0.08);
        break;
      }
      case 'spider': {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i - 1.5) * 0.45, w = Math.sin(anim * 12 + i) * (moving ? s * 0.1 : 0);
          ctx.moveTo(0, -s * 0.5); ctx.lineTo(-s * 0.7, -s * 0.9 + i * s * 0.25 + w); ctx.lineTo(-s * 1.05, i * s * 0.12);
          ctx.moveTo(0, -s * 0.5); ctx.lineTo(s * 0.7, -s * 0.9 + i * s * 0.25 - w); ctx.lineTo(s * 1.05, i * s * 0.12);
        }
        ctx.stroke();
        ctx.beginPath(); ctx.ellipse(-s * 0.25, -s * 0.55 + bob, s * 0.5, s * 0.38, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.35, -s * 0.5 + bob, s * 0.25, s * 0.2, 0, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(200,60,60,${b})`; ctx.fillRect(s * 0.42, -s * 0.58 + bob, s * 0.07, s * 0.07); ctx.fillRect(s * 0.5, -s * 0.52 + bob, s * 0.07, s * 0.07);
        break;
      }
      case 'moth': {
        const fl = Math.sin(anim * 22) * 0.6, y0 = -s * 1.6 + Math.sin(anim * 3) * 4;
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.ellipse(-s * 0.4, y0, s * 0.55, s * 0.3 * (1 + fl), -0.4, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.4, y0, s * 0.55, s * 0.3 * (1 - fl), 0.4, 0, 7); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = D; ctx.beginPath(); ctx.ellipse(0, y0, s * 0.15, s * 0.4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = E; ctx.fillRect(-s * 0.08, y0 - s * 0.35, s * 0.06, s * 0.06); ctx.fillRect(s * 0.03, y0 - s * 0.35, s * 0.06, s * 0.06);
        break;
      }
      case 'golem': {
        ctx.fillRect(-s * 0.35, -s * 0.6, s * 0.25, s * 0.6); ctx.fillRect(s * 0.1, -s * 0.6, s * 0.25, s * 0.6);
        ctx.fillRect(-s * 0.6, -s * 1.6 + bob, s * 1.2, s * 1.0);
        ctx.fillStyle = D; ctx.fillRect(-s * 0.85, -s * 1.5 + bob, s * 0.28, s * 0.9); ctx.fillRect(s * 0.6 + lunge, -s * 1.5 + bob, s * 0.28, s * 0.9);
        ctx.fillStyle = C; ctx.fillRect(-s * 0.25, -s * 1.95 + bob, s * 0.5, s * 0.38);
        ctx.fillStyle = `rgba(255,170,60,${b})`; ctx.fillRect(-s * 0.15, -s * 1.83 + bob, s * 0.3, s * 0.08);
        break;
      }
      case 'shroom': {
        const sw = Math.sin(anim * 4) * 0.08;
        ctx.fillStyle = shade('#d8ccb0', b); ctx.fillRect(-s * 0.18, -s * 0.8, s * 0.36, s * 0.8);
        ctx.fillStyle = C; ctx.beginPath(); ctx.ellipse(0, -s * 0.95, s * 0.7 * (1 + sw), s * 0.45, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = `rgba(255,230,240,${0.8 * b})`;
        for (const [dx, dy] of [[-0.3, -1.15], [0.2, -1.2], [0.4, -1.0]]) { ctx.beginPath(); ctx.arc(s * dx, s * dy, s * 0.08, 0, 7); ctx.fill(); }
        break;
      }
      case 'eye': {
        const y0 = -s * 1.5 + Math.sin(anim * 2) * 5;
        ctx.fillStyle = C; ctx.beginPath(); ctx.arc(0, y0, s * 0.6, 0, 7); ctx.fill();
        ctx.fillStyle = flash ? '#fff' : `rgba(120,30,40,${b})`; ctx.beginPath(); ctx.arc(s * 0.15, y0, s * 0.3, 0, 7); ctx.fill();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(s * 0.22, y0, s * 0.13, 0, 7); ctx.fill();
        ctx.strokeStyle = D; ctx.beginPath();
        for (let i = 0; i < 4; i++) { ctx.moveTo(-s * 0.3 + i * s * 0.2, y0 + s * 0.5); ctx.quadraticCurveTo(-s * 0.4 + i * s * 0.2 + Math.sin(anim * 5 + i) * 6, y0 + s, -s * 0.3 + i * s * 0.2, y0 + s * 1.3); }
        ctx.stroke();
        break;
      }
      case 'blob': {
        const sq = 1 + Math.sin(anim * 5) * 0.1;
        ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(0, -s * 0.4 * sq, s * 0.8 / sq, s * 0.45 * sq, 0, 0, 7); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = `rgba(255,255,200,${0.35 * b})`; ctx.beginPath(); ctx.ellipse(-s * 0.25, -s * 0.6 * sq, s * 0.2, s * 0.1, -0.4, 0, 7); ctx.fill();
        ctx.fillStyle = '#111'; ctx.fillRect(s * 0.2, -s * 0.55, s * 0.08, s * 0.1); ctx.fillRect(s * 0.38, -s * 0.55, s * 0.08, s * 0.1);
        break;
      }
      case 'heart': {
        const beat = 1 + Math.max(0, Math.sin(anim * 4)) * 0.12;
        ctx.strokeStyle = shade('#6a2a4a', b); ctx.lineWidth = 5; ctx.beginPath();
        for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; ctx.moveTo(0, -s * 0.8); ctx.quadraticCurveTo(Math.cos(a) * s * 1.2, -s * 0.5, Math.cos(a) * s * 1.5, Math.sin(a) * s * 0.4); }
        ctx.stroke();
        ctx.fillStyle = C; ctx.beginPath(); ctx.ellipse(0, -s * 1.0, s * 0.8 * beat, s * 0.75 * beat, 0, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(255,160,220,${0.5 * b})`; ctx.beginPath(); ctx.ellipse(-s * 0.2, -s * 1.2, s * 0.25, s * 0.18, 0, 0, 7); ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  function drawPlayer(p, sx, sy) {
    const fl = p.hurtFlash > 0.25, w = p.equip.w, arm = p.equip.a, heavy = arm && arm.ac >= 20;
    const o = { s: 25, anim: p.anim, moving: p.moving, swing: p.swing > 0 ? 1 - p.swing / 0.3 : 0, flash: fl, skin: '#d0a282' };
    const wp = w ? { kind: w.kind, two: w.two, rarity: w.rarity } : null;
    if (p.cls === 'mercenaria') Object.assign(o, { body: '#7a2a20', legs: '#3a2c22', boot: '#2a1c12', hair: '#3a2014', braid: true, metal: heavy ? '#8c8f98' : (arm ? '#6a4a30' : null) });
    if (p.cls === 'cazador') Object.assign(o, { body: '#44583a', legs: '#3a3024', boot: '#2a1e14', hood: '#33452c', faceShown: true, cape: '#2c3a26', metal: heavy ? '#7d8088' : null });
    if (p.cls === 'ocultista') Object.assign(o, { body: '#2e3266', robe: true, hood: '#262a56', faceShown: true, trim: '#c8a050', eyes: null });
    if (p.equip.h) { o.helm = '#868890'; o.hood = null; o.hair = null; }
    if (p.equip.s) { o.shieldCol = p.equip.s.rarity === 'unique' ? '#7a4a1a' : '#5a3e26'; o.shieldRim = p.equip.s.rarity === 'unique' ? '#e8b64a' : '#a8946a'; }
    o.weapon = wp;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(p.facing, 1);
    G.figure.draw(ctx, o);
    ctx.restore();
  }

  function drawProp(p, sx, sy, b, t) {
    ctx.save(); ctx.translate(sx, sy);
    const S = c => shade(c, b);
    switch (p.type) {
      case 'barrel':
        if (p.broken) { ctx.fillStyle = S('#4a3524'); ctx.fillRect(-10, -3, 7, 3); ctx.fillRect(3, -2, 8, 3); break; }
        if (p.var === 2) { // urna
          ctx.fillStyle = S('#7a6a58'); ctx.beginPath(); ctx.ellipse(0, -12, 9, 12, 0, 0, 7); ctx.fill();
          ctx.fillStyle = S('#5a4d40'); ctx.fillRect(-5, -26, 10, 4);
        } else {
          ctx.fillStyle = S('#6a4a2c'); ctx.fillRect(-10, -24, 20, 24);
          ctx.fillStyle = S('#3a2a1a'); ctx.fillRect(-10, -19, 20, 2); ctx.fillRect(-10, -7, 20, 2);
          ctx.fillStyle = S('#7d5a36'); ctx.beginPath(); ctx.ellipse(0, -24, 10, 4, 0, 0, 7); ctx.fill();
        }
        break;
      case 'chest':
        ctx.fillStyle = S('#5a3a1e'); ctx.fillRect(-14, -16, 28, 16);
        ctx.fillStyle = S(p.open ? '#2a1a0e' : '#6e4a26'); ctx.fillRect(-14, p.open ? -26 : -22, 28, p.open ? 8 : 7);
        ctx.fillStyle = S('#c9a46a'); ctx.fillRect(-2, -14, 4, 5);
        break;
      case 'altar': {
        ctx.fillStyle = S('#5a5560'); ctx.fillRect(-12, -18, 24, 18);
        ctx.fillStyle = S('#6e6a74'); ctx.fillRect(-14, -22, 28, 5);
        if (!p.used) {
          const c = { fuerza: '#ff6a4a', presteza: '#ffe08a', piel: '#8ad0ff', arcano: '#c08aff' }[p.kind];
          ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.arc(0, -30 + Math.sin(t * 3) * 2, 5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        }
        break;
      }
      case 'bones':
        ctx.strokeStyle = S('#bdb59c'); ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(-8, -2); ctx.lineTo(6, 2); ctx.moveTo(-3, 3); ctx.lineTo(4, -4); ctx.stroke();
        if (p.var === 0) { ctx.fillStyle = S('#cfc7ad'); ctx.beginPath(); ctx.arc(8, -3, 3.5, 0, 7); ctx.fill(); }
        break;
      case 'rubble':
        ctx.fillStyle = S('#4a4540'); for (let i = 0; i < 4; i++) ctx.fillRect(-9 + i * 5, -2 - (i % 2) * 3, 5, 4);
        break;
      case 'candle': {
        ctx.fillStyle = S('#d8d0b8'); ctx.fillRect(-2, -10, 4, 10);
        ctx.fillStyle = '#ffcf6a'; ctx.shadowColor = '#ff9a2a'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.ellipse(0, -13 + Math.sin(t * 9 + p.x) * 0.6, 2, 3.5, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        break;
      }
      case 'torch':
        ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-2, -34, 4, 34);
        ctx.fillStyle = '#ffb347'; ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 18;
        ctx.beginPath(); ctx.ellipse(0, -38 + Math.sin(t * 8 + p.y) * 1.2, 4, 7, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        break;
      case 'pillar': {
        const img = G.tex.pillar(G.zoneIndex(Math.max(1, G.game.L.depth)));
        ctx.drawImage(img, -22, -102);
        if (b < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - b})`; ctx.fillRect(-17, -96, 34, 98); }
        break;
      }
      case 'brazier': {
        ctx.fillStyle = '#1a1614'; ctx.fillRect(-2, -40, 4, 40);
        ctx.fillStyle = '#2a2420'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(0, -6); ctx.fill();
        ctx.fillStyle = S('#4a3a30'); ctx.beginPath(); ctx.moveTo(-11, -46); ctx.lineTo(11, -46); ctx.lineTo(6, -38); ctx.lineTo(-6, -38); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 5; i++) {
          const ph = t * 7 + i * 1.7 + p.x, fy = -50 - (ph % 1) * 14, fx = Math.sin(ph * 2.3) * 4;
          ctx.fillStyle = i % 2 ? 'rgba(255,190,70,.75)' : 'rgba(255,90,20,.6)';
          ctx.beginPath(); ctx.ellipse(fx, fy, 5 - (ph % 1) * 3, 8 - (ph % 1) * 4, 0, 0, 7); ctx.fill();
        }
        const gl = ctx.createRadialGradient(0, -48, 2, 0, -48, 40); gl.addColorStop(0, 'rgba(255,140,40,.35)'); gl.addColorStop(1, 'rgba(255,140,40,0)');
        ctx.fillStyle = gl; ctx.fillRect(-40, -88, 80, 80);
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'sarco': {
        const top = p.open ? '#2a2420' : '#5e5a58';
        ctx.fillStyle = S('#3e3a38'); ctx.beginPath(); ctx.moveTo(-26, -8); ctx.lineTo(4, 7); ctx.lineTo(4, -9); ctx.lineTo(-26, -24); ctx.fill();
        ctx.fillStyle = S('#4c4846'); ctx.beginPath(); ctx.moveTo(4, 7); ctx.lineTo(26, -4); ctx.lineTo(26, -20); ctx.lineTo(4, -9); ctx.fill();
        ctx.fillStyle = S(top); ctx.beginPath(); ctx.moveTo(-26, -24); ctx.lineTo(4, -9); ctx.lineTo(26, -20); ctx.lineTo(-4, -35); ctx.fill();
        if (!p.open) { ctx.strokeStyle = S('#7a7470'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-12, -28); ctx.lineTo(12, -16); ctx.moveTo(0, -31); ctx.lineTo(-2, -20); ctx.stroke(); }
        else { ctx.fillStyle = S('#5e5a58'); ctx.beginPath(); ctx.moveTo(-34, -14); ctx.lineTo(-4, 1); ctx.lineTo(4, -3); ctx.lineTo(-26, -18); ctx.fill(); }
        break;
      }
      case 'bonepile':
        ctx.fillStyle = S('#b8ae94');
        for (let i = 0; i < 9; i++) { const a = i * 2.1 + p.var; ctx.save(); ctx.rotate(a); ctx.fillRect(-1, -9, 2.5, 12); ctx.restore(); }
        ctx.fillStyle = S('#cfc5aa'); ctx.beginPath(); ctx.arc(4, -6, 4, 0, 7); ctx.arc(-6, -3, 3.5, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(3, -7, 1.5, 1.5); ctx.fillRect(5, -7, 1.5, 1.5);
        break;
      case 'grass':
        ctx.strokeStyle = '#4f6a36'; ctx.lineWidth = 1.5; ctx.beginPath();
        for (let i = -2; i <= 2; i++) { ctx.moveTo(i * 3, 0); ctx.lineTo(i * 4, -8 - (i & 1) * 3); } ctx.stroke(); break;
      case 'flower':
        ctx.fillStyle = ['#d8b84a', '#c86a8a', '#e0e0e0'][p.var % 3];
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-6 + i * 6, -4 - (i % 2) * 3, 2.5, 0, 7); ctx.fill(); }
        break;
    }
    ctx.restore();
  }

  function drawItem(fi, sx, sy, b, hover, showLabel) {
    const it = fi.item;
    ctx.save(); ctx.translate(sx, sy);
    const glow = it.rarity === 'unique' ? '#e8b64a' : it.rarity === 'magic' ? '#7aa8ff' : null;
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 12; }
    if (it.t === 'gold') {
      ctx.fillStyle = shade('#d8a83a', b);
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(-6 + i * 3, -2 - (i % 2) * 3, 4, 2, 0, 0, 7); ctx.fill(); }
    } else if (it.t === 'potion') {
      ctx.fillStyle = it.sub === 'life' ? '#b8202a' : it.sub === 'mana' ? '#2a4ab8' : '#c8a83a';
      ctx.beginPath(); ctx.arc(0, -6, 5, 0, 7); ctx.fill(); ctx.fillStyle = '#ccc'; ctx.fillRect(-1.5, -14, 3, 4);
    } else if (it.t === 'scroll' || it.t === 'tome') {
      ctx.fillStyle = it.t === 'tome' ? '#5a2a6a' : '#d8cca0'; ctx.fillRect(-7, -9, 14, 9);
    } else {
      ctx.strokeStyle = shade(it.rarity === 'unique' ? '#e8b64a' : '#bbbbbb', b); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-9, -2); ctx.lineTo(9, -10); ctx.stroke();
      if (it.t !== 'w') { ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(-6, -10, 12, 10); }
    }
    ctx.shadowBlur = 0;
    if (hover || showLabel) {
      ctx.font = '12px "Alegreya Sans", sans-serif';
      const w = ctx.measureText(it.name).width + 10;
      ctx.fillStyle = hover ? 'rgba(40,30,20,.92)' : 'rgba(0,0,0,.72)'; ctx.fillRect(-w / 2, -32, w, 17);
      ctx.fillStyle = it.t === 'gold' ? '#e8c060' : G.itemColor(it); ctx.textAlign = 'center'; ctx.fillText(it.name, 0, -19.5);
    }
    ctx.restore();
  }

  function drawEffect(e, sx, sy) {
    const k = e.t / e.life;
    ctx.save();
    switch (e.type) {
      case 'text':
        ctx.globalAlpha = 1 - k * k; ctx.font = `bold ${Math.round(14 * e.scale)}px "Alegreya Sans", sans-serif`; ctx.textAlign = 'center';
        ctx.fillStyle = '#000'; ctx.fillText(e.text, sx + 1, sy - 48 - k * 30 + 1); ctx.fillStyle = e.color; ctx.fillText(e.text, sx, sy - 48 - k * 30);
        break;
      case 'explosion': case 'nova': {
        const r = e.r * (e.type === 'nova' ? k : 0.4 + 0.6 * k);
        ctx.globalAlpha = (1 - k) * (e.type === 'nova' ? 0.9 : 0.7);
        ctx.strokeStyle = e.color; ctx.fillStyle = e.color; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(sx, sy, r * 45, r * 22.6, 0, 0, 7);
        if (e.type === 'nova') ctx.stroke(); else { ctx.globalAlpha *= 0.5; ctx.fill(); }
        break;
      }
      case 'bolt': {
        const [x2, y2] = worldToScreen(e.x2, e.y2);
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = e.color; ctx.lineWidth = 2.5; ctx.shadowColor = e.color; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(sx, sy - 25);
        for (let i = 1; i < 6; i++) ctx.lineTo(G.lerp(sx, x2, i / 6) + (Math.random() - 0.5) * 14, G.lerp(sy, y2, i / 6) - 25 + (Math.random() - 0.5) * 14);
        ctx.lineTo(x2, y2 - 25); ctx.stroke();
        break;
      }
      case 'cloud':
        ctx.globalAlpha = Math.min(1, (e.life - e.t)) * 0.35;
        ctx.fillStyle = e.owner === 'p' ? '#7fd04a' : '#a8c84a';
        for (let i = 0; i < 5; i++) {
          const a = i * 1.3 + e.t, ox = Math.cos(a) * 18, oy = Math.sin(a) * 8;
          ctx.beginPath(); ctx.ellipse(sx + ox, sy + oy - 6, 26, 14, 0, 0, 7); ctx.fill();
        }
        break;
    }
    ctx.restore();
  }

  function drawProjectile(pr, sx, sy) {
    ctx.save(); ctx.translate(sx, sy - 22);
    const [vx, vy] = iso(pr.vx, pr.vy), ang = Math.atan2(vy, vx);
    if (pr.kind === 'arrow') {
      ctx.rotate(ang); ctx.strokeStyle = '#d8cfa8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(8, 0); ctx.stroke();
      ctx.fillStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(5, -3); ctx.lineTo(5, 3); ctx.fill();
    } else {
      const c = { fire: '#ff7a1a', poison: '#8fd65a', bolt: '#bfe6ff' }[pr.kind] || '#fff';
      ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(0, 0, pr.kind === 'bolt' ? 4 : 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  // ---------------- Escena completa ----------------
  function draw(g, hover) {
    const L = g.L, p = g.player, zone = L.town ? G.ZONES[0] : G.zoneOf(L.depth), t = performance.now() / 1000;
    ctx.setTransform(DPR * Z, 0, 0, DPR * Z, 0, 0);
    ctx.fillStyle = L.town ? '#10140c' : '#050404'; ctx.fillRect(0, 0, VW, VH);
    const [px, py] = iso(p.x, p.y);
    camX = px; camY = py - 30;
    const R = L.town ? 22 : 15, cx = p.x | 0, cy = p.y | 0;
    const tx0 = cx - R, tx1 = cx + R, ty0 = cy - R, ty1 = cy + R;
    const bright = (x, y) => {
      if (!L.in(x, y)) return 0;
      const i = L.idx(x, y);
      if (L.town) return 1;
      const l = L.light[i];
      return l > 0 ? 1 : (L.explored[i] ? 0.5 : 0);
    };
    // Pasada 1: suelos y cadáveres
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
      if (!L.in(x, y) || (L.get(x, y) === G.TILE.WALL && !L.town)) continue;
      const b = bright(x, y); if (b <= 0) continue;
      const [sx, sy] = worldToScreen(x + 0.5, y + 0.5);
      if (sx < -70 || sx > VW + 70 || sy < -60 || sy > VH + 80) continue;
      drawFloor(L, x, y, sx, sy, b, zone);
    }
    for (const d of L.decals || []) {
      const b = bright(d.x | 0, d.y | 0); if (b <= 0.1) continue;
      const [sx, sy] = worldToScreen(d.x, d.y);
      ctx.globalAlpha = Math.min(1, b * 1.1); ctx.drawImage(G.tex.blood(d.v), sx - 24 * d.s, sy - 12 * d.s, 48 * d.s, 24 * d.s); ctx.globalAlpha = 1;
    }
    for (const c of L.corpses) {
      const b = bright(c.x | 0, c.y | 0); if (b <= 0.1) continue;
      const [sx, sy] = worldToScreen(c.x, c.y);
      ctx.fillStyle = `rgba(40,8,6,${0.55 * b})`; ctx.beginPath(); ctx.ellipse(sx, sy, 16 * c.size, 7 * c.size, 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = shade(c.col, b * 0.45); ctx.beginPath(); ctx.ellipse(sx + 2, sy - 3, 11 * c.size, 4 * c.size, -0.2, 0, 7); ctx.fill();
    }
    // Portales y piedras de paso
    const drawPortal = (x, y, col) => {
      const [sx, sy] = worldToScreen(x, y);
      ctx.save(); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 25; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.ellipse(sx, sy - 30, 15 + Math.sin(t * 3) * 1.5, 30, 0, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(sx, sy - 30, 5, 16, 0, 0, 7); ctx.fill(); ctx.restore();
    };
    // Pasada 2: objetos por diagonales (orden de profundidad)
    const buckets = new Map(), add = (d, f) => { if (!buckets.has(d)) buckets.set(d, []); buckets.get(d).push(f); };
    for (const pr of L.props) {
      if (pr.x < tx0 || pr.x > tx1 || pr.y < ty0 || pr.y > ty1) continue;
      add(pr.x + pr.y + 0.2, () => { const b = bright(pr.x, pr.y); if (b > 0) { const [sx, sy] = worldToScreen(pr.x + 0.5, pr.y + 0.5); drawProp(pr, sx, sy, b, t); } });
    }
    for (const fi of L.items) add(fi.x + fi.y - 0.9, () => {
      const b = bright(fi.x | 0, fi.y | 0); if (b <= 0.12) return;
      const [sx, sy] = worldToScreen(fi.x, fi.y); drawItem(fi, sx, sy, b, hover.item === fi, G.input.altHeld || fi.item.rarity === 'unique');
    });
    if (L.portal) add(L.portal.x + L.portal.y, () => drawPortal(L.portal.x, L.portal.y, '#6a8aff'));
    if (L.town) {
      if (g.portalBack) add(33 + 28, () => drawPortal(33.5, 28.5, '#6a8aff'));
      for (const [x, y, d] of L.stones) add(x + y, () => {
        const [sx, sy] = worldToScreen(x + 0.5, y + 0.5), on = p.stones.includes(d);
        ctx.fillStyle = on ? '#6a6f80' : '#4a4a4e'; ctx.fillRect(sx - 7, sy - 34, 14, 34);
        ctx.fillStyle = on ? '#9ad8ff' : '#2a2a2e'; ctx.fillRect(sx - 3, sy - 28, 6, 12);
        if (on) { ctx.fillStyle = '#e8e4d8'; ctx.font = '11px "Alegreya Sans",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Nivel ' + d, sx, sy - 40); }
      });
      for (const n of G.NPCS) add(n.x + n.y, () => {
        const [sx, sy] = worldToScreen(n.x + 0.5, n.y + 0.5);
        ctx.save(); ctx.translate(sx, sy); G.figure.draw(ctx, { s: 24, anim: t + n.x, robe: true, body: n.col, hood: G.figure.sh(n.col, 0.8), faceShown: true, skin: '#c99a78', trim: '#a08040' }); ctx.restore();
        ctx.font = '12px "Alegreya Sans",sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = hover.npc === n ? '#ffe08a' : '#e8e4d8'; ctx.fillText(n.n.split(',')[0], sx, sy - 52);
      });
    }
    for (const m of L.monsters) add(m.x + m.y, () => {
      const b = bright(m.x | 0, m.y | 0); if (b <= 0.12 && !L.town) return;
      const [sx, sy] = worldToScreen(m.x, m.y);
      let col = m.def.col;
      if (m.st.slow > 0) col = '#9cc8e8';
      drawCreature(sx, sy, m.def.shape, col, m.size, m.anim, m.facing, 1, m.flash > 0, m.moving, m.atk || 0, m.def);
      if (m.champion) { ctx.strokeStyle = 'rgba(120,160,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sx, sy, 18 * m.size, 8 * m.size, 0, 0, 7); ctx.stroke(); }
      if (hover.monster === m) { ctx.strokeStyle = 'rgba(255,80,60,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sx, sy, 20 * m.size, 9 * m.size, 0, 0, 7); ctx.stroke(); }
    });
    add(p.x + p.y, () => { const [sx, sy] = worldToScreen(p.x, p.y); if (!p.dead) drawPlayer(p, sx, sy); });
    for (const pr of L.projectiles) add(pr.x + pr.y, () => { const b = bright(pr.x | 0, pr.y | 0); if (b > 0 || L.town) { const [sx, sy] = worldToScreen(pr.x, pr.y); drawProjectile(pr, sx, sy); } });
    // Muros con orden de profundidad
    const pd = p.x + p.y;
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
      if (!L.in(x, y) || !L.isWallFace(x, y)) continue;
      const b = bright(x, y); if (b <= 0) continue;
      // Los muros delante del jugador se ven bajos para no taparlo
      const front = !L.town && x + y > pd - 0.5 && x + y < pd + 4 && Math.abs((x - y) - (p.x - p.y)) < 3.5;
      add(x + y + 1, () => { const [sx, sy] = worldToScreen(x + 0.5, y + 0.5); if (sx > -70 && sx < VW + 70 && sy > -60 && sy < VH + 120) drawWall(L, x, y, sx, sy, b, zone, front); });
    }
    [...buckets.keys()].sort((a, b) => a - b).forEach(k => buckets.get(k).forEach(f => f()));
    for (const e of L.effects) { const [sx, sy] = worldToScreen(e.x, e.y); drawEffect(e, sx, sy); }
    ctx.globalCompositeOperation = 'lighter';
    for (const q of L.particles || []) {
      const [sx, sy] = worldToScreen(q.x, q.y), k = 1 - q.t / q.life;
      ctx.fillStyle = q.c; ctx.globalAlpha = k * 0.8;
      ctx.beginPath(); ctx.arc(sx, sy - q.z, q.s * (0.5 + k * 0.5), 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    drawLight(L, p, t);
    if (p.hurtFlash > 0) { ctx.fillStyle = `rgba(140,0,0,${p.hurtFlash})`; ctx.fillRect(0, 0, VW, VH); }
    if (G.input.showMap) drawAutomap(L, p);
  }

  function drawLight(L, p, t) {
    if (!lm) { lm = document.createElement('canvas'); lx = lm.getContext('2d'); }
    if (lm.width !== cv.width || lm.height !== cv.height) { lm.width = cv.width; lm.height = cv.height; }
    lx.setTransform(DPR * Z, 0, 0, DPR * Z, 0, 0);
    lx.globalCompositeOperation = 'copy';
    lx.fillStyle = L.town ? 'rgba(14,10,30,.38)' : 'rgba(3,2,2,.93)'; lx.fillRect(0, 0, VW, VH);
    lx.globalCompositeOperation = 'destination-out';
    const glows = [];
    const hole = (x, y, r, a, glow) => {
      lx.save(); lx.translate(x, y); lx.scale(1, 0.7);
      const g = lx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.3, `rgba(0,0,0,${a * 0.9})`); g.addColorStop(0.65, `rgba(0,0,0,${a * 0.4})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      lx.fillStyle = g; lx.fillRect(-r, -r, r * 2, r * 2); lx.restore();
      if (glow) glows.push([x, y, r, glow]);
    };
    const fl = k => 1 + Math.sin(t * 11 + k) * 0.025 + Math.sin(t * 23 + k * 3) * 0.02;
    const [px, py] = worldToScreen(p.x, p.y);
    hole(px, py - 10, p.light * 38 * fl(0), 1, 'rgba(255,170,90,.07)');
    for (const pr of L.props) {
      if (!(pr.light || pr.type === 'torch')) continue;
      if (Math.abs(pr.x - p.x) > 16 || Math.abs(pr.y - p.y) > 16) continue;
      const i = L.idx(pr.x, pr.y); if (!L.town && !L.light[i]) continue;
      const [sx, sy] = worldToScreen(pr.x + 0.5, pr.y + 0.5);
      hole(sx, sy - 20, 150 * fl(pr.x * 7 + pr.y), 0.97, 'rgba(255,120,40,.22)');
    }
    for (const pr of L.projectiles) { const [sx, sy] = worldToScreen(pr.x, pr.y); hole(sx, sy - 20, pr.kind === 'fire' ? 110 : 70, 0.8, pr.kind === 'fire' ? 'rgba(255,110,30,.25)' : null); }
    for (const e of L.effects) if (e.type === 'explosion' || e.type === 'nova' || e.type === 'bolt') { const [sx, sy] = worldToScreen(e.x, e.y); hole(sx, sy - 10, 60 + (e.r || 1) * 50, 0.9, null); }
    if (L.portal) { const [sx, sy] = worldToScreen(L.portal.x, L.portal.y); hole(sx, sy - 30, 120, 0.9, 'rgba(90,120,255,.2)'); }
    lx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(lm, 0, 0); ctx.restore();
    // brillo cálido aditivo
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r, c] of glows) { const g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.8); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    ctx.globalCompositeOperation = 'source-over';
    // viñeta y grano de película
    const vg = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
    if (!grain) {
      grain = document.createElement('canvas'); grain.width = grain.height = 160;
      const gx = grain.getContext('2d'), im = gx.createImageData(160, 160);
      for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255 | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 22; }
      gx.putImageData(im, 0, 0); grain.pat = ctx.createPattern(grain, 'repeat');
    }
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.translate(-(Math.random() * 160 | 0), -(Math.random() * 160 | 0));
    ctx.fillStyle = grain.pat; ctx.fillRect(0, 0, VW + 160, VH + 160); ctx.restore();
  }

  function drawAutomap(L, p) {
    ctx.save(); ctx.globalAlpha = 0.85;
    const s = 5;
    const ox = VW / 2 - (p.x - p.y) * s, oy = VH / 2 - (p.x + p.y) * s / 2;
    ctx.lineWidth = 1.5;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (!L.explored[L.idx(x, y)]) continue;
      const t = L.get(x, y), sx = ox + (x - y) * s, sy = oy + (x + y) * s / 2;
      if (t === G.TILE.WALL) {
        if (!L.isWallFace(x, y)) continue;
        ctx.fillStyle = '#c9a46a'; ctx.fillRect(sx - 1.5, sy - 1, 3, 2);
      } else if (t === G.TILE.DOWN) { ctx.fillStyle = '#ff6a4a'; ctx.fillRect(sx - 3, sy - 3, 6, 6); }
      else if (t === G.TILE.UP) { ctx.fillStyle = '#6aff8a'; ctx.fillRect(sx - 3, sy - 3, 6, 6); }
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(VW / 2, VH / 2, 3.5, 0, 7); ctx.fill();
    ctx.restore();
  }

  return { init, draw, screenToWorld, worldToScreen: toScreen, get W() { return W; }, get H() { return H; } };
})();
