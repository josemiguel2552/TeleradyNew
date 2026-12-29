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
  const prop = (sprite, x, y, o = {}) => L.props.push(Object.assign({ sprite, type: 'deco', x, y, solid: false }, o));
  // --- cripta (sala de entrada): sarcófago, nichos con calaveras, columnas y una antorcha ---
  prop('door_y', 28, 23);                                                   // portada gótica con la puerta abierta
  prop('torch_s', 23, 19, { type: 'torch', onWall: true, light: true, lx: 23.5, ly: 20.2, lcx: 23, lcy: 20 });
  prop('column', 25, 22, { type: 'pillar', solid: true });
  prop('column', 25, 25, { type: 'pillar', solid: true });
  prop('sarcophagus', 21, 21, { type: 'sarco', solid: true, occlude: false });
  prop('urns', 27, 20, { solid: true, occlude: false });
  prop('bones', 21, 26);
  prop('debris1', 26, 27);
  L.wallDeco = {
    '21,19': 'niche', '24,19': 'relief', '26,19': 'niche', '27,19': 'chains', '20,19': 'buttress', '22,19': 'banner',
    '19,21': 'buttress', '19,23': 'niche', '19,25': 'ruin', '19,27': 'buttress',
    // pasillo: reja que da a una celda a oscuras
    '31,22': 'grate_x', '30,22': 'buttress', '32,22': 'buttress',
    // capilla
    '34,18': 'buttress', '35,18': 'banner', '36,18': 'niche', '37,18': 'relief', '38,18': 'niche', '39,18': 'banner', '40,18': 'buttress', '33,20': 'chains', '33,23': 'buttress', '33,26': 'ruin',
  };
  // --- capilla (segunda sala): altar entre candelabros, columnas y una escalera que baja ---
  prop('altar', 37, 19, { type: 'altar', kind: 'fuerza', solid: true, occlude: false });
  prop('candelabrum', 35, 19, { light: true, lr: 3.4, li: 0.8, lcx: 35, lcy: 20, lx: 35.5, ly: 19.9 });
  prop('candelabrum', 39, 19, { light: true, lr: 3.4, li: 0.8, lcx: 39, lcy: 20, lx: 39.5, ly: 19.9 });
  prop('column', 36, 22, { type: 'pillar', solid: true });
  prop('column', 38, 22, { type: 'pillar', solid: true });
  prop('stairs', 39, 26, { solid: true, occlude: false, minLight: 0.32 });
  prop('furniture', 35, 26);
  prop('urns', 40, 23, { solid: true, occlude: false });
  prop('bones', 37, 25);
  prop('debris2', 34, 21);
  L.decals = [{ x: 24.3, y: 25.4, v: 0, s: 1.2 }, { x: 22.4, y: 22.9, v: 1, s: 0.9 }, { x: 30.5, y: 23.5, v: 2, s: 0.8 }, { x: 37.4, y: 20.7, v: 0, s: 0.8 }];
  // restos de antiguos visitantes
  L.corpses.push({ x: 22.6, y: 26.3, type: 'huesudo', sprite: 'skeleton_a', dir: 2, born: 0, t: 99 });
  L.corpses.push({ x: 36.6, y: 24.2, type: 'huesudo', sprite: 'skeleton_b', dir: 5, born: 0, t: 99 });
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
