// Entidades: jugador, monstruos, proyectiles, efectos, combate y botín.
'use strict';

// ---------------- Jugador ----------------
G.xpNeeded = lvl => Math.round(70 * Math.pow(lvl, 2.15));
G.MAX_LVL = 40;

G.newPlayer = function (cls) {
  const C = G.CLASSES[cls];
  const p = {
    cls, lvl: 1, xp: 0, points: 0, gold: 120,
    base: { str: C.str, dex: C.dex, mag: C.mag, vit: C.vit },
    bonus: {}, inv: new Array(40).fill(null),
    equip: { w: null, s: null, a: null, h: null, r1: null, r2: null, m: null },
    spells: {}, curSpell: C.spells[0], belt: [null, null, null, null],
    x: 0, y: 0, path: [], target: null, atkCd: 0, anim: 0, facing: 1, moving: false,
    buffs: {}, maxDepth: 0, stones: [], regenAcc: 0, hurtFlash: 0, swing: 0, attackHeld: false,
  };
  C.spells.forEach(s => p.spells[s] = 1);
  for (const k of C.start) {
    const it = G.makeBase(k, 1);
    G.autoEquip(p, it) || G.addToInv(p, it);
  }
  for (let i = 0; i < 3; i++) G.addToInv(p, G.makeConsumable('potion', 'life'));
  G.addToInv(p, G.makeConsumable('potion', 'mana'));
  G.addToInv(p, G.makeConsumable('scroll', 'portal'));
  G.recalc(p);
  p.life = p.maxLife; p.mana = p.maxMana;
  return p;
};

G.meetsReq = (p, it) => !it.req || Object.entries(it.req).every(([k, v]) => p.base[k] + (p.bonus[k] || 0) >= v);

G.slotFor = (p, it) => ({ w: 'w', s: 's', a: 'a', h: 'h', m: 'm', r: p.equip.r1 ? (p.equip.r2 ? 'r1' : 'r2') : 'r1' })[it.t];

G.autoEquip = function (p, it) {
  const slot = G.slotFor(p, it);
  if (!slot || p.equip[slot]) return false;
  if (slot === 's' && p.equip.w && p.equip.w.two) return false;
  if (slot === 'w' && it.two && p.equip.s) return false;
  p.equip[slot] = it; return true;
};

G.addToInv = function (p, it) {
  // Las pociones van primero al cinturón
  if (it.t === 'potion') {
    const b = p.belt.findIndex(x => !x);
    if (b >= 0) { p.belt[b] = it; return true; }
  }
  const i = p.inv.findIndex(x => !x);
  if (i < 0) return false;
  p.inv[i] = it; return true;
};

G.recalc = function (p) {
  const C = G.CLASSES[p.cls], S = {};
  // Dos pasadas: los requisitos dependen de bonos de otros objetos
  for (let pass = 0; pass < 2; pass++) {
    for (const k in S) delete S[k];
    for (const slot in p.equip) {
      const it = p.equip[slot];
      if (!it || !G.meetsReq(p, it)) continue;
      for (const k in it.stats) S[k] = (S[k] || 0) + it.stats[k];
    }
    p.bonus = { str: S.str || 0, dex: S.dex || 0, mag: S.mag || 0, vit: S.vit || 0 };
  }
  const B = p.buffs, str = p.base.str + p.bonus.str, dex = p.base.dex + p.bonus.dex, mag = p.base.mag + p.bonus.mag, vit = p.base.vit + p.bonus.vit;
  p.str = str; p.dex = dex; p.mag = mag; p.vit = vit;
  p.maxLife = Math.round(vit * C.lifePerVit + p.lvl * C.lifePerLvl * 2 + 18 + (S.life || 0));
  p.maxMana = Math.round(mag * C.manaPerMag + p.lvl * C.manaPerLvl * 1.5 + (S.mana || 0));
  let ac = Math.floor(dex / 5);
  for (const slot of ['a', 'h', 's']) { const it = p.equip[slot]; if (it && G.meetsReq(p, it)) ac += it.ac || 0; }
  p.ac = Math.round(ac * (1 + (S.acPct || 0) / 100) * (B.piel ? 1.5 : 1));
  const w = p.equip.w && G.meetsReq(p, p.equip.w) ? p.equip.w : null;
  p.weapon = w;
  const wd = w ? w.dmg : [1, 3];
  const statBonus = w && w.bow ? dex / 4 : str / 5 + (p.cls === 'mercenaria' ? p.lvl / 3 : 0);
  const mult = 1 + (S.dmgPct || 0) / 100 + (B.fuerza ? 0.5 : 0);
  p.dmgMin = Math.max(1, Math.round(wd[0] * mult + statBonus));
  p.dmgMax = Math.max(p.dmgMin, Math.round(wd[1] * mult + statBonus));
  p.fireDmg = S.fireDmg || 0; p.ltgDmg = S.ltgDmg || 0;
  p.toHit = 50 + dex / 2 + p.lvl + (S.toHit || 0);
  p.aspd = (w ? w.spd : 1) * (1 + (S.ias || 0) / 100) * (B.presteza ? 1.3 : 1) * (p.cls === 'cazador' && w && w.bow ? 1.1 : 1);
  p.leech = (S.leech || 0); p.thorns = S.thorns || 0; p.regen = (S.regen || 0) + (p.cls === 'mercenaria' ? 0.3 : 0);
  p.goldFind = S.goldFind || 0; p.spellBonus = S.spellLvl || 0; p.manaCost = 1 + (S.manaCost || 0) / 100;
  p.resFire = G.clamp((S.fireRes || 0) + (S.resAll || 0), 0, 75); p.resAll = G.clamp(S.resAll || 0, 0, 75);
  p.light = 7 + (S.light || 0) * 0.8 + (B.arcano ? 1 : 0);
  p.block = p.equip.s && G.meetsReq(p, p.equip.s) ? p.equip.s.block + (p.cls === 'mercenaria' ? 10 : 0) : 0;
  // Efectos especiales de todo el equipo
  p.fx = {};
  for (const slot in p.equip) {
    const it = p.equip[slot];
    if (it && G.meetsReq(p, it)) for (const k in it.fx) p.fx[k] = (p.fx[k] || 0) + it.fx[k];
  }
  p.leech += p.fx.leechBonus || 0;
  p.ranged = !!(w && w.bow);
  p.reach = p.ranged ? 9 : 1.35;
  p.life = Math.min(p.life ?? p.maxLife, p.maxLife); p.mana = Math.min(p.mana ?? p.maxMana, p.maxMana);
};

G.spellLevel = (p, k) => p.spells[k] ? p.spells[k] + (p.spellBonus || 0) : 0;
G.spellDmg = (p, k) => {
  const sp = G.SPELLS[k], lv = G.spellLevel(p, k), m = 1 + 0.18 * (lv - 1);
  return [Math.round(sp.dmg[0] * m + p.mag / 4), Math.round(sp.dmg[1] * m + p.mag / 3)];
};
G.spellCost = (p, k) => Math.max(1, Math.round(G.SPELLS[k].mana * p.manaCost * (1 - Math.min(0.4, (G.spellLevel(p, k) - 1) * 0.04))));

G.gainXp = function (p, n) {
  if (p.lvl >= G.MAX_LVL) return;
  p.xp += n;
  while (p.lvl < G.MAX_LVL && p.xp >= G.xpNeeded(p.lvl)) {
    p.lvl++; p.points += 5;
    G.recalc(p); p.life = p.maxLife; p.mana = p.maxMana;
    G.audio.play('level');
    G.msg(`¡Nivel ${p.lvl}! Tienes 5 puntos para repartir (C).`, '#ffe08a');
    G.fxText(p.x, p.y, '¡NIVEL!', '#ffe08a', 1.6);
    G.ui && G.ui.refresh();
  }
};

// ---------------- Monstruos ----------------
G.makeMonster = function (type, depth, x, y, champion = false) {
  const d = G.MONSTERS[type], zi = G.zoneIndex(Math.max(1, depth)), z0 = G.ZONES[zi].levels[0];
  const k = Math.max(0, depth - z0);
  const hpM = d.boss ? 1 : (1 + 0.24 * k) * (champion ? 2.4 : 1);
  const dmM = d.boss ? 1 : (1 + 0.13 * k) * (champion ? 1.4 : 1);
  const m = {
    type, def: d, name: (champion ? 'Campeón: ' : '') + d.n, lvl: depth + zi * 2, x, y,
    maxHp: Math.round(d.hp * hpM), dmg: [Math.round(d.dmg[0] * dmM), Math.round(d.dmg[1] * dmM)],
    ac: d.ac + k * 2, spd: d.spd * (champion ? 1.15 : 1), ai: d.ai, size: d.size * (champion ? 1.12 : 1),
    xp: Math.round(d.xp * (1 + 0.18 * k) * (champion ? 3 : 1)), champion, boss: !!d.boss,
    state: 'idle', cd: G.R() * 1.5, pathT: 0, path: [], st: {}, flash: 0, facing: 1, anim: G.R() * 10,
    summonCd: 6, special: 4, wander: 0, dash: 0,
  };
  m.hp = m.maxHp;
  return m;
};

// ---------------- Efectos visuales ----------------
G.fxText = (x, y, text, color, scale = 1) => G.game.L.effects.push({ type: 'text', x, y, text, color, t: 0, life: 1.1, scale });
G.fxAdd = e => { e.t = 0; G.game.L.effects.push(e); };

// Sangre (los no-muertos y criaturas raras no sangran rojo)
G.bleed = function (m, s) {
  const L = G.game.L, sh = m.def.shape;
  if (['skel', 'golem', 'shroom', 'eye', 'heart', 'blob', 'moth'].includes(sh) || !L.decals) return;
  if (G.R() > 0.45 && s < 1.5) return;
  L.decals.push({ x: m.x + (G.R() - 0.5) * 0.6, y: m.y + (G.R() - 0.5) * 0.6, v: G.R.int(0, 5), s });
  if (L.decals.length > 300) L.decals.splice(0, 40);
};
// Partículas de fuego
G.spark = function (L, x, y, z, color, n = 1) {
  if (!L.particles) L.particles = [];
  for (let i = 0; i < n; i++) L.particles.push({ x: x + (G.R() - 0.5) * 0.2, y: y + (G.R() - 0.5) * 0.2, z, vz: 20 + G.R() * 30,
    vx: (G.R() - 0.5) * 0.4, vy: (G.R() - 0.5) * 0.4, t: 0, life: 0.5 + G.R() * 0.5, c: color, s: 2 + G.R() * 3 });
};
G.updateParticles = function (L, dt) {
  if (!L.particles) return;
  for (const q of L.particles) { q.t += dt; q.z += q.vz * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
  L.particles = L.particles.filter(q => q.t < q.life);
  if (L.particles.length > 400) L.particles.splice(0, L.particles.length - 400);
};

// ---------------- Combate ----------------
function rint(a, b) { return G.R.int(a, b); }

G.damageMonster = function (m, dmg, opts = {}) {
  if (m.dead) return;
  const p = G.game.player;
  dmg = Math.max(1, Math.round(dmg));
  m.hp -= dmg; m.flash = 0.15;
  G.bleed(m, dmg / m.maxHp > 0.2 ? 1.1 : 0.7);
  if (m.state === 'idle') m.state = 'hunt';
  G.fxText(m.x, m.y, String(dmg), opts.crit ? '#ffd24a' : opts.color || '#f2efe6', opts.crit ? 1.35 : 1);
  if (m.hp <= 0) G.killMonster(m, opts);
};

G.killMonster = function (m, opts = {}) {
  const g = G.game, p = g.player, L = g.L;
  m.dead = true; m.hp = 0;
  G.audio.play('die');
  G.bleed(m, 1.6 * m.size);
  L.corpses.push({ x: m.x, y: m.y, col: m.def.col, size: m.size, shape: m.def.shape, t: 0, type: m.type, sprite: m.sprite, dir: m.dir, born: performance.now() });
  G.gainXp(p, m.xp);
  if (p.fx.healOnKill) { p.life = Math.min(p.maxLife, p.life + p.fx.healOnKill); }
  if (p.fx.explodeOnKill && !opts.noChain) {
    const dmg = m.maxHp * p.fx.explodeOnKill / 100;
    G.fxAdd({ type: 'explosion', x: m.x, y: m.y, r: 1.8, life: 0.45, color: '#ff8a2a' });
    for (const o of L.monsters) if (!o.dead && o !== m && G.dist(o.x, o.y, m.x, m.y) < 1.8) G.damageMonster(o, dmg, { noChain: true, color: '#ff9b4a' });
  }
  if (m.def.split) for (let i = 0; i < 2; i++) {
    const c = G.makeMonster(m.def.split, L.depth, m.x + (G.R() - 0.5), m.y + (G.R() - 0.5));
    c.state = 'hunt'; L.monsters.push(c);
  }
  // Botín
  const depth = Math.max(1, L.depth);
  if (m.boss) {
    for (let i = 0; i < 4; i++) G.dropItem(L, m.x, m.y, G.rollLoot(depth + 2, 2));
    const us = G.UNIQUES.filter(u => u.lv <= depth + 3 && u.lv >= depth - 8);
    G.dropItem(L, m.x, m.y, G.makeUnique(G.R.pick(us.length ? us : G.UNIQUES)));
    G.dropGold(L, m.x, m.y, depth * 60);
    G.onBossDead(m);
  } else {
    if (G.R.chance(0.4)) G.dropGold(L, m.x, m.y, rint(depth * 2 + 2, depth * 8 + 6));
    const ch = m.champion ? 0.8 : 0.16;
    if (G.R.chance(ch)) G.dropItem(L, m.x, m.y, G.rollLoot(depth + (m.champion ? 2 : 0), m.champion ? 1 : 0));
  }
};

G.dropItem = function (L, x, y, it) {
  if (!it) return;
  // Buscar una baldosa libre cercana
  for (let r = 0; r < 4; r++) for (let k = 0; k < 12; k++) {
    const tx = Math.floor(x + (G.R() * 2 - 1) * r), ty = Math.floor(y + (G.R() * 2 - 1) * r);
    if (L.passable(tx, ty) && !L.items.some(i => i.x === tx + 0.5 && i.y === ty + 0.5)) {
      L.items.push({ item: it, x: tx + 0.5, y: ty + 0.5, t: 0 });
      if (it.rarity === 'unique') { G.audio.play('unique'); G.msg(`¡Un objeto especial: ${it.name}!`, '#e8b64a'); }
      return;
    }
  }
  L.items.push({ item: it, x, y, t: 0 });
};
G.dropGold = function (L, x, y, n) {
  const p = G.game.player;
  n = Math.round(n * (1 + (p.goldFind || 0) / 100));
  G.dropItem(L, x, y, { id: 0, t: 'gold', gold: n, name: `${n} de oro`, rarity: 'normal' });
};

// Golpe del jugador a un monstruo (cuerpo a cuerpo o flecha)
G.playerHit = function (m, opts = {}) {
  const p = G.game.player, L = G.game.L;
  const chance = G.clamp((p.toHit - m.ac) / 100 + 0.3, 0.05, 0.95);
  if (!opts.sure && !G.R.chance(chance)) { G.fxText(m.x, m.y, 'falla', '#8d8a82', 0.8); G.audio.play('miss'); return false; }
  let dmg = rint(p.dmgMin, p.dmgMax) * (opts.mult || 1);
  let crit = false;
  if (p.fx.crit && G.R.chance(p.fx.crit / 100)) { dmg *= 2; crit = true; }
  if (p.cls === 'mercenaria' && !p.ranged && G.R.chance(0.1)) { dmg *= 1.5; crit = true; }
  if (m.boss && p.fx.bossDmg) dmg *= 1 + p.fx.bossDmg / 100;
  dmg += p.fireDmg + (p.ltgDmg ? rint(1, p.ltgDmg) : 0);
  if (p.fx.execute && !m.boss && G.R.chance(p.fx.execute / 100)) { dmg = m.hp + 1; G.fxText(m.x, m.y, '¡REMATE!', '#ff6a4a', 1.2); }
  G.audio.play('hit');
  if (p.leech) p.life = Math.min(p.maxLife, p.life + dmg * p.leech / 100);
  if (p.fx.manaLeech) p.mana = Math.min(p.maxMana, p.mana + dmg * p.fx.manaLeech / 100);
  G.damageMonster(m, dmg, { crit });
  // Efectos especiales
  const F = p.fx;
  if (!m.dead || true) {
    if (F.freeze && G.R.chance(F.freeze / 100)) { m.st.slow = 2.5; G.fxText(m.x, m.y - 0.3, 'congelado', '#bde9ff', 0.8); }
    if (F.burn) m.st.burn = { dps: dmg * F.burn / 100 / 3, t: 3 };
    if (F.poison) m.st.poison = { dps: dmg * F.poison / 100 / 4, t: 4 };
    if (F.knock && !m.boss) G.knock(m, p.x, p.y, 0.9);
    if (F.chain && G.R.chance(F.chain / 100)) G.castChain(m.x, m.y, [Math.round(dmg * 0.4), Math.round(dmg * 0.7)], m);
    if (F.poisonCloud && G.R.chance(F.poisonCloud / 100)) G.spawnCloud(L, m.x, m.y, 'p', Math.max(3, dmg * 0.25), 4);
    if (F.fireballOnHit && G.R.chance(F.fireballOnHit / 100)) G.fxAdd({ type: 'explosion', x: m.x, y: m.y, r: 1.5, life: 0.4, color: '#ff7a1a' }),
      L.monsters.forEach(o => !o.dead && G.dist(o.x, o.y, m.x, m.y) < 1.5 && G.damageMonster(o, G.R.int(...G.spellDmg(p, 'brasa')) || 8, { color: '#ff9b4a' }));
    if (F.novaOnHit && G.R.chance(F.novaOnHit / 100)) G.castNova(p, true);
  }
  return true;
};

G.knock = function (m, fx, fy, amt) {
  const L = G.game.L, d = G.dist(m.x, m.y, fx, fy) || 1;
  const nx = m.x + (m.x - fx) / d * amt, ny = m.y + (m.y - fy) / d * amt;
  if (L.free(nx, ny)) { m.x = nx; m.y = ny; }
  m.st.stun = 0.35;
};

G.hurtPlayer = function (dmg, kind = 'phys', src = null) {
  const g = G.game, p = g.player;
  if (p.dead || g.L.town) return;
  if (kind === 'phys' && p.block && G.R.chance(p.block / 100)) { G.fxText(p.x, p.y, 'bloqueo', '#cfc7b2', 0.9); return; }
  if (kind === 'fire') dmg *= 1 - p.resFire / 100;
  else if (kind !== 'phys') dmg *= 1 - p.resAll / 100;
  dmg = Math.max(1, Math.round(dmg));
  p.life -= dmg; p.hurtFlash = 0.25;
  G.fxText(p.x, p.y, String(dmg), '#ff5a4a', 1);
  G.audio.play('hurt');
  if (src && p.thorns && kind === 'phys') G.damageMonster(src, p.thorns, { color: '#c9a46a' });
  if (src && p.fx.chainWhenHit && G.R.chance(p.fx.chainWhenHit / 100)) G.castChain(p.x, p.y, G.spellDmg(p, 'cadena'), null);
  if (p.life <= 0) G.playerDie();
};

G.monsterHitsPlayer = function (m) {
  const p = G.game.player;
  const chance = G.clamp(0.75 + (m.lvl * 2 - p.ac) / 100, 0.15, 0.95);
  if (!G.R.chance(chance)) { G.fxText(p.x, p.y, 'esquiva', '#8d8a82', 0.8); return; }
  G.hurtPlayer(rint(m.dmg[0], m.dmg[1]), 'phys', m);
};

// ---------------- Proyectiles ----------------
G.shoot = function (L, owner, x, y, tx, ty, opt) {
  const d = G.dist(x, y, tx, ty) || 1, sp = opt.speed || 9;
  L.projectiles.push({
    owner, x, y, vx: (tx - x) / d * sp, vy: (ty - y) / d * sp, life: opt.range ? opt.range / sp : 1.4, kind: opt.kind,
    dmg: opt.dmg, pierce: opt.pierce || 0, hit: new Set(), src: opt.src, aoe: opt.aoe || 0, dtype: opt.dtype || 'phys', player: owner === 'p',
  });
};

G.updateProjectiles = function (L, dt) {
  const p = G.game.player;
  for (const pr of L.projectiles) {
    const steps = 3;
    for (let s = 0; s < steps && !pr.dead; s++) {
      pr.x += pr.vx * dt / steps; pr.y += pr.vy * dt / steps;
      if (!L.free(pr.x, pr.y) && L.get(Math.floor(pr.x), Math.floor(pr.y)) !== G.TILE.WATER) { G.projEnd(L, pr); break; }
      if (pr.owner === 'p') {
        for (const m of L.monsters) {
          if (m.dead || pr.hit.has(m) || G.dist(m.x, m.y, pr.x, pr.y) > 0.35 + m.size * 0.3) continue;
          pr.hit.add(m);
          if (pr.kind === 'arrow') G.playerHit(m, { mult: pr.mult || 1 });
          else if (!pr.aoe) G.damageMonster(m, typeof pr.dmg === 'number' ? pr.dmg : rint(pr.dmg[0], pr.dmg[1]), { color: '#ffb36a' });
          if (pr.pierce > 0) pr.pierce--; else { G.projEnd(L, pr); break; }
        }
      } else if (!p.dead && G.dist(p.x, p.y, pr.x, pr.y) < 0.45) {
        G.hurtPlayer(rint(pr.dmg[0], pr.dmg[1]), pr.dtype, pr.src);
        if (pr.kind === 'poison' && !G.game.L.town) p.poison = { dps: pr.dmg[0] * 0.3, t: 3 };
        G.projEnd(L, pr);
      }
    }
    pr.life -= dt;
    if (pr.kind === 'fire' && G.R() < 0.7) G.spark(L, pr.x, pr.y, 22, G.R() < 0.5 ? 'rgba(255,150,40,1)' : 'rgba(255,70,20,1)');
    if (pr.life <= 0 && !pr.dead) G.projEnd(L, pr);
  }
  L.projectiles = L.projectiles.filter(p => !p.dead);
};

G.projEnd = function (L, pr) {
  pr.dead = true;
  if (pr.aoe) {
    G.fxAdd({ type: 'explosion', x: pr.x, y: pr.y, r: pr.aoe, life: 0.4, color: pr.kind === 'fire' ? '#ff7a1a' : '#8fd65a' });
    if (pr.kind === 'fire') G.spark(L, pr.x, pr.y, 10, 'rgba(255,130,40,1)', 14);
    G.audio.play('fire');
    if (pr.owner === 'p') for (const m of L.monsters) {
      if (!m.dead && G.dist(m.x, m.y, pr.x, pr.y) < pr.aoe + m.size * 0.3) G.damageMonster(m, rint(pr.dmg[0], pr.dmg[1]), { color: '#ffb36a' });
    }
  }
};

// Nubes venenosas (jugador 'p' o monstruo 'm')
G.spawnCloud = function (L, x, y, owner, dps, t) {
  L.effects.push({ type: 'cloud', x, y, r: 1.6, owner, dps, life: t, t: 0, tick: 0 });
};

// ---------------- Hechizos ----------------
G.castChain = function (x, y, dmg, first) {
  const L = G.game.L, hit = new Set();
  let cx = x, cy = y, cur = first;
  if (!cur) {
    let best = null, bd = 7;
    for (const m of L.monsters) if (!m.dead) { const d = G.dist(m.x, m.y, x, y); if (d < bd && G.los(L, x, y, m.x, m.y)) { bd = d; best = m; } }
    cur = best;
  }
  for (let jumps = 0; cur && jumps < 4; jumps++) {
    hit.add(cur);
    G.fxAdd({ type: 'bolt', x: cx, y: cy, x2: cur.x, y2: cur.y, life: 0.25, color: '#bfe6ff' });
    G.damageMonster(cur, rint(dmg[0], dmg[1]), { color: '#bfe6ff', noChain: true });
    cx = cur.x; cy = cur.y;
    let nxt = null, bd = 4.5;
    for (const m of L.monsters) if (!m.dead && !hit.has(m)) { const d = G.dist(m.x, m.y, cx, cy); if (d < bd) { bd = d; nxt = m; } }
    cur = nxt;
  }
  G.audio.play('zap');
};

G.castNova = function (p, free) {
  const L = G.game.L, dmg = G.spellDmg(p, 'escarcha');
  G.fxAdd({ type: 'nova', x: p.x, y: p.y, r: 4.2, life: 0.5, color: '#bde9ff' });
  G.audio.play('frost');
  for (const m of L.monsters) if (!m.dead && G.dist(m.x, m.y, p.x, p.y) < 4.2) {
    G.damageMonster(m, rint(dmg[0], dmg[1]), { color: '#bde9ff' });
    m.st.slow = 3;
  }
};

// Lanza el hechizo seleccionado hacia (tx, ty) en coordenadas del mundo
G.castSpell = function (key, tx, ty, targetM) {
  const g = G.game, p = g.player, L = g.L;
  if (!p.spells[key] || p.dead) return false;
  if (L.town && key !== 'sanar') { G.msg('Aquí no puedes lanzar hechizos de combate.', '#aaa'); return false; }
  const cost = G.spellCost(p, key);
  if (p.mana < cost) { G.msg('No tienes suficiente maná.', '#7aa8ff'); return false; }
  if (p.castCd > 0) return false;
  p.castCd = 0.45 / Math.max(0.6, p.aspd || 1);
  if (targetM) { tx = targetM.x; ty = targetM.y; }
  p.facing = (tx - ty) - (p.x - p.y) >= 0 ? 1 : -1;
  p.swing = 0.25;
  switch (key) {
    case 'brasa':
      G.shoot(L, 'p', p.x, p.y, tx, ty, { kind: 'fire', dmg: G.spellDmg(p, key), speed: 8, aoe: 1.3, range: 10 });
      G.audio.play('fire'); break;
    case 'cadena': {
      let best = targetM, bd = 3;
      if (!best) for (const m of L.monsters) if (!m.dead && L.light[L.idx(m.x | 0, m.y | 0)] > 0) { const d = G.dist(m.x, m.y, tx, ty); if (d < bd) { bd = d; best = m; } }
      G.castChain(p.x, p.y, G.spellDmg(p, key), best); break;
    }
    case 'escarcha': G.castNova(p); break;
    case 'sanar': {
      const lv = G.spellLevel(p, key), amt = Math.round(10 + p.mag * 0.6 + lv * 8 + p.lvl * 2);
      p.life = Math.min(p.maxLife, p.life + amt); p.poison = null;
      G.fxAdd({ type: 'nova', x: p.x, y: p.y, r: 1.2, life: 0.5, color: '#ffe08a' });
      G.fxText(p.x, p.y, '+' + amt, '#9fe08a'); G.audio.play('heal'); break;
    }
    case 'paso': {
      const x = Math.floor(tx), y = Math.floor(ty);
      if (!L.passable(x, y) || L.light[L.idx(x, y)] <= 0) { G.msg('No puedes ir ahí.', '#aaa'); p.castCd = 0; return false; }
      G.fxAdd({ type: 'nova', x: p.x, y: p.y, r: 1, life: 0.4, color: '#b48cff' });
      p.x = x + 0.5; p.y = y + 0.5; p.path = []; p.target = null;
      G.fxAdd({ type: 'nova', x: p.x, y: p.y, r: 1, life: 0.4, color: '#b48cff' });
      G.audio.play('portal'); break;
    }
    case 'sismico': {
      G.fxAdd({ type: 'nova', x: p.x, y: p.y, r: 2.3, life: 0.35, color: '#d9b36c' });
      G.audio.play('swing');
      for (const m of L.monsters) if (!m.dead && G.dist(m.x, m.y, p.x, p.y) < 2.3 + m.size * 0.3) {
        if (G.playerHit(m, { mult: 1 + 0.1 * G.spellLevel(p, key), sure: G.R.chance(0.5) }) && !m.boss) G.knock(m, p.x, p.y, 0.6);
      }
      break;
    }
    case 'lluvia': {
      const ang = Math.atan2(ty - p.y, tx - p.x), n = 5 + Math.floor((G.spellLevel(p, key) - 1) / 2);
      for (let i = 0; i < n; i++) {
        const a = ang + (i - (n - 1) / 2) * 0.16;
        const pr = { kind: 'arrow', speed: 11, range: 10, pierce: p.fx.pierce || 0 };
        G.shoot(L, 'p', p.x, p.y, p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 5, pr);
        L.projectiles[L.projectiles.length - 1].mult = p.ranged ? 0.75 : 0.5;
      }
      G.audio.play('bow'); break;
    }
    case 'veneno': {
      const lv = G.spellLevel(p, key), d = G.spellDmg(p, key);
      G.spawnCloud(L, tx, ty, 'p', (d[0] + d[1]) / 2 * (1 + lv * 0.1), 5);
      G.audio.play('fire'); break;
    }
  }
  p.mana -= cost;
  return true;
};

// Ataque básico del jugador al monstruo objetivo
G.playerAttack = function (m, tx, ty) {
  const p = G.game.player, L = G.game.L;
  p.atkCd = 1 / (1.6 * p.aspd);
  p.swing = 0.3;
  if (m) { tx = m.x; ty = m.y; }
  p.facing = (tx - ty) - (p.x - p.y) >= 0 ? 1 : -1;
  if (p.ranged) {
    const n = 1 + (p.fx.multishot || 0), ang = Math.atan2(ty - p.y, tx - p.x);
    for (let i = 0; i < n; i++) {
      const a = ang + (i - (n - 1) / 2) * 0.14;
      G.shoot(L, 'p', p.x, p.y, p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 5, { kind: 'arrow', speed: 12, range: 11, pierce: p.fx.pierce ? 2 : 0 });
    }
    G.audio.play('bow');
  } else if (m) {
    G.audio.play('swing');
    G.playerHit(m);
    if (p.fx.cleave) for (const o of L.monsters) if (o !== m && !o.dead && G.dist(o.x, o.y, p.x, p.y) < 1.8) G.playerHit(o, { mult: 0.6 });
  }
};

// ---------------- Inteligencia de los monstruos ----------------
function moveToward(L, m, tx, ty, speed, dt) {
  const d = G.dist(m.x, m.y, tx, ty);
  if (d < 0.05) return;
  const step = Math.min(d, speed * dt), nx = m.x + (tx - m.x) / d * step, ny = m.y + (ty - m.y) / d * step;
  const r = 0.25;
  const okX = L.passable(Math.floor(nx + Math.sign(nx - m.x) * r), Math.floor(m.y)) || m.ai === 'flyerx';
  const okY = L.passable(Math.floor(m.x), Math.floor(ny + Math.sign(ny - m.y) * r));
  if (okX) m.x = nx;
  if (okY) m.y = ny;
  m.facing = (tx - ty) - (m.x - m.y) >= 0 ? 1 : -1;
  m.moving = true;
}

function chase(L, m, p, speed, dt) {
  if (G.los(L, m.x, m.y, p.x, p.y)) { m.path = []; moveToward(L, m, p.x, p.y, speed, dt); return; }
  m.pathT -= dt;
  if (m.pathT <= 0 || !m.path.length) {
    m.path = G.findPath(L, m.x | 0, m.y | 0, p.x | 0, p.y | 0, 900);
    m.pathT = 0.7 + G.R() * 0.4;
  }
  if (m.path.length) {
    const [nx, ny] = m.path[0];
    moveToward(L, m, nx + 0.5, ny + 0.5, speed, dt);
    if (G.dist(m.x, m.y, nx + 0.5, ny + 0.5) < 0.2) m.path.shift();
  }
}

G.updateMonsters = function (L, dt) {
  const p = G.game.player;
  const alive = L.monsters.filter(m => !m.dead);
  for (const m of alive) {
    m.anim += dt; m.moving = false;
    if (m.flash > 0) m.flash -= dt;
    // Estados alterados
    const st = m.st;
    if (st.burn) { G.damageMonsterDot(m, st.burn.dps * dt, '#ff9b4a'); if ((st.burn.t -= dt) <= 0) st.burn = null; }
    if (st.poison) { G.damageMonsterDot(m, st.poison.dps * dt, '#8fd65a'); if ((st.poison.t -= dt) <= 0) st.poison = null; }
    if (m.dead) continue;
    if (st.stun > 0) { st.stun -= dt; continue; }
    const slow = st.slow > 0 ? 0.4 : 1; if (st.slow > 0) st.slow -= dt;
    const d = G.dist(m.x, m.y, p.x, p.y);
    if (p.dead) { m.state = 'idle'; continue; }
    if (m.state === 'idle') {
      if (d < (m.boss ? 11 : 8.5) && G.los(L, m.x, m.y, p.x, p.y)) {
        m.state = 'hunt';
        if (m.boss) { G.audio.play('boss'); G.msg(`¡${m.name} te ha visto!`, '#ff6a4a'); }
        // Despierta a los compañeros cercanos
        for (const o of alive) if (o.state === 'idle' && G.dist(o.x, o.y, m.x, m.y) < 4) o.state = 'hunt';
      } else continue;
    }
    m.cd -= dt;
    const reach = 0.85 + m.size * 0.35, sp = m.spd * slow;
    switch (m.ai) {
      case 'melee': case 'flyer':
        if (d > reach) {
          if (m.ai === 'flyer') {
            const a = m.anim * 3, ox = Math.cos(a) * 0.9, oy = Math.sin(a * 1.3) * 0.9;
            if (G.los(L, m.x, m.y, p.x, p.y)) moveToward(L, m, p.x + ox, p.y + oy, sp, dt); else chase(L, m, p, sp, dt);
          } else chase(L, m, p, sp, dt);
        } else if (m.cd <= 0) { m.cd = 1.2 + G.R() * 0.5; m.atk = 0.3; G.monsterHitsPlayer(m); }
        break;
      case 'charger':
        if (m.dash > 0) {
          m.dash -= dt; moveToward(L, m, m.dashX, m.dashY, sp * 2.6, dt);
          if (d < reach && m.cd <= 0) { m.cd = 1; m.dash = 0; m.atk = 0.3; G.monsterHitsPlayer(m); }
        } else if (d > reach) {
          if (d < 6 && m.special <= 0 && G.los(L, m.x, m.y, p.x, p.y)) { m.dash = 0.7; m.dashX = p.x; m.dashY = p.y; m.special = 4; }
          else chase(L, m, p, sp, dt);
        } else if (m.cd <= 0) { m.cd = 1.1; m.atk = 0.3; G.monsterHitsPlayer(m); }
        m.special -= dt; break;
      case 'ranged': case 'caster': case 'healer': case 'blinker': {
        const sees = G.los(L, m.x, m.y, p.x, p.y);
        if (m.ai === 'healer' && (m.special -= dt) <= 0) {
          m.special = 4;
          for (const o of alive) if (o !== m && G.dist(o.x, o.y, m.x, m.y) < 5 && o.hp < o.maxHp) {
            o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.25);
            G.fxAdd({ type: 'nova', x: o.x, y: o.y, r: 0.8, life: 0.4, color: '#9fe08a' });
          }
        }
        if (m.ai === 'blinker' && (m.special -= dt) <= 0 && d > 3) {
          m.special = 5;
          for (let k = 0; k < 10; k++) {
            const a = G.R() * 6.28, r = 2.5 + G.R() * 2, nx = p.x + Math.cos(a) * r, ny = p.y + Math.sin(a) * r;
            if (L.passable(nx | 0, ny | 0) && G.los(L, nx, ny, p.x, p.y)) {
              G.fxAdd({ type: 'nova', x: m.x, y: m.y, r: 0.9, life: 0.35, color: '#c46a8a' });
              m.x = (nx | 0) + 0.5; m.y = (ny | 0) + 0.5; break;
            }
          }
        }
        if (!sees || d > 8) chase(L, m, p, sp, dt);
        else if (d < 3.2 && m.ai !== 'blinker') {
          // Alejarse
          const ax = m.x + (m.x - p.x), ay = m.y + (m.y - p.y);
          moveToward(L, m, ax, ay, sp * 0.8, dt);
        }
        if (sees && d < 9 && m.cd <= 0) {
          m.cd = (m.ai === 'ranged' ? 1.7 : 2.3) + G.R() * 0.8; m.atk = 0.3;
          const kind = m.def.proj || 'arrow';
          const spd = { arrow: 9, poison: 6, fire: 6.5, bolt: 11 }[kind];
          G.shoot(L, 'm', m.x, m.y, p.x, p.y, { kind, dmg: m.dmg, speed: spd, range: 11, src: m, dtype: kind === 'fire' ? 'fire' : kind === 'arrow' ? 'phys' : 'magic' });
        }
        if (d < reach && m.cd <= 0) { m.cd = 1.4; G.monsterHitsPlayer(m); }
        break;
      }
      case 'exploder':
        if (d > 1.1) chase(L, m, p, sp, dt);
        else {
          G.fxAdd({ type: 'explosion', x: m.x, y: m.y, r: 1.8, life: 0.5, color: '#d96ab0' });
          G.audio.play('fire');
          if (d < 1.8) G.hurtPlayer(G.R.int(m.dmg[0], m.dmg[1]), 'magic');
          G.spawnCloud(L, m.x, m.y, 'm', m.dmg[0] * 0.5, 3);
          m.dead = true; G.gainXp(p, m.xp);
        }
        break;
      case 'boss': G.bossAI(L, m, p, d, dt, sp, reach, alive); break;
    }
    if (m.atk > 0) m.atk -= dt;
  }
  // Separación entre monstruos
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
    const a = alive[i], b = alive[j], dd = G.dist(a.x, a.y, b.x, b.y), min = (a.size + b.size) * 0.3;
    if (dd < min && dd > 0.001) {
      const push = (min - dd) / 2, ux = (a.x - b.x) / dd, uy = (a.y - b.y) / dd;
      if (L.free(a.x + ux * push, a.y + uy * push) && !a.boss) { a.x += ux * push; a.y += uy * push; }
      if (L.free(b.x - ux * push, b.y - uy * push) && !b.boss) { b.x -= ux * push; b.y -= uy * push; }
    }
  }
  L.monsters = L.monsters.filter(m => !m.dead);
};

G.damageMonsterDot = function (m, amt, color) {
  m.dotAcc = (m.dotAcc || 0) + amt;
  if (m.dotAcc >= 1) { const n = Math.floor(m.dotAcc); m.dotAcc -= n; m.hp -= n; if (m.hp <= 0) G.killMonster(m); }
  if ((m.dotShow = (m.dotShow || 0) + amt) >= 5) { G.fxText(m.x, m.y, String(Math.round(m.dotShow)), color, 0.75); m.dotShow = 0; }
};

G.bossAI = function (L, m, p, d, dt, sp, reach, alive) {
  const hpPct = m.hp / m.maxHp, enraged = hpPct < 0.5;
  m.summonCd -= dt; m.special -= dt;
  const kids = alive.filter(o => o.summoned).length;
  if (m.summonCd <= 0 && kids < 6) {
    m.summonCd = enraged ? 6 : 9;
    const n = m.def.boss === 1 ? 3 : 3;
    for (let i = 0; i < n; i++) {
      const a = G.R() * 6.28, x = m.x + Math.cos(a) * 1.8, y = m.y + Math.sin(a) * 1.8;
      if (L.passable(x | 0, y | 0)) {
        const k = G.makeMonster(m.def.summon, L.depth, x, y); k.state = 'hunt'; k.summoned = true; k.xp = Math.round(k.xp * 0.3);
        L.monsters.push(k);
        G.fxAdd({ type: 'nova', x, y, r: 0.8, life: 0.4, color: m.def.col });
      }
    }
  }
  // Ataque especial: proyectiles en abanico o anillo
  if (m.def.proj && m.special <= 0 && d < 10) {
    m.special = enraged ? 2.5 : 3.8;
    const n = m.def.boss >= 3 ? (enraged ? 12 : 8) : 5, base = Math.atan2(p.y - m.y, p.x - m.x);
    for (let i = 0; i < n; i++) {
      const a = m.def.boss >= 3 ? i / n * 6.28 : base + (i - (n - 1) / 2) * 0.2;
      G.shoot(L, 'm', m.x, m.y, m.x + Math.cos(a) * 5, m.y + Math.sin(a) * 5,
        { kind: m.def.proj, dmg: [Math.round(m.dmg[0] * 0.6), Math.round(m.dmg[1] * 0.6)], speed: 6, range: 12, src: m, dtype: m.def.proj === 'fire' ? 'fire' : 'magic' });
    }
  }
  if (m.def.boss === 4 && enraged && (m.blink = (m.blink || 7) - dt) <= 0 && d > 4) {
    m.blink = 7;
    G.fxAdd({ type: 'explosion', x: m.x, y: m.y, r: 1.6, life: 0.4, color: '#ff5a2a' });
    const a = G.R() * 6.28; const nx = p.x + Math.cos(a) * 2, ny = p.y + Math.sin(a) * 2;
    if (L.passable(nx | 0, ny | 0)) { m.x = nx; m.y = ny; }
  }
  if (sp > 0 && d > reach) chase(L, m, p, sp * (enraged ? 1.25 : 1), dt);
  else if (d <= reach + 0.3 && m.cd <= 0) { m.cd = enraged ? 0.9 : 1.3; m.atk = 0.35; G.monsterHitsPlayer(m); }
};
