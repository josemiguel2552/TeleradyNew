// Figuras humanoides con volumen: esqueleto articulado, sombreado, contorno y animación.
'use strict';
G.figure = (() => {
  const OUT = 'rgba(8,5,3,.9)';
  function sh(hex, k) {
    if (hex[0] !== '#') return hex;
    const n = parseInt(hex.length === 4 ? hex.slice(1).split('').map(c => c + c).join('') : hex.slice(1), 16);
    return `rgb(${Math.min(255, (n >> 16) * k) | 0},${Math.min(255, ((n >> 8) & 255) * k) | 0},${Math.min(255, (n & 255) * k) | 0})`;
  }
  // Segmento redondeado con contorno, color y brillo lateral
  function seg(c, x1, y1, x2, y2, w, col, flash) {
    c.lineCap = 'round';
    c.strokeStyle = OUT; c.lineWidth = w + 2.2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = flash ? '#f6f2ea' : col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    if (!flash && w > 3) {
      c.strokeStyle = sh(col, 1.45); c.globalAlpha = 0.45; c.lineWidth = w * 0.3;
      c.beginPath(); c.moveTo(x1 - w * 0.22, y1); c.lineTo(x2 - w * 0.22, y2); c.stroke(); c.globalAlpha = 1;
    }
  }
  function hgrad(c, x0, x1, col, flash) {
    if (flash) return '#f6f2ea';
    const g = c.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, sh(col, 1.4)); g.addColorStop(0.45, col); g.addColorStop(1, sh(col, 0.45));
    return g;
  }
  function rgrad(c, x, y, r, col, flash) {
    if (flash) return '#f6f2ea';
    const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, sh(col, 1.5)); g.addColorStop(0.55, col); g.addColorStop(1, sh(col, 0.4));
    return g;
  }
  function outlineFill(c, fill) { c.fillStyle = fill; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.6; c.stroke(); }

  // Pierna: cadera -> rodilla -> pie
  function leg(c, hx, hy, a, s, col, boot, flash, bone) {
    const L1 = s * 0.48, L2 = s * 0.5;
    const kx = hx + Math.sin(a) * L1, ky = hy + Math.cos(a) * L1;
    const bend = Math.max(0, -a) * 0.9 + 0.08;
    const fx = kx + Math.sin(a - bend) * L2, fy = Math.min(0, ky + Math.cos(a - bend) * L2);
    seg(c, hx, hy, kx, ky, bone ? s * 0.11 : s * 0.3, col, flash);
    seg(c, kx, ky, fx, fy, bone ? s * 0.1 : s * 0.25, boot || col, flash);
    if (!bone) { c.fillStyle = flash ? '#f6f2ea' : sh(boot || col, 0.8); c.beginPath(); c.ellipse(fx + s * 0.08, fy - s * 0.02, s * 0.17, s * 0.08, 0, 0, 7); c.fill(); }
  }
  // Brazo: hombro -> codo -> mano; devuelve la mano y el ángulo del antebrazo
  function arm(c, sx, sy, a1, a2, s, col, skin, flash, bone) {
    const L1 = s * 0.4, L2 = s * 0.38;
    const ex = sx + Math.sin(a1) * L1, ey = sy + Math.cos(a1) * L1;
    const hx = ex + Math.sin(a2) * L2, hy = ey + Math.cos(a2) * L2;
    seg(c, sx, sy, ex, ey, bone ? s * 0.1 : s * 0.24, col, flash);
    seg(c, ex, ey, hx, hy, bone ? s * 0.09 : s * 0.2, bone ? col : col, flash);
    c.fillStyle = flash ? '#f6f2ea' : skin; c.strokeStyle = OUT; c.lineWidth = 1.4;
    c.beginPath(); c.arc(hx, hy, s * (bone ? 0.08 : 0.11), 0, 7); c.fill(); c.stroke();
    return [hx, hy, a2];
  }

  function weapon(c, w, hx, hy, ang, s, flash) {
    if (!w) return;
    c.save(); c.translate(hx, hy);
    const glow = w.rarity === 'unique' ? '#ffb347' : w.rarity === 'magic' ? '#7aa0ff' : null;
    if (glow && !flash) { c.shadowColor = glow; c.shadowBlur = 12; }
    const metal = w.rarity === 'unique' ? '#e8c46a' : w.rarity === 'magic' ? '#c8d4ff' : '#c4c6cc';
    if (w.kind === 'bow') {
      c.rotate(-0.15);
      c.strokeStyle = OUT; c.lineWidth = 5; c.beginPath(); c.arc(-s * 0.15, 0, s * 0.8, -1.25, 1.25); c.stroke();
      c.strokeStyle = flash ? '#fff' : (w.rarity === 'unique' ? '#c89a3a' : '#7a4f28'); c.lineWidth = 3; c.beginPath(); c.arc(-s * 0.15, 0, s * 0.8, -1.25, 1.25); c.stroke();
      c.shadowBlur = 0; c.strokeStyle = 'rgba(230,225,210,.8)'; c.lineWidth = 1;
      const ex = -s * 0.15 + Math.cos(1.25) * s * 0.8, ey = Math.sin(1.25) * s * 0.8;
      c.beginPath(); c.moveTo(ex, -ey); c.lineTo(-s * 0.15 - s * 0.25, 0); c.lineTo(ex, ey); c.stroke();
    } else {
      c.rotate(-ang + Math.PI);
      if (w.kind === 'staff') {
        seg(c, 0, s * 0.55, 0, -s * 1.15, s * 0.1, '#5a3a20', flash);
        const orb = w.rarity === 'unique' ? '#ffb347' : '#8fc0ff';
        c.fillStyle = orb; c.shadowColor = orb; c.shadowBlur = 16;
        c.beginPath(); c.arc(0, -s * 1.25, s * 0.13, 0, 7); c.fill(); c.shadowBlur = 0;
        c.strokeStyle = '#6a4a28'; c.lineWidth = 2; c.beginPath(); c.arc(0, -s * 1.25, s * 0.17, 0.3, 2.8); c.stroke();
      } else {
        const len = s * (w.two ? 1.45 : 1.05);
        // empuñadura y guarda
        seg(c, 0, s * 0.18, 0, -s * 0.12, s * 0.09, '#3a2614', flash);
        if (w.kind === 'blade') {
          c.fillStyle = flash ? '#fff' : (() => { const g = c.createLinearGradient(-s * 0.08, 0, s * 0.08, 0); g.addColorStop(0, sh(metal, 1.3)); g.addColorStop(0.5, metal); g.addColorStop(1, sh(metal, 0.55)); return g; })();
          c.beginPath(); c.moveTo(-s * 0.07, -s * 0.12); c.lineTo(s * 0.07, -s * 0.12); c.lineTo(s * 0.05, -len); c.lineTo(0, -len - s * 0.12); c.lineTo(-s * 0.05, -len); c.closePath();
          outlineFill(c, c.fillStyle);
          c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -s * 0.15); c.lineTo(0, -len); c.stroke();
          seg(c, -s * 0.2, -s * 0.12, s * 0.2, -s * 0.12, s * 0.07, w.rarity === 'unique' ? '#c89a3a' : '#6a5a48', flash);
        } else {
          seg(c, 0, -s * 0.1, 0, -len, s * 0.08, '#4a3220', flash);
          c.beginPath();
          if (w.kind === 'axe') { c.moveTo(0, -len + s * 0.05); c.quadraticCurveTo(s * 0.5, -len - s * 0.05, s * 0.42, -len + s * 0.45); c.quadraticCurveTo(s * 0.2, -len + s * 0.3, 0, -len + s * 0.32); }
          else { c.arc(0, -len, s * 0.2, 0, 7); }
          c.closePath(); outlineFill(c, rgrad(c, 0, -len, s * 0.3, metal, flash));
          if (w.kind === 'mace') for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; seg(c, Math.cos(a) * s * 0.18, -len + Math.sin(a) * s * 0.18, Math.cos(a) * s * 0.28, -len + Math.sin(a) * s * 0.28, 2, metal, flash); }
        }
      }
    }
    c.restore();
  }

  function shield(c, x, y, s, col, rim, flash) {
    c.beginPath();
    c.moveTo(x - s * 0.3, y - s * 0.35); c.quadraticCurveTo(x, y - s * 0.45, x + s * 0.3, y - s * 0.35);
    c.lineTo(x + s * 0.28, y + s * 0.05); c.quadraticCurveTo(x + s * 0.2, y + s * 0.35, x, y + s * 0.5);
    c.quadraticCurveTo(x - s * 0.2, y + s * 0.35, x - s * 0.28, y + s * 0.05); c.closePath();
    outlineFill(c, rgrad(c, x, y, s * 0.5, col, flash));
    c.strokeStyle = flash ? '#fff' : rim; c.lineWidth = 2; c.stroke();
    c.fillStyle = flash ? '#fff' : rim; c.beginPath(); c.arc(x, y - s * 0.02, s * 0.08, 0, 7); c.fill();
  }

  // o: s, anim, moving, swing(0..1), flash, skin, body, legs, boot, metal, hood, helm, crown, cape, robe,
  //    skeleton, hunch, eyes, weapon, shieldCol, hair, trim
  function draw(c, o) {
    const s = o.s, F = o.flash, ph = o.anim * 9;
    const walk = o.moving ? Math.sin(ph) : 0, bob = o.moving ? -Math.abs(Math.cos(ph)) * s * 0.06 : Math.sin(o.anim * 2) * s * 0.02;
    const sw = o.swing || 0, lean = (o.hunch || 0) + sw * 0.18;
    const hipY = -s * 0.95 + bob, shY = -s * 1.58 + bob;
    const bone = !!o.skeleton;
    // sombra de contacto suave
    const sg = c.createRadialGradient(0, 0, 0, 0, 0, s * 0.85);
    sg.addColorStop(0, 'rgba(0,0,0,.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg; c.save(); c.scale(1, 0.42); c.beginPath(); c.arc(0, 0, s * 0.85, 0, 7); c.fill(); c.restore();

    const legCol = o.legs || sh(o.body, 0.7);
    // capa (detrás)
    if (o.cape) {
      const wv = Math.sin(o.anim * 3) * s * 0.06 - walk * s * 0.08;
      c.beginPath(); c.moveTo(-s * 0.3, shY); c.lineTo(s * 0.2, shY);
      c.quadraticCurveTo(-s * 0.1, -s * 0.5, -s * 0.55 + wv, -s * 0.08); c.lineTo(-s * 0.75 + wv, -s * 0.2);
      c.quadraticCurveTo(-s * 0.6, -s * 0.9, -s * 0.3, shY); c.closePath();
      outlineFill(c, hgrad(c, -s * 0.8, s * 0.2, o.cape, F));
    }
    // pierna y brazo traseros
    if (!o.robe) leg(c, -s * 0.06, hipY, -walk * 0.5, s, sh(legCol, 0.7), o.boot ? sh(o.boot, 0.7) : null, F, bone);
    c.save(); c.translate(0, hipY); c.rotate(lean); c.translate(0, -hipY);
    const backA = o.hunch > 0.2 ? 1.9 : 0.15 + walk * 0.45;
    arm(c, -s * 0.18, shY + s * 0.06, backA, backA - (o.hunch > 0.2 ? 0 : 0.3), s, sh(o.metal || o.body, 0.65), sh(o.skin, 0.7), F, bone);
    c.restore();
    if (!o.robe) leg(c, s * 0.06, hipY, walk * 0.5, s, legCol, o.boot, F, bone);

    c.save(); c.translate(0, hipY); c.rotate(lean); c.translate(0, -hipY);
    // torso
    if (bone) {
      seg(c, 0, hipY, 0, shY - s * 0.05, s * 0.09, o.body, F);
      c.lineWidth = s * 0.07; c.strokeStyle = F ? '#fff' : o.body;
      for (let i = 0; i < 4; i++) {
        const y = shY + s * (0.1 + i * 0.1), w = s * (0.3 - i * 0.03);
        c.strokeStyle = OUT; c.lineWidth = s * 0.07 + 2; c.beginPath(); c.ellipse(0, y, w, s * 0.06, 0, 0, Math.PI); c.stroke();
        c.strokeStyle = F ? '#fff' : o.body; c.lineWidth = s * 0.07; c.beginPath(); c.ellipse(0, y, w, s * 0.06, 0, 0, Math.PI); c.stroke();
      }
      c.beginPath(); c.ellipse(0, hipY, s * 0.22, s * 0.09, 0, 0, 7); outlineFill(c, rgrad(c, 0, hipY, s * 0.22, o.body, F));
    } else if (o.robe) {
      const hem = Math.sin(o.anim * 4) * s * 0.04 + walk * s * 0.06;
      c.beginPath(); c.moveTo(-s * 0.3, shY); c.lineTo(s * 0.3, shY);
      c.quadraticCurveTo(s * 0.38, -s * 0.6, s * 0.5 + hem, -s * 0.02);
      c.quadraticCurveTo(0, s * 0.06, -s * 0.5 + hem, -s * 0.02);
      c.quadraticCurveTo(-s * 0.38, -s * 0.6, -s * 0.3, shY); c.closePath();
      outlineFill(c, hgrad(c, -s * 0.5, s * 0.5, o.body, F));
      if (!F) {
        c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1.2;
        for (const fx of [-0.15, 0.12]) { c.beginPath(); c.moveTo(s * fx, shY + s * 0.3); c.quadraticCurveTo(s * fx * 1.6, -s * 0.5, s * fx * 2.4 + hem, -s * 0.05); c.stroke(); }
        if (o.trim) { c.strokeStyle = o.trim; c.lineWidth = 2; c.beginPath(); c.moveTo(-s * 0.5 + hem, -s * 0.05); c.quadraticCurveTo(0, s * 0.03, s * 0.5 + hem, -s * 0.05); c.stroke(); c.beginPath(); c.moveTo(0, shY + s * 0.05); c.lineTo(0, -s * 0.1); c.stroke(); }
      }
    } else {
      c.beginPath(); c.moveTo(-s * 0.36, shY); c.lineTo(s * 0.36, shY); c.lineTo(s * 0.27, hipY + s * 0.08); c.lineTo(-s * 0.27, hipY + s * 0.08); c.closePath();
      outlineFill(c, hgrad(c, -s * 0.36, s * 0.36, o.metal || o.body, F));
      if (o.metal && !F) {
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-s * 0.05, shY + s * 0.08); c.lineTo(-s * 0.08, hipY - s * 0.05); c.stroke();
        c.strokeStyle = 'rgba(0,0,0,.35)'; for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(-s * 0.3, shY + i * s * 0.2); c.lineTo(s * 0.3, shY + i * s * 0.2); c.stroke(); }
      }
      // faldón
      c.beginPath(); c.moveTo(-s * 0.28, hipY); c.lineTo(s * 0.28, hipY); c.lineTo(s * 0.32 + walk * s * 0.04, hipY + s * 0.3); c.lineTo(-s * 0.3 + walk * s * 0.04, hipY + s * 0.3); c.closePath();
      outlineFill(c, hgrad(c, -s * 0.3, s * 0.3, sh(o.body, 0.8), F));
      // cinturón
      c.fillStyle = F ? '#fff' : '#2a1c10'; c.fillRect(-s * 0.29, hipY - s * 0.02, s * 0.58, s * 0.09);
      c.fillStyle = F ? '#fff' : '#c8a050'; c.fillRect(-s * 0.05, hipY - s * 0.02, s * 0.1, s * 0.09);
      if (o.metal) { for (const px of [-0.36, 0.36]) { c.beginPath(); c.ellipse(s * px, shY + s * 0.04, s * 0.17, s * 0.12, 0, 0, 7); outlineFill(c, rgrad(c, s * px, shY, s * 0.17, o.metal, F)); } }
    }
    // cabeza
    const hx = s * 0.04, hy = shY - s * 0.3;
    if (!bone && !o.robe) seg(c, 0, shY, hx * 0.5, hy + s * 0.15, s * 0.14, o.skin, F);
    if (bone) {
      c.beginPath(); c.arc(hx, hy, s * 0.23, 0, 7); outlineFill(c, rgrad(c, hx, hy, s * 0.23, o.body, F));
      c.beginPath(); c.moveTo(hx - s * 0.08, hy + s * 0.12); c.lineTo(hx + s * 0.2, hy + s * 0.12); c.lineTo(hx + s * 0.16, hy + s * 0.24); c.lineTo(hx - s * 0.04, hy + s * 0.24); c.closePath(); outlineFill(c, rgrad(c, hx, hy + s * 0.18, s * 0.15, o.body, F));
      c.fillStyle = '#120806'; c.beginPath(); c.arc(hx + s * 0.04, hy, s * 0.065, 0, 7); c.arc(hx + s * 0.17, hy, s * 0.055, 0, 7); c.fill();
    } else if (o.hood) {
      c.beginPath(); c.moveTo(hx - s * 0.3, hy + s * 0.25); c.quadraticCurveTo(hx - s * 0.36, hy - s * 0.42, hx + s * 0.05, hy - s * 0.38);
      c.quadraticCurveTo(hx + s * 0.34, hy - s * 0.3, hx + s * 0.3, hy + s * 0.22); c.closePath();
      outlineFill(c, rgrad(c, hx, hy, s * 0.35, o.hood, F));
      c.fillStyle = F ? '#fff' : o.faceShown ? o.skin : '#0b0705'; c.beginPath(); c.ellipse(hx + s * 0.11, hy + s * 0.04, s * 0.13, s * 0.17, 0, 0, 7); c.fill();
      if (o.faceShown && !F) { c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(hx + s * 0.1, hy - s * 0.08, s * 0.13, s * 0.06, 0, 0, 7); c.fill(); }
    } else {
      c.beginPath(); c.arc(hx, hy, s * 0.22, 0, 7); outlineFill(c, rgrad(c, hx, hy, s * 0.22, o.skin, F));
      if (o.helm) {
        c.beginPath(); c.arc(hx, hy - s * 0.02, s * 0.25, Math.PI * 0.95, Math.PI * 2.05); c.lineTo(hx + s * 0.25, hy + s * 0.12); c.lineTo(hx - s * 0.25, hy + s * 0.12); c.closePath();
        outlineFill(c, rgrad(c, hx, hy - s * 0.1, s * 0.28, o.helm, F));
        c.fillStyle = '#0b0705'; c.fillRect(hx + s * 0.02, hy - s * 0.01, s * 0.22, s * 0.05);
        seg(c, hx + s * 0.12, hy - s * 0.2, hx + s * 0.12, hy + s * 0.1, 1.5, sh(o.helm, 1.3), F);
      } else if (o.hair) {
        c.beginPath(); c.arc(hx - s * 0.02, hy - s * 0.04, s * 0.23, Math.PI * 0.85, Math.PI * 1.9); c.quadraticCurveTo(hx - s * 0.1, hy - s * 0.05, hx - s * 0.2, hy + s * 0.2); c.closePath();
        outlineFill(c, rgrad(c, hx, hy - s * 0.1, s * 0.25, o.hair, F));
        if (o.braid) seg(c, hx - s * 0.2, hy + s * 0.05, hx - s * 0.3 - walk * s * 0.05, hy + s * 0.45, s * 0.08, o.hair, F);
      }
      if (!F) { c.fillStyle = '#1a0f0a'; c.fillRect(hx + s * 0.1, hy - s * 0.02, s * 0.05, s * 0.05); }
    }
    if (o.crown) {
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = -2; i <= 2; i++) {
        const fl = Math.sin(o.anim * 9 + i * 2) * s * 0.05;
        c.fillStyle = i % 2 ? 'rgba(255,120,30,.85)' : 'rgba(255,200,80,.85)';
        c.beginPath(); c.moveTo(hx + i * s * 0.09 - s * 0.06, hy - s * 0.2); c.quadraticCurveTo(hx + i * s * 0.1, hy - s * 0.5 - fl, hx + i * s * 0.11, hy - s * 0.6 - fl); c.quadraticCurveTo(hx + i * s * 0.1 + s * 0.05, hy - s * 0.4, hx + i * s * 0.09 + s * 0.06, hy - s * 0.2); c.fill();
      }
      c.restore();
    }
    if (o.eyes && !F) {
      c.save(); c.fillStyle = o.eyes; c.shadowColor = o.eyes; c.shadowBlur = 8;
      c.beginPath(); c.arc(hx + s * 0.06, hy + (o.hood ? s * 0.02 : 0), s * 0.035, 0, 7); c.arc(hx + s * 0.17, hy + (o.hood ? s * 0.02 : 0), s * 0.03, 0, 7); c.fill(); c.restore();
    }
    // escudo
    if (o.shieldCol) shield(c, -s * 0.12, shY + s * 0.42, s, o.shieldCol, o.shieldRim || '#b89a62', F);
    // brazo delantero y arma
    let a1, a2;
    if (o.weapon && o.weapon.kind === 'bow') { a1 = 1.45 - sw * 0.2; a2 = 1.6; }
    else if (sw > 0) { const k = Math.sin(sw * Math.PI); a1 = -2.4 + (1 - sw) * 3.3; a2 = a1 + 0.3 - k * 0.2; }
    else if (o.hunch > 0.2) { a1 = 1.9 + Math.sin(o.anim * 3) * 0.1; a2 = 1.7; }
    else { a1 = 0.25 - walk * 0.45; a2 = a1 + 0.35; }
    const [wx, wy, wa] = arm(c, s * 0.16, shY + s * 0.06, a1, a2, s, o.metal || o.body, o.skin, F, bone);
    weapon(c, o.weapon, wx, wy, wa, s, F);
    c.restore();
  }
  return { draw, sh };
})();
