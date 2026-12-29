// Escena de prueba del nuevo motor gráfico: una sala con antorcha, columna, un arco
// hacia un pasillo y una segunda sala a oscuras. Usa las reglas reales del juego.
'use strict';
G.render = G.render2;
G.save = () => {};
G.sceneBoot = function () {
  const T = G.TILE;
  const L = new G.Level(1, 7);
  L.tiles.fill(T.WALL);
  const carve = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) L.set(x, y, T.FLOOR); };
  carve(20, 20, 8, 8);           // sala principal
  L.set(28, 23, T.FLOOR);        // paso con arco en el muro este
  carve(29, 23, 5, 1);           // pasillo
  carve(34, 19, 7, 9);           // segunda sala, en penumbra
  carve(23, 28, 1, 1);           // nicho al sur
  L.props.push({ sprite: 'arch_y', type: 'deco', x: 28, y: 23, solid: false });
  // antorchas de pared: en la cara sur del muro norte y en la cara este del muro oeste
  L.props.push({ sprite: 'torch_s', type: 'torch', x: 23, y: 19, onWall: true, light: true, solid: false, lx: 23.5, ly: 20.2, lcx: 23, lcy: 20 });
  L.props.push({ sprite: 'torch_e', type: 'torch', x: 33, y: 22, onWall: false, solid: false, hidden: true });
  L.props.pop();
  L.props.push({ sprite: 'column', type: 'pillar', x: 25, y: 22, solid: true });
  L.props.push({ sprite: 'column', type: 'pillar', x: 37, y: 22, solid: true });
  L.props.push({ sprite: 'debris0', type: 'deco', x: 21, y: 26, solid: false });
  L.props.push({ sprite: 'debris1', type: 'deco', x: 26, y: 21, solid: false });
  L.props.push({ sprite: 'debris2', type: 'deco', x: 36, y: 25, solid: false });
  L.decals = [{ x: 24.3, y: 25.4, v: 0, s: 1.2 }, { x: 22.4, y: 21.6, v: 1, s: 0.9 }, { x: 30.5, y: 23.5, v: 2, s: 0.8 }];
  L.up = [21, 24]; L.down = null;
  const sk1 = G.makeMonster('huesudo', 1, 24.5, 22.6); sk1.sprite = 'skeleton_a';
  const sk2 = G.makeMonster('huesudo', 1, 26.2, 25.4); sk2.sprite = 'skeleton_b';
  L.monsters.push(sk1, sk2);
  const p = G.newPlayer('mercenaria');
  G.game = { player: p, levels: new Map([[1, L]]), town: null, L, depth: 1, portalBack: null, won: false, scene: true };
  p.x = 21.5; p.y = 24.5;
  G.updateLight(L, p.x, p.y, p.light);
  G.ui.hideTitle(); G.ui.refresh();
  G.ui.banner('Criptas de Valdera');
};
// En la escena, morir devuelve al inicio de la sala
G.respawn = function () { const p = G.game.player; p.dead = false; p.life = p.maxLife; p.x = 21.5; p.y = 24.5; document.getElementById('death').hidden = true; };
