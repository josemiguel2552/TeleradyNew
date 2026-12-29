// Objetos: generación, nombres, descripciones y precios.
'use strict';
let ITEM_ID = 1;

G.STAT_NAMES = {
  dmgPct: v => `+${v}% de daño`, toHit: v => `+${v} de precisión`, fireDmg: v => `+${v} de daño de fuego`,
  ltgDmg: v => `+${v} de daño de rayo`, leech: v => `Roba ${v}% de vida`, acPct: v => `+${v}% de defensa`,
  resAll: v => `+${v}% a todas las resistencias`, fireRes: v => `+${v}% de resistencia al fuego`,
  mana: v => `+${v} de maná`, life: v => `+${v} de vida`, str: v => `${v >= 0 ? '+' : ''}${v} de fuerza`,
  dex: v => `+${v} de destreza`, mag: v => `+${v} de magia`, vit: v => `${v >= 0 ? '+' : ''}${v} de vitalidad`,
  ias: v => `+${v}% de velocidad de ataque`, light: v => `+${v} de radio de luz`, thorns: v => `Refleja ${v} de daño`,
  regen: v => `Regenera ${v} de vida por segundo`, goldFind: v => `+${v}% de oro encontrado`,
  spellLvl: v => `+${v} nivel a todos los hechizos`, manaCost: v => `${v}% de coste de maná`,
};
G.FX_NAMES = {
  crit: v => `${v}% de golpe crítico (daño doble)`, poisonCloud: v => `${v}% de crear una nube venenosa`,
  chain: v => `${v}% de lanzar Cadena de rayos al golpear`, freeze: v => `${v}% de congelar al enemigo`,
  knock: () => 'Empuja a los enemigos', execute: v => `${v}% de rematar al instante (no jefes)`,
  cleave: () => 'Golpea también a los enemigos de alrededor', explodeOnKill: v => `Los enemigos mueren estallando (${v}% de su vida)`,
  burn: v => `Quema: ${v}% del daño extra durante 3 s`, poison: v => `Envenena: ${v}% del daño extra durante 4 s`,
  pierce: () => 'Las flechas atraviesan enemigos', multishot: v => `Dispara ${v} flechas adicionales`,
  fireballOnHit: v => `${v}% de lanzar Orbe de brasa al golpear`, manaLeech: v => `Roba ${v}% de maná`,
  novaOnHit: v => `${v}% de lanzar Nova de escarcha al golpear`, leechBonus: v => `Roba ${v}% de vida adicional`,
  healOnKill: v => `Recuperas ${v} de vida por cada enemigo vencido`, chainWhenHit: v => `${v}% de lanzar rayos cuando te golpean`,
};
G.TYPE_NAMES = { w: 'Arma', a: 'Armadura', h: 'Casco', s: 'Escudo', r: 'Anillo', m: 'Amuleto' };

function rollRange(r, rng) { return rng.int(r[0], r[1]); }

G.makeBase = function (key, ilvl, rng = G.R) {
  const b = G.BASES[key];
  const it = {
    id: ITEM_ID++, base: key, t: b.t, name: b.n, rarity: 'normal', ilvl,
    req: { ...b.req }, stats: {}, fx: {}, kind: b.kind, bow: !!b.bow, two: !!b.two, staff: !!b.staff, jewel: !!b.jewel,
  };
  if (b.dmg) it.dmg = [...b.dmg], it.spd = b.spd;
  if (b.ac) it.ac = rollRange(b.ac, rng);
  if (b.block) it.block = b.block;
  it.basePrice = b.price;
  return it;
};

function applyAffix(it, aff, rng) {
  for (const k in aff.s) it.stats[k] = (it.stats[k] || 0) + rollRange(aff.s[k], rng);
}
function fits(aff, it) {
  if (aff.all) return true;
  if (it.t === 'w') return !!aff.w;
  if (it.t === 'r' || it.t === 'm') return !!aff.j;
  return !!aff.a;
}

G.makeMagic = function (key, ilvl, rng = G.R) {
  const it = G.makeBase(key, ilvl, rng);
  it.rarity = 'magic';
  const pre = G.PREFIXES.filter(a => a.lv <= ilvl && fits(a, it));
  const suf = G.SUFFIXES.filter(a => a.lv <= ilvl && fits(a, it));
  let p = null, s = null;
  const roll = rng();
  if ((roll < 0.4 || it.jewel) && pre.length) p = rng.pick(pre);
  if ((roll >= 0.3 || !p) && suf.length) s = rng.pick(suf);
  if (p) applyAffix(it, p, rng);
  if (s) applyAffix(it, s, rng);
  it.name = [it.name, p ? p.n : '', s ? s.n : ''].filter(Boolean).join(' ');
  return it;
};

G.makeUnique = function (u, rng = G.R) {
  const it = G.makeBase(u.base, u.lv, rng);
  it.rarity = 'unique'; it.name = u.n; it.lore = u.lore;
  it.stats = { ...u.s }; it.fx = { ...u.fx };
  return it;
};

G.makeConsumable = function (t, sub) {
  const it = { id: ITEM_ID++, t, sub, rarity: 'normal', stack: 1 };
  if (t === 'potion') {
    it.name = { life: 'Poción de vida', mana: 'Poción de maná', full: 'Elixir de restauración' }[sub];
    it.basePrice = { life: 30, mana: 30, full: 150 }[sub];
  } else if (t === 'scroll') {
    it.name = 'Pergamino de retorno'; it.basePrice = 60;
  } else if (t === 'tome') {
    it.name = 'Tomo: ' + G.SPELLS[sub].name; it.basePrice = 400 + G.SPELLS[sub].req * 30;
  }
  return it;
};

// Botín aleatorio para un nivel. Devuelve un objeto o null.
G.rollLoot = function (ilvl, quality = 0, rng = G.R) {
  const r = rng();
  if (r < 0.28) return G.makeConsumable('potion', rng.chance(0.65) ? 'life' : (rng.chance(0.9) ? 'mana' : 'full'));
  if (r < 0.34) return G.makeConsumable('scroll', 'portal');
  if (r < 0.37 + quality * 0.05) {
    const choices = Object.keys(G.SPELLS).filter(k => G.SPELLS[k].req <= 15 + ilvl * 4 && !['sismico', 'lluvia'].includes(k));
    return G.makeConsumable('tome', rng.pick(choices));
  }
  // Equipo
  const uChance = 0.012 + quality * 0.06 + ilvl * 0.0006;
  if (rng() < uChance) {
    const us = G.UNIQUES.filter(u => u.lv <= ilvl + 2);
    if (us.length) return G.makeUnique(rng.pick(us), rng);
  }
  const keys = Object.keys(G.BASES).filter(k => G.BASES[k].q <= ilvl && G.BASES[k].q >= ilvl - 12);
  const key = rng.pick(keys.length ? keys : ['daga']);
  const magicChance = G.BASES[key].jewel ? 1 : 0.28 + quality * 0.25 + Math.min(0.2, ilvl * 0.01);
  return rng() < magicChance ? G.makeMagic(key, ilvl, rng) : G.makeBase(key, ilvl, rng);
};

G.itemPrice = function (it) {
  let p = it.basePrice || 10;
  if (it.rarity === 'magic') p *= 2.2 + Object.keys(it.stats).length * 0.8;
  if (it.rarity === 'unique') p *= 8;
  return Math.max(1, Math.round(p));
};
G.sellPrice = it => Math.max(1, Math.round(G.itemPrice(it) / 4));

G.itemColor = it => it.rarity === 'unique' ? '#e8b64a' : it.rarity === 'magic' ? '#7aa8ff' : '#e9e4d8';

// Descripción en HTML para la ficha del objeto.
// Clave del icono ilustrado de cada objeto (lo usa la capa gráfica)
G.iconKey = function (it) {
  if (it.t === 'w') return it.bow || it.kind === 'bow' ? 'bow' : it.staff || it.kind === 'staff' ? 'staff' : it.kind === 'axe' ? 'axe' : it.kind === 'mace' ? 'mace' : it.two ? 'blade2' : 'blade';
  return { a: 'armor', h: 'helm', s: 'shield', r: 'ring', m: 'amulet', scroll: 'scroll', tome: 'tome', gold: 'gold' }[it.t] || (it.t === 'potion' ? 'potion_' + it.sub : 'gold');
};

G.itemHTML = function (it, player) {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = [];
  L.push(`<b style="color:${G.itemColor(it)}">${esc(it.name)}</b>`);
  if (it.t === 'potion') L.push({ life: 'Recupera gran parte de la vida.', mana: 'Recupera gran parte del maná.', full: 'Restaura vida y maná por completo.' }[it.sub]);
  else if (it.t === 'scroll') L.push('Abre un portal a la aldea y otro de vuelta aquí.');
  else if (it.t === 'tome') {
    const sp = G.SPELLS[it.sub];
    L.push(esc(sp.desc));
    L.push(`Requiere ${sp.req} de magia. Si ya lo conoces, sube su nivel.`);
  } else {
    const typ = G.TYPE_NAMES[it.t] + (it.two ? ' a dos manos' : '');
    L.push(`<span class="dim">${typ}${it.rarity === 'unique' ? ' · especial' : it.rarity === 'magic' ? ' · mágico' : ''}</span>`);
    if (it.dmg) L.push(`Daño: ${it.dmg[0]}–${it.dmg[1]}${it.bow ? ' (a distancia)' : ''}`);
    if (it.ac) L.push(`Defensa: ${it.ac}`);
    if (it.block) L.push(`Bloqueo: ${it.block}%`);
    for (const k in it.stats) if (G.STAT_NAMES[k]) L.push(`<span class="blue">${G.STAT_NAMES[k](it.stats[k])}</span>`);
    for (const k in it.fx) if (G.FX_NAMES[k]) L.push(`<span class="gold">${G.FX_NAMES[k](it.fx[k])}</span>`);
    const req = Object.entries(it.req || {}).filter(([, v]) => v > 0);
    if (req.length) {
      const nm = { str: 'Fue', dex: 'Des', mag: 'Mag' };
      L.push('Requiere: ' + req.map(([k, v]) => {
        const ok = !player || player.base[k] + (player.bonus[k] || 0) >= v;
        return `<span class="${ok ? '' : 'red'}">${nm[k]} ${v}</span>`;
      }).join(', '));
    }
    if (it.lore) L.push(`<i class="dim">${esc(it.lore)}</i>`);
  }
  return L.join('<br>');
};
