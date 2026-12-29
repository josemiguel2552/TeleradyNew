// Interfaz: barra inferior, paneles, tiendas, diálogos y pantallas.
'use strict';
G.ui = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let lastStrip = '', open = null, sel = null, shop = null, stock = [], bannerT = 0, chosen = 'mercenaria';
  const P = () => G.game.player;

  function init() {
    document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { G.audio.init(); G.audio.play('click'); toggle(b.dataset.open); }));
    document.querySelectorAll('.close').forEach(b => b.addEventListener('click', () => closeAll()));
    $('belt').addEventListener('click', e => {
      const s = e.target.closest('[data-b]'); if (!s) return;
      const i = +s.dataset.b, it = P().belt[i]; if (it) G.useItem(it, 'belt', i);
    });
    $('spellBtn').addEventListener('click', () => { G.audio.init(); G.quickCast(); });
    $('muteBtn').addEventListener('click', () => { $('muteBtn').textContent = G.audio.toggle() ? 'Sonido: no' : 'Sonido: sí'; });
    $('muteBtn').textContent = G.audio.muted ? 'Sonido: no' : 'Sonido: sí';
    $('mapBtn').addEventListener('click', () => { G.input.showMap = !G.input.showMap; });
    $('invp').addEventListener('click', invClick);
    $('stats').addEventListener('click', e => {
      const b = e.target.closest('[data-stat]'); if (!b) return;
      const p = P(); if (p.points <= 0) return;
      p.base[b.dataset.stat]++; p.points--; G.recalc(p); refresh();
    });
    $('spellList').addEventListener('click', e => {
      const b = e.target.closest('[data-spell]'); if (!b) return;
      P().curSpell = b.dataset.spell; refresh(); G.audio.play('click');
    });
    $('shopList').addEventListener('click', e => {
      const b = e.target.closest('[data-buy]'); if (!b) return;
      buy(+b.dataset.buy);
    });
    $('classes').addEventListener('click', e => {
      const b = e.target.closest('[data-cls]'); if (!b) return;
      chosen = b.dataset.cls; renderClasses();
    });
    $('newGame').addEventListener('click', () => {
      G.audio.init();
      if (G.hasSave() && !$('newGame').dataset.confirm) { $('newGame').dataset.confirm = 1; $('newGame').textContent = 'Se borrará la partida guardada. ¿Seguro?'; return; }
      hideTitle(); G.startGame(chosen);
    });
    $('continueGame').addEventListener('click', () => { G.audio.init(); const s = G.loadSave(); if (s) { hideTitle(); G.startGame(null, s); } });
    $('respawn').addEventListener('click', () => { $('death').hidden = true; G.respawn(); });
    $('victoryOk').addEventListener('click', () => { $('victory').hidden = true; G.enterLevel(0, 'start'); });
    $('helpBtn').addEventListener('click', () => toggle('help'));
  }

  function title() {
    $('title').hidden = false;
    $('continueGame').hidden = !G.hasSave();
    renderClasses();
  }
  function hideTitle() { $('title').hidden = true; }
  function renderClasses() {
    $('classes').innerHTML = Object.entries(G.CLASSES).map(([k, c]) =>
      `<button data-cls="${k}" class="cls ${k === chosen ? 'on' : ''}"><b>${c.name}</b><span>${c.desc}</span>
       <small>Fue ${c.str} · Des ${c.dex} · Mag ${c.mag} · Vit ${c.vit}</small></button>`).join('');
  }

  function paused() { return !G.game || !$('title').hidden || !$('death').hidden || !$('victory').hidden; }

  function toggle(name) {
    if (open === name) { closeAll(); return; }
    closeAll(); open = name;
    if (name === 'invp') { $('invp').hidden = false; }
    else if (name === 'charp') $('charp').hidden = false;
    else if (name === 'spellp') $('spellp').hidden = false;
    else if (name === 'help') $('help').hidden = false;
    refresh();
  }
  function closeAll() {
    for (const id of ['invp', 'charp', 'spellp', 'shopp', 'talkp', 'help']) $(id).hidden = true;
    open = null; shop = null; sel = null; refresh();
  }

  function handleKey(k, e) {
    const p = P();
    if (k === 'escape') { closeAll(); return true; }
    if (k === 'i' || k === 'b') { toggle('invp'); return true; }
    if (k === 'c') { toggle('charp'); return true; }
    if (k === 's') { toggle('spellp'); return true; }
    if (k === 'tab' || k === 'm') { G.input.showMap = !G.input.showMap; return true; }
    if (k === 'h' || k === '?') { toggle('help'); return true; }
    if (k === 'q' || k === ' ') { G.quickCast(); return true; }
    if ('1234'.includes(k) && k.length === 1) { const i = +k - 1, it = p.belt[i]; if (it) G.useItem(it, 'belt', i); return true; }
    if (/^f[1-8]$/.test(k)) {
      const ks = Object.keys(p.spells), s = ks[+k.slice(1) - 1];
      if (s) { p.curSpell = s; refresh(); G.msg('Hechizo: ' + G.SPELLS[s].name, G.SPELLS[s].color); }
      return true;
    }
    return false;
  }

  // ---------------- Inventario ----------------
  const spellIcon = k => G.ASSETS && G.ASSETS.ui && G.ASSETS.ui.spells && G.ASSETS.ui.spells[k] ? 'assets/' + G.ASSETS.ui.spells[k] : null;
  const GHOST = { h: 'helm', m: 'amulet', w: 'blade', a: 'armor', s: 'shield', r1: 'ring', r2: 'ring' };
  const ghostIcon = (s, n) => { const ic = G.ASSETS && G.ASSETS.icons && G.ASSETS.icons[GHOST[s]]; return ic ? `<img class="ico ghost" src="assets/${ic}" alt="${n}">` : `<small>${n}</small>`; };
  const SLOTS = [['h', 'Casco'], ['m', 'Amuleto'], ['w', 'Arma'], ['a', 'Armadura'], ['s', 'Escudo'], ['r1', 'Anillo'], ['r2', 'Anillo']];
  function itemIcon(it) {
    if (!it) return '';
    const AI = G.ASSETS && G.ASSETS.icons;
    if (AI) {
      const k = G.iconKey(it), bad = G.TYPE_NAMES[it.t] && !G.meetsReq(P(), it);
      if (AI[k]) return `<img class="ico ${bad ? 'bad' : ''} r-${it.rarity}" src="assets/${AI[k]}" alt="" draggable="false">`;
    }
    const c = G.itemColor(it), bad = G.TYPE_NAMES[it.t] && !G.meetsReq(P(), it);
    const sym = { w: it.bow ? '➶' : it.staff ? '⚚' : '⚔', a: '⛨', h: '⛑', s: '⛊', r: '◯', m: '♁', potion: '⚱', scroll: '✉', tome: '❖' }[it.t] || '?';
    const pc = it.t === 'potion' ? (it.sub === 'life' ? '#d8404a' : it.sub === 'mana' ? '#5a7aff' : '#e8c060') : c;
    return `<span class="ic ${bad ? 'bad' : ''}" style="color:${pc}">${sym}</span>`;
  }
  function invClick(e) {
    const cell = e.target.closest('[data-i],[data-eq]'); if (!cell) return;
    const p = P();
    if (cell.dataset.eq) {
      const slot = cell.dataset.eq;
      if (!p.equip[slot]) return;
      if (sel && sel.eq === slot) { G.unequip(slot); sel = null; }
      else sel = { eq: slot };
    } else {
      const i = +cell.dataset.i, it = p.inv[i];
      if (!it) { sel = null; }
      else if (sel && sel.i === i) { defaultAction(i); }
      else sel = { i };
    }
    G.audio.play('click'); refresh();
  }
  function defaultAction(i) {
    const p = P(), it = p.inv[i];
    if (!it) return;
    if (shop) { sell(i); return; }
    if (G.TYPE_NAMES[it.t]) G.equipItem(i); else G.useItem(it, 'inv', i);
    sel = null;
  }
  function renderInv() {
    const p = P();
    $('equip').innerHTML = SLOTS.map(([s, n]) => `<button class="slot ${sel && sel.eq === s ? 'sel' : ''}" data-eq="${s}" title="${n}">${p.equip[s] ? itemIcon(p.equip[s]) : ghostIcon(s, n)}</button>`).join('');
    $('grid').innerHTML = p.inv.map((it, i) => `<button class="cell ${sel && sel.i === i ? 'sel' : ''}" data-i="${i}">${itemIcon(it)}</button>`).join('');
    $('gold').textContent = G.fmt(p.gold) + ' de oro';
    // Ficha del objeto seleccionado
    let it = null, acts = '';
    if (sel && sel.i != null) {
      it = p.inv[sel.i];
      if (it) {
        if (shop) acts = `<button data-act="sell">Vender por ${G.sellPrice(it)} de oro</button>`;
        else if (G.TYPE_NAMES[it.t]) acts = `<button data-act="equip">Equipar</button>`;
        else acts = `<button data-act="use">Usar</button>`;
        acts += `<button data-act="drop" class="ghost">Tirar</button>`;
      }
    } else if (sel && sel.eq) {
      it = p.equip[sel.eq]; acts = `<button data-act="unequip">Quitar</button>`;
    }
    const cmp = it && G.TYPE_NAMES[it.t] && sel.i != null ? p.equip[it.t === 'r' ? 'r1' : it.t] : null;
    $('detail').innerHTML = it ? `<div>${G.itemHTML(it, p)}</div>${cmp ? `<div class="cmp"><span class="dim">Llevas puesto:</span><br>${G.itemHTML(cmp, p)}</div>` : ''}<div class="acts">${acts}</div>`
      : '<span class="dim">Toca un objeto para ver qué es. Tócalo otra vez para usarlo o equiparlo.</span>';
    $('detail').querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'equip') G.equipItem(sel.i);
      else if (a === 'use') G.useItem(p.inv[sel.i], 'inv', sel.i);
      else if (a === 'drop') G.dropFromInv(sel.i);
      else if (a === 'sell') sell(sel.i);
      else if (a === 'unequip') G.unequip(sel.eq);
      sel = null; refresh();
    });
  }

  // ---------------- Personaje y hechizos ----------------
  function renderChar() {
    const p = P(), C = G.CLASSES[p.cls];
    const row = (k, n) => `<div class="st"><span>${n}</span><b>${p.base[k]} <span class="dim">→</span> ${p[k]}</b>${p.points > 0 ? `<button data-stat="${k}" aria-label="Subir ${n}">+</button>` : '<i></i>'}</div>`;
    $('stats').innerHTML = `<p><b>${C.name}</b>, nivel ${p.lvl}${p.points ? ` · <span class="gold">${p.points} puntos libres</span>` : ''}</p>
      <div class="st dim"><span>Atributo</span><b>base → actual</b><i></i></div>
      ${row('str', 'Fuerza')}${row('dex', 'Destreza')}${row('mag', 'Magia')}${row('vit', 'Vitalidad')}
      <div class="derived">
        <span>Vida</span><b>${Math.round(p.life)}/${p.maxLife}</b><span>Maná</span><b>${Math.round(p.mana)}/${p.maxMana}</b>
        <span>Daño</span><b>${p.dmgMin}–${p.dmgMax}${p.fireDmg ? ` +${p.fireDmg} fuego` : ''}</b>
        <span>Armadura (defensa)</span><b>${p.ac}</b><span>Velocidad de ataque</span><b>${Math.round(p.aspd * 100)}%</b><span>Precisión</span><b>${Math.round(p.toHit)}</b>
        <span>Bloqueo</span><b>${p.block}%</b><span>Res. fuego</span><b>${p.resFire}%</b><span>Res. magia</span><b>${p.resAll}%</b>
        <span>Oro</span><b>${G.fmt(p.gold)}</b><span>Experiencia</span><b>${G.fmt(p.xp)} / ${G.fmt(G.xpNeeded(p.lvl))}</b><span>Nivel más hondo</span><b>${p.maxDepth}</b>
      </div>
      <p class="dim">Fuerza: daño cuerpo a cuerpo y armaduras. Destreza: precisión, defensa y arcos. Magia: maná y hechizos. Vitalidad: vida.</p>`;
  }
  function renderSpells() {
    const p = P();
    $('spellList').innerHTML = Object.keys(p.spells).map(k => {
      const sp = G.SPELLS[k], lv = G.spellLevel(p, k), d = G.spellDmg(p, k);
      return `<button data-spell="${k}" class="spell ${p.curSpell === k ? 'on' : ''}">
        ${spellIcon(k) ? `<img class="spico" src="${spellIcon(k)}" alt="">` : `<i style="background:${sp.color}"></i>`}<b>${sp.name}</b> <small>nivel ${lv} · ${G.spellCost(p, k)} maná</small>
        <span>${sp.desc}${sp.dmg[1] ? ` Daño ${d[0]}–${d[1]}.` : ''}</span></button>`;
    }).join('') + '<p class="dim">Los tomos de la vidente y del abismo enseñan hechizos nuevos. Clic derecho, Q, espacio o el botón redondo lanzan el hechizo elegido.</p>';
  }

  // ---------------- Tiendas ----------------
  function restock() {
    const lvl = P().lvl, r = G.rng((Math.random() * 1e9) | 0);
    const deep = Math.max(1, Math.min(24, Math.max(lvl, P().maxDepth)));
    stock = { healer: [], smith: [], witch: [] };
    stock.healer = [G.makeConsumable('potion', 'life'), G.makeConsumable('potion', 'life'), G.makeConsumable('potion', 'full')];
    for (let i = 0; i < 10; i++) {
      const keys = Object.keys(G.BASES).filter(k => !G.BASES[k].jewel && G.BASES[k].q <= deep + 1);
      const k = r.pick(keys);
      stock.smith.push(r.chance(0.45) ? G.makeMagic(k, deep, r) : G.makeBase(k, deep, r));
    }
    stock.witch = [G.makeConsumable('potion', 'mana'), G.makeConsumable('potion', 'mana'), G.makeConsumable('scroll', 'portal')];
    const tomes = Object.keys(G.SPELLS).filter(k => !['sismico', 'lluvia'].includes(k) && G.SPELLS[k].req <= 20 + deep * 3);
    for (let i = 0; i < 3; i++) stock.witch.push(G.makeConsumable('tome', r.pick(tomes)));
    if (deep >= 4) stock.witch.push(G.makeMagic('anillo', deep, r));
    if (deep >= 8) stock.witch.push(G.makeMagic('amuleto', deep, r));
  }
  const infinite = it => it.t === 'potion' || it.t === 'scroll';
  function renderShop() {
    const p = P(), list = stock[shop] || [];
    $('shopTitle').textContent = { healer: 'Curandera', smith: 'Herrería', witch: 'Vidente' }[shop];
    $('shopList').innerHTML = list.map((it, i) => {
      const price = G.itemPrice(it), can = p.gold >= price;
      return `<div class="ware"><div>${G.itemHTML(it, p)}</div><button data-buy="${i}" ${can ? '' : 'disabled'}>Comprar · ${G.fmt(price)}</button></div>`;
    }).join('') || '<p class="dim">No queda nada.</p>';
  }
  function buy(i) {
    const p = P(), list = stock[shop], it = list[i], price = G.itemPrice(it);
    if (p.gold < price) return;
    const copy = infinite(it) ? (it.t === 'potion' ? G.makeConsumable('potion', it.sub) : G.makeConsumable(it.t, it.sub)) : it;
    if (!G.addToInv(p, copy)) { G.msg('El inventario está lleno.', '#ff8a6a'); return; }
    p.gold -= price; G.audio.play('gold');
    if (!infinite(it)) list.splice(i, 1);
    refresh();
  }
  function sell(i) {
    const p = P(), it = p.inv[i]; if (!it) return;
    p.gold += G.sellPrice(it); p.inv[i] = null; G.audio.play('gold'); sel = null;
    if (shop === 'smith' && G.TYPE_NAMES[it.t]) stock.smith.push(it);
    refresh();
  }

  // ---------------- Diálogos ----------------
  function talk(n) {
    closeAll();
    const p = P();
    let extra = '';
    if (n.shop === 'healer') { p.life = p.maxLife; p.poison = null; extra = '<p class="gold">Ilse te cura por completo.</p>'; G.audio.play('heal'); }
    $('talkName').textContent = n.n;
    $('talkText').innerHTML = `<p>${esc(G.R.pick(n.talk))}</p>${extra}`;
    $('talkShop').hidden = !n.shop;
    $('talkShop').onclick = () => { $('talkp').hidden = true; shop = n.shop; open = 'shopp'; $('shopp').hidden = false; $('invp').hidden = false; refresh(); };
    $('talkp').hidden = false; open = 'talkp';
  }

  // ---------------- Pantallas ----------------
  function death() { $('death').hidden = false; }
  function victory() { $('victory').hidden = false; G.audio.play('unique'); }
  function banner(text) { $('banner').textContent = text; $('banner').classList.add('show'); bannerT = performance.now() + 2600; }
  function log(text, color) {
    const d = document.createElement('div'); d.textContent = text; d.style.color = color;
    const l = $('log'); l.appendChild(d);
    while (l.children.length > 6) l.removeChild(l.firstChild);
    setTimeout(() => d.classList.add('old'), 9000);
  }

  function refresh() {
    if (!G.game) return;
    const p = P();
    $('belt').innerHTML = p.belt.map((it, i) => `<button class="bslot" data-b="${i}" aria-label="Cinturón ${i + 1}">${itemIcon(it)}<em>${i + 1}</em></button>`).join('');
    const sp = G.SPELLS[p.curSpell];
    $('spellBtn').style.setProperty('--c', sp.color); $('spellBtn').title = sp.name;
    $('spellBtn').style.setProperty('--ico', spellIcon(p.curSpell) ? `url(${spellIcon(p.curSpell)})` : 'none');
    $('spellName').textContent = sp.name;
    $('charBtn').classList.toggle('alert', p.points > 0);
    if (!$('invp').hidden) renderInv();
    if (!$('charp').hidden) renderChar();
    if (!$('spellp').hidden) renderSpells();
    if (!$('shopp').hidden) renderShop();
  }

  // Cada fotograma: barras y nombre del objetivo
  function frame(hover) {
    const p = P(), g = G.game;
    $('lifeFill').style.width = (100 * p.life / p.maxLife) + '%';
    $('manaFill').style.width = (100 * p.mana / p.maxMana) + '%';
    $('lifeFill').style.setProperty('--pct', (100 * p.life / p.maxLife) + '%');
    $('manaFill').style.setProperty('--pct', (100 * p.mana / p.maxMana) + '%');
    $('lifeTxt').textContent = `${Math.max(0, Math.round(p.life))} / ${p.maxLife}`;
    $('manaTxt').textContent = `${Math.round(p.mana)} / ${p.maxMana}`;
    $('lifeFill').classList.toggle('pois', !!p.poison);
    const need = G.xpNeeded(p.lvl), prev = p.lvl > 1 ? G.xpNeeded(p.lvl - 1) : 0;
    $('xpFill').style.width = G.clamp(100 * (p.xp - prev) / (need - prev), 0, 100) + '%';
    $('where').textContent = g.depth === 0 ? 'Aldea de Valdera' : `${G.zoneOf(g.depth).name} · ${g.depth}`;
    $('lvl').textContent = 'Nivel ' + p.lvl;
    const m = hover.monster, t = $('target');
    if (m) {
      t.hidden = false; t.querySelector('b').textContent = m.name;
      t.querySelector('i').style.width = (100 * m.hp / m.maxHp) + '%';
      t.classList.toggle('boss', m.boss); t.classList.toggle('champ', m.champion);
    } else if (hover.item) {
      t.hidden = false; t.querySelector('b').textContent = hover.item.item.name; t.querySelector('i').style.width = '0';
      t.classList.remove('boss', 'champ');
    } else if (hover.npc) {
      t.hidden = false; t.querySelector('b').textContent = hover.npc.n; t.querySelector('i').style.width = '0';
      t.classList.remove('boss', 'champ');
    } else t.hidden = true;
    const boss = g.L.boss && !g.L.boss.dead && g.L.boss.state !== 'idle' ? g.L.boss : null;
    $('bossbar').hidden = !boss;
    if (boss) { $('bossbar').querySelector('b').textContent = boss.name; $('bossbar').querySelector('i').style.width = (100 * boss.hp / boss.maxHp) + '%'; }
    if (bannerT && performance.now() > bannerT) { bannerT = 0; $('banner').classList.remove('show'); }
    const strip = `<span>Nivel<b>${p.lvl}</b></span><span>Fuerza<b>${p.str}</b></span><span>Destreza<b>${p.dex}</b></span><span>Magia<b>${p.mag}</b></span>` +
      `<span>Vitalidad<b>${p.vit}</b></span><span>Armadura<b>${p.ac}</b></span><span>Daño<b>${p.dmgMin}–${p.dmgMax}</b></span><span>Oro<b>${G.fmt(p.gold)}</b></span>` +
      (p.points ? `<span class="pts">${p.points} puntos libres (C)</span>` : '');
    if (strip !== lastStrip) { $('stats-strip').innerHTML = strip; lastStrip = strip; }
    const bf = Object.keys(p.buffs);
    $('buffs').textContent = bf.map(k => ({ fuerza: 'Fuerza', presteza: 'Presteza', piel: 'Piedra', arcano: 'Arcano' }[k] + ' ' + Math.ceil(p.buffs[k]) + 's')).join(' · ');
  }

  return { init, title, hideTitle, paused, refresh, frame, handleKey, talk, restock, death, victory, banner, log };
})();
