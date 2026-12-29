// Bucle principal, control del jugador, transiciones entre niveles y guardado.
'use strict';
const SAVE_KEY = 'abismo-ceniza-save-v1';
G.input = { mx: 0, my: 0, down: false, altHeld: false, showMap: false, shift: false, holdT: 0, lastWX: 0, lastWY: 0 };
G.game = null;
const hover = { monster: null, item: null, npc: null, prop: null };

G.msg = (text, color = '#e9e4d8') => G.ui && G.ui.log(text, color);

// ---------------- Niveles ----------------
G.enterLevel = function (depth, how) {
  const g = G.game, p = g.player;
  if (g.L) g.L.projectiles = [];
  let L;
  if (depth === 0) L = g.town;
  else { L = g.levels.get(depth); if (!L) { L = G.generateLevel(depth); g.levels.set(depth, L); } }
  g.L = L; g.depth = depth;
  if (depth === 0) {
    if (how === 'portal') { p.x = 33.5; p.y = 29.5; }
    else if (how === 'up') { p.x = L.down[0] + 0.5; p.y = L.down[1] - 0.5; }
    else { p.x = L.start[0] + 0.5; p.y = L.start[1] + 0.5; }
    G.ui && G.ui.restock();
  } else if (how === 'up') { p.x = L.down[0] + 0.5; p.y = L.down[1] + 0.5; nudge(L, p); }
  else if (how === 'portal' && L.portal) { p.x = L.portal.x + 1; p.y = L.portal.y; nudge(L, p); }
  else { p.x = L.up[0] + 0.5; p.y = L.up[1] + 0.5; nudge(L, p); }
  p.path = []; p.target = null;
  p.maxDepth = Math.max(p.maxDepth, depth);
  G.updateLight(L, p.x, p.y, p.light);
  G.audio.setDrone(depth === 0 ? -1 : G.zoneIndex(depth));
  G.audio.play('stairs');
  const name = depth === 0 ? 'Aldea de Valdera' : `${G.zoneOf(depth).name} · nivel ${depth}`;
  G.ui && G.ui.banner(name);
  G.save();
};
function nudge(L, p) {
  // Salir de la escalera a una baldosa libre
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const x = (p.x | 0) + dx, y = (p.y | 0) + dy;
    if (L.get(x, y) === G.TILE.FLOOR && !L.solidAt(x, y)) { p.x = x + 0.5; p.y = y + 0.5; return; }
  }
}

G.onBossDead = function (m) {
  const g = G.game, L = g.L, p = g.player;
  L.bossDead = true;
  G.msg(G.STORY[m.type], '#e8b64a');
  G.ui.banner(m.name + ' ha caído');
  if (L.depth < G.MAX_DEPTH) {
    L.set(L.down[0], L.down[1], G.TILE.DOWN);
    const next = L.depth + 1;
    if (!p.stones.includes(next)) { p.stones.push(next); G.msg(`Se ha activado una piedra de paso al nivel ${next} en la aldea.`, '#9ad8ff'); }
    G.msg('Se ha abierto la escalera hacia abajo.', '#e9e4d8');
  } else {
    g.won = true;
    setTimeout(() => G.ui.victory(), 2500);
  }
  G.save();
};

G.usePortalScroll = function () {
  const g = G.game, p = g.player;
  if (g.L.town) { G.msg('Ya estás en la aldea.', '#aaa'); return false; }
  g.L.portal = { x: p.x + 0.8, y: p.y };
  g.portalBack = g.depth;
  G.audio.play('portal');
  setTimeout(() => G.enterLevel(0, 'portal'), 400);
  return true;
};

// ---------------- Uso de objetos ----------------
G.useItem = function (it, from, idx) {
  const p = G.game.player;
  let used = false;
  if (it.t === 'potion') {
    if (it.sub === 'life' || it.sub === 'full') p.life = Math.min(p.maxLife, p.life + (it.sub === 'full' ? p.maxLife : p.maxLife * 0.6 + 10));
    if (it.sub === 'mana' || it.sub === 'full') p.mana = Math.min(p.maxMana, p.mana + (it.sub === 'full' ? p.maxMana : p.maxMana * 0.6 + 10));
    G.audio.play('potion'); used = true;
  } else if (it.t === 'scroll') used = G.usePortalScroll();
  else if (it.t === 'tome') {
    const sp = G.SPELLS[it.sub];
    if (p.mag < sp.req) { G.msg(`Necesitas ${sp.req} de magia para entender este tomo.`, '#ff8a6a'); return; }
    if (p.spells[it.sub]) { p.spells[it.sub]++; G.msg(`${sp.name} sube a nivel ${p.spells[it.sub]}.`, '#c08aff'); }
    else { p.spells[it.sub] = 1; G.msg(`Has aprendido ${sp.name}. Elígelo en Hechizos (S).`, '#c08aff'); }
    G.audio.play('heal'); used = true;
  }
  if (used) {
    if (from === 'belt') { p.belt[idx] = null; refillBelt(p); }
    else p.inv[idx] = null;
    G.ui.refresh();
  }
};
function refillBelt(p) {
  for (let b = 0; b < 4; b++) if (!p.belt[b]) {
    const i = p.inv.findIndex(x => x && x.t === 'potion');
    if (i >= 0) { p.belt[b] = p.inv[i]; p.inv[i] = null; }
  }
}
G.refillBelt = refillBelt;

G.equipItem = function (invIdx) {
  const p = G.game.player, it = p.inv[invIdx];
  if (!it || !G.TYPE_NAMES[it.t]) return;
  if (!G.meetsReq(p, it)) { G.msg('No cumples los requisitos de ese objeto.', '#ff8a6a'); return; }
  let slot = it.t === 'r' ? (!p.equip.r1 ? 'r1' : !p.equip.r2 ? 'r2' : 'r1') : it.t;
  p.inv[invIdx] = null;
  const old = p.equip[slot]; p.equip[slot] = it;
  if (old) G.addToInv(p, old);
  // Arma a dos manos: quitar el escudo
  if (slot === 'w' && it.two && p.equip.s) { G.addToInv(p, p.equip.s); p.equip.s = null; }
  if (slot === 's' && p.equip.w && p.equip.w.two) { G.addToInv(p, p.equip.w); p.equip.w = null; }
  G.audio.play('item'); G.recalc(p); G.ui.refresh();
};
G.unequip = function (slot) {
  const p = G.game.player, it = p.equip[slot];
  if (!it) return;
  if (!G.addToInv(p, it)) { G.msg('El inventario está lleno.', '#ff8a6a'); return; }
  p.equip[slot] = null; G.recalc(p); G.ui.refresh();
};
G.dropFromInv = function (idx) {
  const g = G.game, p = g.player, it = p.inv[idx];
  if (!it) return;
  p.inv[idx] = null;
  g.L.items.push({ item: it, x: p.x, y: p.y, t: 0 });
  G.ui.refresh();
};

// ---------------- Interacción ----------------
function interactProp(pr) {
  const g = G.game, L = g.L, p = g.player;
  if (pr.type === 'barrel' && !pr.broken) {
    pr.broken = true; pr.solid = false; G.audio.play('break');
    if (G.R.chance(0.35)) G.dropGold(L, pr.x + 0.5, pr.y + 0.5, G.R.int(L.depth * 2, L.depth * 6 + 5));
    else if (G.R.chance(0.25)) G.dropItem(L, pr.x + 0.5, pr.y + 0.5, G.rollLoot(L.depth, 0));
  } else if (pr.type === 'chest' && !pr.open) {
    pr.open = true; G.audio.play('item');
    const n = G.R.int(1, 3);
    for (let i = 0; i < n; i++) G.R.chance(0.4) ? G.dropGold(L, pr.x + 0.5, pr.y + 0.5, G.R.int(L.depth * 5, L.depth * 15 + 10)) : G.dropItem(L, pr.x + 0.5, pr.y + 0.5, G.rollLoot(L.depth + 1, 0.5));
  } else if (pr.type === 'sarco' && !pr.open) {
    pr.open = true; G.audio.play('break');
    if (G.R.chance(0.3)) {
      const m = G.makeMonster(G.R.pick(G.zoneOf(L.depth).mon.slice(1, 3)), L.depth, pr.x + 0.5, pr.y + 1.5); m.state = 'hunt'; L.monsters.push(m);
      G.msg('¡Algo se levanta del sarcófago!', '#ff8a6a');
    }
    G.R.chance(0.5) ? G.dropGold(L, pr.x + 0.5, pr.y + 0.5, G.R.int(L.depth * 4, L.depth * 12 + 10)) : G.dropItem(L, pr.x + 0.5, pr.y + 0.5, G.rollLoot(L.depth + 1, 0.4));
  } else if (pr.type === 'altar' && !pr.used) {
    pr.used = true; p.buffs[pr.kind] = 90; G.recalc(p); G.audio.play('heal');
    G.msg({ fuerza: 'Altar de fuerza: +50% de daño durante 90 s.', presteza: 'Altar de presteza: +30% de velocidad de ataque durante 90 s.',
      piel: 'Altar de piedra: +50% de defensa durante 90 s.', arcano: 'Altar arcano: maná rápido y más luz durante 90 s.' }[pr.kind], '#ffe08a');
  }
}
function pickUp(fi) {
  const g = G.game, L = g.L, p = g.player, it = fi.item;
  if (it.t === 'gold') { p.gold += it.gold; G.audio.play('gold'); }
  else if (!G.addToInv(p, it)) { G.msg('El inventario está lleno.', '#ff8a6a'); return; }
  else { G.audio.play(it.rarity === 'unique' ? 'unique' : 'item'); G.msg(`Recogido: ${it.name}`, G.itemColor(it)); }
  L.items = L.items.filter(x => x !== fi);
  G.ui.refresh();
}

// ---------------- Actualización ----------------
function setTargetFromPointer(firstPress) {
  const g = G.game, p = g.player, L = g.L;
  const [wx, wy] = G.render.screenToWorld(G.input.mx, G.input.my);
  G.input.lastWX = wx; G.input.lastWY = wy;
  if (hover.monster) { p.target = { type: 'monster', m: hover.monster }; return; }
  if (!firstPress) { // mantener pulsado: moverse o seguir atacando
    if (p.target && p.target.type === 'monster' && !p.target.m.dead) return;
  }
  if (G.input.shift && firstPress) { p.target = null; G.playerAttack(null, wx, wy); return; }
  if (firstPress && hover.item) { p.target = { type: 'item', fi: hover.item }; return; }
  if (firstPress && hover.npc) { p.target = { type: 'npc', n: hover.npc }; return; }
  if (firstPress && hover.prop) { p.target = { type: 'prop', pr: hover.prop }; return; }
  const tx = Math.floor(wx), ty = Math.floor(wy);
  if (L.in(tx, ty)) p.target = { type: 'move', x: tx, y: ty };
}

function updateHover() {
  const g = G.game, L = g.L, p = g.player, mx = G.input.mx, my = G.input.my;
  hover.monster = hover.item = hover.npc = hover.prop = null;
  let best = 30;
  for (const m of L.monsters) {
    if (!L.town && L.light[L.idx(m.x | 0, m.y | 0)] <= 0) continue;
    const [sx, sy] = G.render.worldToScreen(m.x, m.y);
    const hy = m.def.shape === 'moth' || m.def.shape === 'eye' ? 1.5 : 0.9;
    const d = Math.hypot(mx - sx, my - (sy - m.size * 22 * hy));
    if (d < best + m.size * 10) { best = d; hover.monster = m; }
  }
  if (hover.monster) return;
  best = 22;
  for (const fi of L.items) {
    if (!L.town && L.light[L.idx(fi.x | 0, fi.y | 0)] <= 0) continue;
    const [sx, sy] = G.render.worldToScreen(fi.x, fi.y), d = Math.hypot(mx - sx, my - sy + 6);
    if (d < best) { best = d; hover.item = fi; }
  }
  if (hover.item) return;
  if (L.town) for (const n of G.NPCS) {
    const [sx, sy] = G.render.worldToScreen(n.x + 0.5, n.y + 0.5);
    if (Math.hypot(mx - sx, my - sy + 25) < 26) { hover.npc = n; return; }
  }
  for (const pr of L.props) {
    if (!pr.solid || ['torch', 'pillar', 'brazier'].includes(pr.type)) continue;
    if ((pr.type === 'chest' || pr.type === 'sarco') && pr.open || pr.type === 'altar' && pr.used || pr.type === 'barrel' && pr.broken) continue;
    if (L.light[L.idx(pr.x, pr.y)] <= 0) continue;
    const [sx, sy] = G.render.worldToScreen(pr.x + 0.5, pr.y + 0.5);
    if (Math.hypot(mx - sx, my - sy + 14) < 20) { hover.prop = pr; return; }
  }
}
G.hover = hover;

function walkPath(p, L, tx, ty, dt) {
  p.repath = (p.repath || 0) - dt;
  const last = p.path[p.path.length - 1];
  if (!p.path.length || !last || last[0] !== tx || last[1] !== ty || p.repath <= 0) {
    p.path = G.findPath(L, p.x | 0, p.y | 0, tx, ty, 2500); p.repath = 0.35;
  }
  if (!p.path.length) {
    // Ya estamos en la baldosa destino: ir al centro
    const cx = tx + 0.5, cy = ty + 0.5, d = G.dist(p.x, p.y, cx, cy);
    if ((p.x | 0) === tx && (p.y | 0) === ty && d > 0.05) step(p, L, cx, cy, dt);
    return;
  }
  const [nx, ny] = p.path[0];
  step(p, L, nx + 0.5, ny + 0.5, dt);
  if (G.dist(p.x, p.y, nx + 0.5, ny + 0.5) < 0.12) p.path.shift();
}
function step(p, L, tx, ty, dt) {
  const d = G.dist(p.x, p.y, tx, ty), sp = 3.7 * dt, k = Math.min(1, sp / (d || 1));
  const nx = p.x + (tx - p.x) * k, ny = p.y + (ty - p.y) * k;
  if (L.walk(nx | 0, ny | 0)) { p.x = nx; p.y = ny; }
  p.moving = true;
  const dsx = (tx - ty) - (p.x - p.y); if (Math.abs(dsx) > 0.01) p.facing = dsx > 0 ? 1 : -1;
}

function updatePlayer(dt) {
  const g = G.game, L = g.L, p = g.player;
  p.anim += dt; p.moving = false;
  if (p.dead) return;
  if (p.atkCd > 0) p.atkCd -= dt;
  if (p.castCd > 0) p.castCd -= dt;
  if (p.swing > 0) p.swing -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  // Regeneración
  const manaRegen = (0.4 + p.mag * 0.015 + (p.buffs.arcano ? 3 : 0)) * dt;
  p.mana = Math.min(p.maxMana, p.mana + manaRegen);
  p.life = Math.min(p.maxLife, p.life + (p.regen + (L.town ? 20 : 0)) * dt);
  if (p.poison) {
    p.life -= p.poison.dps * dt; p.poison.t -= dt;
    if (p.poison.t <= 0) p.poison = null;
    if (p.life <= 0) { G.playerDie(); return; }
  }
  let changed = false;
  for (const k in p.buffs) { p.buffs[k] -= dt; if (p.buffs[k] <= 0) { delete p.buffs[k]; changed = true; } }
  if (changed) G.recalc(p);
  // Mantener pulsado el ratón/dedo
  if (G.input.down) { G.input.holdT -= dt; if (G.input.holdT <= 0) { G.input.holdT = 0.2; setTargetFromPointer(false); } }
  const T = p.target;
  if (T) {
    if (T.type === 'monster') {
      const m = T.m;
      if (m.dead) { p.target = G.input.down ? p.target : null; if (m.dead) p.target = null; }
      else {
        const d = G.dist(p.x, p.y, m.x, m.y);
        const inReach = p.ranged ? d <= p.reach && G.los(L, p.x, p.y, m.x, m.y) : d <= p.reach + m.size * 0.3;
        if (inReach) { p.path = []; if (p.atkCd <= 0) { G.playerAttack(m); if (!G.input.down) p.target = null; } }
        else walkPath(p, L, m.x | 0, m.y | 0, dt);
      }
    } else if (T.type === 'item') {
      if (!L.items.includes(T.fi)) p.target = null;
      else if (G.dist(p.x, p.y, T.fi.x, T.fi.y) < 0.9) { pickUp(T.fi); p.target = null; }
      else walkPath(p, L, T.fi.x | 0, T.fi.y | 0, dt);
    } else if (T.type === 'prop') {
      if (G.dist(p.x, p.y, T.pr.x + 0.5, T.pr.y + 0.5) < 1.5) { p.swing = 0.3; interactProp(T.pr); p.target = null; p.path = []; }
      else walkPath(p, L, T.pr.x, T.pr.y, dt);
    } else if (T.type === 'npc') {
      if (G.dist(p.x, p.y, T.n.x + 0.5, T.n.y + 0.5) < 1.8) { p.target = null; p.path = []; G.input.down = false; G.ui.talk(T.n); }
      else walkPath(p, L, T.n.x, T.n.y, dt);
    } else if (T.type === 'move') {
      if ((p.x | 0) === T.x && (p.y | 0) === T.y && G.dist(p.x, p.y, T.x + 0.5, T.y + 0.5) < 0.1) { p.target = null; arrive(T.x, T.y); }
      else walkPath(p, L, T.x, T.y, dt);
      if (p.target && !p.path.length && ((p.x | 0) !== T.x || (p.y | 0) !== T.y) && p.repath > 0.3) p.target = null;
    }
  }
  // Recoger oro al pasar
  for (const fi of L.items) if (fi.item.t === 'gold' && G.dist(p.x, p.y, fi.x, fi.y) < 0.6) { pickUp(fi); break; }
  // Portales y piedras
  if (L.portal && G.dist(p.x, p.y, L.portal.x, L.portal.y) < 0.5 && !L.town) { L.portal = null; g.portalBack = null; G.enterLevel(0, 'portal'); return; }
  if (L.town && g.portalBack && G.dist(p.x, p.y, 33.5, 28.5) < 0.6) { G.enterLevel(g.portalBack, 'portal'); return; }
}
function arrive(x, y) {
  const g = G.game, L = g.L, p = g.player, t = L.get(x, y);
  if (t === G.TILE.DOWN) G.enterLevel(g.depth + 1, 'down');
  else if (t === G.TILE.UP) G.enterLevel(g.depth - 1, 'up');
  if (L.town) for (const [sx, sy, d] of L.stones) if (sx === x && sy === y) {
    if (p.stones.includes(d)) G.enterLevel(d, 'down'); else G.msg('Esta piedra de paso está apagada. Vence al señor de la zona para activarla.', '#aaa');
  }
}

function updateEffects(L, dt) {
  const p = G.game.player;
  for (const e of L.effects) {
    e.t += dt;
    if (e.type === 'cloud') {
      e.tick -= dt;
      if (e.tick <= 0) {
        e.tick = 0.5;
        if (e.owner === 'p') { for (const m of L.monsters) if (!m.dead && G.dist(m.x, m.y, e.x, e.y) < e.r) G.damageMonster(m, e.dps * 0.5, { color: '#8fd65a' }); }
        else if (G.dist(p.x, p.y, e.x, e.y) < e.r) G.hurtPlayer(e.dps * 0.5, 'magic');
      }
    }
  }
  L.effects = L.effects.filter(e => e.t < e.life);
  for (const c of L.corpses) c.t += dt;
  if (L.corpses.length > 120) L.corpses.splice(0, L.corpses.length - 120);
}

G.playerDie = function () {
  const g = G.game, p = g.player;
  if (p.dead) return;
  p.dead = true; p.life = 0; p.target = null; p.path = [];
  G.audio.play('die');
  G.ui.death();
};
G.respawn = function () {
  const g = G.game, p = g.player;
  const lost = Math.floor(p.gold * 0.1); p.gold -= lost;
  p.dead = false; p.life = p.maxLife; p.mana = p.maxMana; p.poison = null;
  G.msg(`Despiertas en la aldea. Has perdido ${lost} de oro.`, '#ff8a6a');
  G.enterLevel(0, 'start');
};

// ---------------- Guardado ----------------
G.serialize = function () {
  const g = G.game; if (!g || !g.player) return null;
  const p = g.player;
  const keep = ['cls', 'lvl', 'xp', 'points', 'gold', 'base', 'inv', 'equip', 'spells', 'curSpell', 'belt', 'maxDepth', 'stones', 'life', 'mana'];
  const o = {}; for (const k of keep) o[k] = p[k];
  return { v: 1, player: o, won: !!g.won };
};
G.save = function () {
  const s = G.serialize(); if (!s) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { }
};
G.loadSave = function () {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.player ? s : null; } catch (e) { return null; }
};
G.hasSave = () => !!G.loadSave();

G.startGame = function (cls, saved) {
  let p;
  if (saved) {
    p = G.newPlayer(saved.player.cls);
    Object.assign(p, saved.player, { buffs: {}, dead: false });
    p.inv = p.inv.concat(new Array(40).fill(null)).slice(0, 40);
    G.recalc(p);
    p.life = Math.max(1, Math.min(p.life || p.maxLife, p.maxLife));
  } else p = G.newPlayer(cls);
  G.game = { player: p, levels: new Map(), town: G.generateTown(), L: null, depth: 0, portalBack: null, won: saved ? saved.won : false };
  G.enterLevel(0, 'start');
  G.ui.refresh();
  if (!saved) { G.msg(G.STORY.intro, '#d9c8a0'); G.msg('Habla con los aldeanos y baja por la escalera del sureste.', '#e9e4d8'); }
  else G.msg('Partida cargada. Vuelves a la aldea.', '#e9e4d8');
};

// ---------------- Bucle ----------------
let last = performance.now(), saveT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const g = G.game;
  if (g && g.L) {
    const paused = G.ui.paused();
    if (!paused) {
      const L = g.L, p = g.player;
      updateHover();
      updatePlayer(dt);
      if (G.game.L === L) {
        G.updateMonsters(L, dt);
        G.updateProjectiles(L, dt);
        updateEffects(L, dt);
        for (const pr of L.props) if (pr.light && G.dist(pr.x, pr.y, p.x, p.y) < 12 && G.R() < dt * 8) G.spark(L, pr.x + 0.5, pr.y + 0.5, 50, G.R() < 0.5 ? 'rgba(255,170,60,1)' : 'rgba(255,90,20,1)');
        G.updateParticles(L, dt);
        G.updateLight(L, p.x, p.y, p.light);
      }
      saveT += dt; if (saveT > 20) { saveT = 0; G.save(); }
    }
    G.render.draw(G.game, hover);
    G.ui.frame(hover);
  }
  requestAnimationFrame(frame);
}

// ---------------- Entrada ----------------
function setupInput(cv) {
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    G.audio.init();
    if (!G.game || G.ui.paused()) return;
    G.input.mx = e.offsetX; G.input.my = e.offsetY;
    updateHover();
    if (e.button === 2) {
      const [wx, wy] = G.render.screenToWorld(e.offsetX, e.offsetY);
      G.castSpell(G.game.player.curSpell, wx, wy, hover.monster);
      return;
    }
    G.input.down = true; G.input.holdT = 0.2; G.input.shift = e.shiftKey;
    cv.setPointerCapture(e.pointerId);
    setTargetFromPointer(true);
  });
  cv.addEventListener('pointermove', e => { G.input.mx = e.offsetX; G.input.my = e.offsetY; });
  const up = () => { G.input.down = false; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  window.addEventListener('keydown', e => {
    if (!G.game || e.target.tagName === 'INPUT') return;
    G.audio.init();
    const k = e.key.toLowerCase();
    if (k === 'alt') { G.input.altHeld = true; e.preventDefault(); }
    if (k === 'shift') G.input.shift = true;
    if (G.ui.handleKey(k, e)) e.preventDefault();
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'Alt') G.input.altHeld = false;
    if (e.key === 'Shift') G.input.shift = false;
  });
  window.addEventListener('blur', () => { G.input.down = false; G.input.altHeld = false; });
  window.addEventListener('beforeunload', () => G.save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
}

// Lanzar el hechizo actual sin ratón (botón táctil o tecla)
G.quickCast = function () {
  const g = G.game, p = g.player, L = g.L;
  let best = null, bd = 9;
  for (const m of L.monsters) {
    if (m.dead || L.light[L.idx(m.x | 0, m.y | 0)] <= 0) continue;
    const d = G.dist(m.x, m.y, p.x, p.y); if (d < bd && G.los(L, p.x, p.y, m.x, m.y)) { bd = d; best = m; }
  }
  const [wx, wy] = best ? [best.x, best.y] : [G.input.lastWX || p.x + 2, G.input.lastWY || p.y + 2];
  G.castSpell(p.curSpell, wx, wy, best);
};

window.addEventListener('DOMContentLoaded', () => {
  const cv = document.getElementById('game');
  const ready = G.render.init(cv);
  setupInput(cv);
  G.ui.init();
  if (G.sceneBoot) { G.sceneBoot(); requestAnimationFrame(frame); return; }
  const boot = data => {
    if (data && data.save && data.save.player) { G.ui.hideTitle(); G.startGame(null, data.save); }
    else G.ui.title();
  };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ save: G.serialize() }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
  requestAnimationFrame(frame);
});
