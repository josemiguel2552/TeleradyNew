// Datos del juego: clases, hechizos, objetos, armas especiales, monstruos y zonas.
'use strict';

G.CLASSES = {
  mercenaria: {
    name: 'Mercenaria', desc: 'Guerrera curtida. Mucha vida, golpes cuerpo a cuerpo y Golpe sísmico.',
    str: 30, dex: 20, mag: 10, vit: 25, lifePerVit: 2, manaPerMag: 1, lifePerLvl: 2, manaPerLvl: 1,
    color: '#8c2f22', spells: ['sismico'], start: ['espada_corta', 'rodela', 'cuero'],
  },
  cazador: {
    name: 'Cazador', desc: 'Tirador ágil. Ataca a distancia con arco y Lluvia de saetas.',
    str: 20, dex: 30, mag: 15, vit: 20, lifePerVit: 1.6, manaPerMag: 1.3, lifePerLvl: 1.6, manaPerLvl: 1.3,
    color: '#3d6b2c', spells: ['lluvia'], start: ['arco_corto', 'cuero'],
  },
  ocultista: {
    name: 'Ocultista', desc: 'Estudioso del abismo. Poca vida, mucho maná y Orbe de brasa.',
    str: 15, dex: 20, mag: 35, vit: 15, lifePerVit: 1.2, manaPerMag: 2, lifePerLvl: 1, manaPerLvl: 2,
    color: '#3b3f8f', spells: ['brasa'], start: ['baston', 'tunica'],
  },
};

// Hechizos: dmg = [min,max] base, escalan con magia y nivel del hechizo.
G.SPELLS = {
  brasa:    { name: 'Orbe de brasa', mana: 7, req: 15, dmg: [6, 12], desc: 'Bola de fuego que estalla al impactar.', color: '#ff7a1a' },
  cadena:   { name: 'Cadena de rayos', mana: 10, req: 25, dmg: [4, 16], desc: 'Un rayo que salta entre hasta 4 enemigos.', color: '#9fd8ff' },
  escarcha: { name: 'Nova de escarcha', mana: 14, req: 30, dmg: [5, 10], desc: 'Anillo helado que daña y congela alrededor.', color: '#bde9ff' },
  sanar:    { name: 'Sanación', mana: 8, req: 12, dmg: [0, 0], desc: 'Recupera vida según tu magia.', color: '#ffe08a' },
  paso:     { name: 'Paso sombrío', mana: 12, req: 30, dmg: [0, 0], desc: 'Teletransporte a un lugar visible.', color: '#b48cff' },
  sismico:  { name: 'Golpe sísmico', mana: 6, req: 0, dmg: [0, 0], desc: 'Golpea con el arma a todos los enemigos cercanos.', color: '#d9b36c' },
  lluvia:   { name: 'Lluvia de saetas', mana: 6, req: 0, dmg: [0, 0], desc: 'Dispara un abanico de 5 flechas con el arma.', color: '#d8e3a6' },
  veneno:   { name: 'Nube pútrida', mana: 11, req: 20, dmg: [3, 6], desc: 'Nube que envenena a quien la cruza.', color: '#8fd65a' },
};

// Bases de objetos. q = nivel mínimo en que aparece.
// tipo: arma (w), armadura (a), casco (h), escudo (s), anillo (r), amuleto (m)
G.BASES = {
  daga:         { n: 'Daga', t: 'w', q: 1, dmg: [2, 5], spd: 1.25, req: { dex: 15 }, kind: 'blade', price: 40 },
  espada_corta: { n: 'Espada corta', t: 'w', q: 1, dmg: [3, 7], spd: 1, req: { str: 18 }, kind: 'blade', price: 60 },
  sable:        { n: 'Sable', t: 'w', q: 4, dmg: [4, 10], spd: 1.05, req: { str: 22, dex: 20 }, kind: 'blade', price: 160 },
  espada_larga: { n: 'Espada larga', t: 'w', q: 8, dmg: [6, 14], spd: 0.95, req: { str: 35 }, kind: 'blade', price: 420 },
  hacha:        { n: 'Hacha', t: 'w', q: 3, dmg: [4, 11], spd: 0.9, req: { str: 25 }, kind: 'axe', price: 140 },
  gran_hacha:   { n: 'Gran hacha', t: 'w', q: 12, dmg: [12, 26], spd: 0.75, req: { str: 60 }, two: true, kind: 'axe', price: 900 },
  maza:         { n: 'Maza', t: 'w', q: 2, dmg: [3, 9], spd: 0.95, req: { str: 22 }, kind: 'mace', price: 100 },
  lucero:       { n: 'Lucero del alba', t: 'w', q: 10, dmg: [8, 18], spd: 0.9, req: { str: 45 }, kind: 'mace', price: 700 },
  mandoble:     { n: 'Mandoble', t: 'w', q: 7, dmg: [10, 20], spd: 0.8, req: { str: 45 }, two: true, kind: 'blade', price: 600 },
  martillo:     { n: 'Martillo de guerra', t: 'w', q: 16, dmg: [16, 32], spd: 0.72, req: { str: 80 }, two: true, kind: 'mace', price: 1600 },
  arco_corto:   { n: 'Arco corto', t: 'w', q: 1, dmg: [2, 6], spd: 1.1, req: { dex: 15 }, bow: true, two: true, kind: 'bow', price: 60 },
  arco:         { n: 'Arco de caza', t: 'w', q: 5, dmg: [4, 10], spd: 1, req: { dex: 30 }, bow: true, two: true, kind: 'bow', price: 260 },
  arco_largo:   { n: 'Arco largo', t: 'w', q: 11, dmg: [7, 17], spd: 0.92, req: { str: 25, dex: 50 }, bow: true, two: true, kind: 'bow', price: 820 },
  arco_rec:     { n: 'Arco recurvo', t: 'w', q: 17, dmg: [11, 24], spd: 1, req: { str: 30, dex: 75 }, bow: true, two: true, kind: 'bow', price: 1700 },
  baston:       { n: 'Bastón', t: 'w', q: 1, dmg: [2, 5], spd: 1, req: {}, two: true, staff: true, kind: 'staff', price: 50 },
  baculo:       { n: 'Báculo rúnico', t: 'w', q: 8, dmg: [5, 11], spd: 1, req: { mag: 40 }, two: true, staff: true, kind: 'staff', price: 650 },
  cetro:        { n: 'Cetro arcano', t: 'w', q: 15, dmg: [8, 16], spd: 1, req: { mag: 70 }, two: true, staff: true, kind: 'staff', price: 1500 },
  tunica:       { n: 'Túnica', t: 'a', q: 1, ac: [2, 4], req: {}, price: 30 },
  cuero:        { n: 'Armadura de cuero', t: 'a', q: 1, ac: [6, 9], req: { str: 15 }, price: 80 },
  tachonada:    { n: 'Cuero tachonado', t: 'a', q: 5, ac: [10, 15], req: { str: 22 }, price: 250 },
  cota:         { n: 'Cota de malla', t: 'a', q: 9, ac: [18, 26], req: { str: 35 }, price: 600 },
  coraza:       { n: 'Coraza', t: 'a', q: 14, ac: [28, 38], req: { str: 50 }, price: 1300 },
  placas:       { n: 'Armadura de placas', t: 'a', q: 19, ac: [40, 55], req: { str: 70 }, price: 2600 },
  capucha:      { n: 'Capucha', t: 'h', q: 1, ac: [1, 3], req: {}, price: 25 },
  yelmo:        { n: 'Yelmo', t: 'h', q: 6, ac: [5, 9], req: { str: 25 }, price: 300 },
  gran_yelmo:   { n: 'Gran yelmo', t: 'h', q: 15, ac: [12, 18], req: { str: 45 }, price: 1100 },
  rodela:       { n: 'Rodela', t: 's', q: 1, ac: [3, 5], block: 15, req: { str: 12 }, price: 40 },
  escudo:       { n: 'Escudo de roble', t: 's', q: 6, ac: [8, 12], block: 20, req: { str: 28 }, price: 320 },
  paves:        { n: 'Pavés', t: 's', q: 14, ac: [16, 24], block: 28, req: { str: 50 }, price: 1200 },
  anillo:       { n: 'Anillo', t: 'r', q: 4, req: {}, jewel: true, price: 400 },
  amuleto:      { n: 'Amuleto', t: 'm', q: 8, req: {}, jewel: true, price: 700 },
};

// Afijos: adjetivos (prefijos) y "de ..." (sufijos). lv = nivel mínimo.
G.PREFIXES = [
  { n: 'Afilado', lv: 1, w: true, s: { dmgPct: [20, 40] } },
  { n: 'Cruel', lv: 6, w: true, s: { dmgPct: [45, 75] } },
  { n: 'Brutal', lv: 13, w: true, s: { dmgPct: [80, 120] } },
  { n: 'Certero', lv: 1, w: true, s: { toHit: [5, 15] } },
  { n: 'Infalible', lv: 10, w: true, s: { toHit: [20, 35] } },
  { n: 'Llameante', lv: 5, w: true, s: { fireDmg: [3, 8] } },
  { n: 'Ígneo', lv: 14, w: true, s: { fireDmg: [10, 20] } },
  { n: 'Chispeante', lv: 7, w: true, s: { ltgDmg: [2, 12] } },
  { n: 'Sediento', lv: 9, w: true, s: { leech: [3, 5] } },
  { n: 'Reforzado', lv: 1, a: true, s: { acPct: [20, 45] } },
  { n: 'Inquebrantable', lv: 10, a: true, s: { acPct: [60, 100] } },
  { n: 'Sagrado', lv: 8, a: true, j: true, s: { resAll: [10, 20] } },
  { n: 'Ardiente', lv: 4, j: true, s: { fireRes: [15, 30] } },
  { n: 'Celeste', lv: 6, a: true, j: true, s: { mana: [10, 30] } },
  { n: 'Robusto', lv: 3, a: true, j: true, s: { life: [10, 30] } },
];
G.SUFFIXES = [
  { n: 'del Oso', lv: 1, all: true, s: { str: [3, 8] } },
  { n: 'del Titán', lv: 12, all: true, s: { str: [12, 20] } },
  { n: 'de la Zorra', lv: 1, all: true, s: { dex: [3, 8] } },
  { n: 'del Halcón', lv: 12, all: true, s: { dex: [12, 20] } },
  { n: 'del Búho', lv: 1, all: true, s: { mag: [3, 8] } },
  { n: 'del Sabio', lv: 12, all: true, s: { mag: [12, 20] } },
  { n: 'del Roble', lv: 1, all: true, s: { vit: [3, 8] } },
  { n: 'de la Montaña', lv: 12, all: true, s: { vit: [12, 20] } },
  { n: 'de la Prisa', lv: 6, w: true, s: { ias: [10, 20] } },
  { n: 'del Vampiro', lv: 11, w: true, j: true, s: { leech: [4, 7] } },
  { n: 'de la Luz', lv: 3, all: true, s: { light: [1, 2] } },
  { n: 'de las Espinas', lv: 7, a: true, s: { thorns: [3, 10] } },
  { n: 'del Alba', lv: 9, all: true, s: { regen: [1, 3] } },
  { n: 'de la Fortuna', lv: 5, all: true, s: { goldFind: [20, 50] } },
  { n: 'del Arcano', lv: 10, j: true, s: { spellLvl: [1, 1] } },
];

// Armas y objetos especiales (únicos). fx = efectos especiales al golpear.
G.UNIQUES = [
  { n: 'Colmillo de Medianoche', base: 'daga', lv: 3, s: { dmgPct: 80, leech: 6, dex: 10 }, fx: { crit: 15 }, lore: 'Bebe de cada herida que abre.' },
  { n: 'La Viuda Gris', base: 'sable', lv: 6, s: { dmgPct: 60, dex: 8 }, fx: { poisonCloud: 20 }, lore: 'Deja una niebla verde tras cada tajo.' },
  { n: 'Tormenta Encadenada', base: 'espada_larga', lv: 10, s: { dmgPct: 90, ltgDmg: 10 }, fx: { chain: 25 }, lore: 'El trueno salta de enemigo en enemigo.' },
  { n: 'Hoja del Invierno Eterno', base: 'espada_corta', lv: 5, s: { dmgPct: 70, toHit: 15 }, fx: { freeze: 25 }, lore: 'Quien la siente, deja de moverse.' },
  { n: 'Rompeyunques', base: 'lucero', lv: 11, s: { dmgPct: 100, str: 12 }, fx: { knock: 100, execute: 8 }, lore: 'Derriba lo que golpea, y a veces lo remata.' },
  { n: 'Segadora de Ceniza', base: 'hacha', lv: 7, s: { dmgPct: 90, fireDmg: 6 }, fx: { cleave: 1, explodeOnKill: 60 }, lore: 'Los caídos estallan en ascuas.' },
  { n: 'Ascua Perpetua', base: 'mandoble', lv: 9, s: { dmgPct: 80, fireDmg: 14, fireRes: 25 }, fx: { burn: 40 }, lore: 'Nunca se ha apagado.' },
  { n: 'Susurro del Pantano', base: 'arco_corto', lv: 4, s: { dmgPct: 70, dex: 8 }, fx: { poison: 35, pierce: 1 }, lore: 'Sus flechas atraviesan y emponzoñan.' },
  { n: 'Abanico del Halcón', base: 'arco', lv: 8, s: { dmgPct: 60, ias: 15 }, fx: { multishot: 2 }, lore: 'Tres flechas por cada tensión de la cuerda.' },
  { n: 'Arco del Relámpago Cautivo', base: 'arco_largo', lv: 13, s: { dmgPct: 90, ltgDmg: 14 }, fx: { chain: 30 }, lore: 'Una tormenta vive dentro de la madera.' },
  { n: 'Cuerda de Escarcha', base: 'arco_rec', lv: 18, s: { dmgPct: 120, dex: 15 }, fx: { freeze: 30, pierce: 1 }, lore: 'El aire se cristaliza a su paso.' },
  { n: 'Báculo de las Mil Brasas', base: 'baculo', lv: 10, s: { mag: 20, mana: 40, spellLvl: 2 }, fx: { fireballOnHit: 20 }, lore: 'Cada golpe enciende un orbe.' },
  { n: 'Cetro del Eco', base: 'cetro', lv: 16, s: { mag: 30, manaCost: -30, spellLvl: 1 }, fx: { manaLeech: 6 }, lore: 'Los hechizos regresan a quien los lanza.' },
  { n: 'Martillo del Último Juicio', base: 'martillo', lv: 18, s: { dmgPct: 150, str: 20, vit: 10 }, fx: { novaOnHit: 18 }, lore: 'Cada golpe suena como una campana helada.' },
  { n: 'Garra de la Bestia Hueca', base: 'gran_hacha', lv: 14, s: { dmgPct: 110, ias: 30 }, fx: { leechBonus: 5, cleave: 1 }, lore: 'Golpea más rápido cuanto más sangre ve.' },
  { n: 'El Pacto Rojo', base: 'sable', lv: 12, s: { dmgPct: 200, vit: -15 }, fx: { crit: 10 }, lore: 'Un poder enorme, pagado con tu propia vida.' },
  { n: 'Aguja del Cartógrafo', base: 'daga', lv: 6, s: { dmgPct: 50, light: 3, dex: 6 }, fx: { crit: 20 }, lore: 'Ilumina pasillos que nadie ha pisado.' },
  { n: 'Luz de Vigilia', base: 'maza', lv: 5, s: { dmgPct: 60, light: 2, regen: 2 }, fx: { healOnKill: 8 }, lore: 'Cada enemigo caído te devuelve el aliento.' },
  { n: 'Rueca de Sombras', base: 'baston', lv: 4, s: { mag: 12, mana: 25 }, fx: { chainWhenHit: 25 }, lore: 'Quien te toca, recibe un relámpago.' },
  { n: 'Coraza de Espinas Negras', base: 'cota', lv: 10, s: { acPct: 80, thorns: 20, vit: 10 }, fx: {}, lore: 'Herirte duele.' },
  { n: 'Anillo del Ermitaño', base: 'anillo', lv: 7, s: { mag: 10, mana: 30, regen: 2, resAll: 10 }, fx: {}, lore: 'Para quien camina solo.' },
  { n: 'Amuleto de la Brasa Dormida', base: 'amuleto', lv: 12, s: { fireRes: 40, life: 40, spellLvl: 1 }, fx: {}, lore: 'Late como un corazón cálido.' },
];

// Monstruos. hp, dmg y ac base (se escalan con el nivel). ai: melee, ranged, caster, charger, exploder, healer, flyer
G.MONSTERS = {
  // Zona 1: Criptas de Valdera
  rata:      { n: 'Rata de osario', hp: 5, dmg: [1, 3], ac: 3, spd: 3.6, ai: 'melee', shape: 'beast', col: '#6b5a4a', size: 0.55, xp: 6 },
  huesudo:   { n: 'Huesudo', hp: 10, dmg: [2, 5], ac: 8, spd: 2.2, ai: 'melee', shape: 'skel', col: '#d8d0b8', size: 0.85, xp: 12 },
  ahorcado:  { n: 'Ahorcado', hp: 20, dmg: [3, 7], ac: 4, spd: 1.4, ai: 'melee', shape: 'zombie', col: '#5f6e52', size: 0.95, xp: 16 },
  arquerohu: { n: 'Arquero de hueso', hp: 9, dmg: [2, 5], ac: 6, spd: 2, ai: 'ranged', shape: 'skel', col: '#c9c1a0', size: 0.85, xp: 15, proj: 'arrow' },
  polilla:   { n: 'Polilla de cripta', hp: 7, dmg: [1, 4], ac: 10, spd: 3, ai: 'flyer', shape: 'moth', col: '#9a8f7a', size: 0.6, xp: 10 },
  // Zona 2: Minas Hundidas
  minero:    { n: 'Minero hueco', hp: 26, dmg: [5, 10], ac: 15, spd: 2.3, ai: 'melee', shape: 'zombie', col: '#7a6a55', size: 0.95, xp: 30 },
  golem:     { n: 'Gólem de herrumbre', hp: 60, dmg: [8, 16], ac: 25, spd: 1.3, ai: 'melee', shape: 'golem', col: '#8a4b2a', size: 1.25, xp: 50 },
  tejedora:  { n: 'Tejedora', hp: 22, dmg: [4, 8], ac: 12, spd: 2.8, ai: 'ranged', shape: 'spider', col: '#3d3a46', size: 0.8, xp: 34, proj: 'poison' },
  topo:      { n: 'Topo cavador', hp: 30, dmg: [6, 11], ac: 14, spd: 3.2, ai: 'charger', shape: 'beast', col: '#4a3b30', size: 0.85, xp: 36 },
  chaman:    { n: 'Chamán de grasa', hp: 24, dmg: [6, 12], ac: 10, spd: 2, ai: 'caster', shape: 'robe', col: '#a07c2c', size: 0.9, xp: 40, proj: 'fire' },
  // Zona 3: Gruta de Esporas
  hongo:     { n: 'Hongo estallante', hp: 30, dmg: [14, 24], ac: 10, spd: 2.5, ai: 'exploder', shape: 'shroom', col: '#b04f8a', size: 0.8, xp: 45 },
  acechador: { n: 'Acechador de musgo', hp: 55, dmg: [10, 18], ac: 28, spd: 3.6, ai: 'melee', shape: 'beast', col: '#3e6b3a', size: 0.95, xp: 70 },
  ojo:       { n: 'Ojo pálido', hp: 40, dmg: [9, 18], ac: 22, spd: 1.8, ai: 'caster', shape: 'eye', col: '#d9d4c7', size: 0.85, xp: 75, proj: 'bolt' },
  babosa:    { n: 'Babosa ácida', hp: 70, dmg: [10, 16], ac: 15, spd: 1.2, ai: 'melee', shape: 'blob', col: '#7fae3a', size: 1.1, xp: 65, split: 'babosita' },
  babosita:  { n: 'Babosita', hp: 18, dmg: [5, 9], ac: 10, spd: 2.4, ai: 'melee', shape: 'blob', col: '#9bc95a', size: 0.55, xp: 15 },
  druida:    { n: 'Druida podrido', hp: 45, dmg: [8, 14], ac: 18, spd: 2, ai: 'healer', shape: 'robe', col: '#5a4a2e', size: 0.95, xp: 80, proj: 'poison' },
  // Zona 4: Ciudadela de Ceniza
  caballero: { n: 'Caballero sin rostro', hp: 110, dmg: [16, 28], ac: 45, spd: 2.2, ai: 'melee', shape: 'knight', col: '#55565e', size: 1.05, xp: 140 },
  heraldo:   { n: 'Heraldo de ceniza', hp: 70, dmg: [14, 26], ac: 30, spd: 2, ai: 'caster', shape: 'robe', col: '#6b6460', size: 1, xp: 150, proj: 'fire' },
  perro:     { n: 'Perro de brasa', hp: 60, dmg: [12, 20], ac: 30, spd: 4.2, ai: 'charger', shape: 'beast', col: '#8f2e12', size: 0.85, xp: 110 },
  cuervo:    { n: 'Cuervo de humo', hp: 40, dmg: [10, 18], ac: 40, spd: 3.8, ai: 'flyer', shape: 'moth', col: '#2b2b30', size: 0.7, xp: 100 },
  inquisidor:{ n: 'Inquisidor', hp: 90, dmg: [15, 30], ac: 35, spd: 2.2, ai: 'blinker', shape: 'robe', col: '#7a1f2a', size: 1, xp: 180, proj: 'bolt' },
  // Jefes
  sepulturero: { n: 'El Sepulturero', hp: 260, dmg: [8, 16], ac: 20, spd: 2, ai: 'boss', shape: 'zombie', col: '#4b4035', size: 1.7, xp: 600, boss: 1, summon: 'huesudo' },
  madre:       { n: 'Madre Tejedora', hp: 900, dmg: [16, 30], ac: 35, spd: 2.2, ai: 'boss', shape: 'spider', col: '#26232e', size: 1.9, xp: 2500, boss: 2, summon: 'arana', proj: 'poison' },
  arana:       { n: 'Arañuela', hp: 15, dmg: [4, 8], ac: 10, spd: 3.8, ai: 'melee', shape: 'spider', col: '#46404f', size: 0.45, xp: 10 },
  corazon:     { n: 'El Corazón Micelio', hp: 2400, dmg: [22, 40], ac: 40, spd: 0, ai: 'boss', shape: 'heart', col: '#a3336f', size: 2.2, xp: 7000, boss: 3, summon: 'hongo', proj: 'poison' },
  rey:         { n: 'El Rey de Ceniza', hp: 6000, dmg: [35, 60], ac: 60, spd: 2.6, ai: 'boss', shape: 'king', col: '#3a3330', size: 2.1, xp: 20000, boss: 4, summon: 'heraldo', proj: 'fire' },
};

G.ZONES = [
  { name: 'Criptas de Valdera', levels: [1, 6], gen: 'rooms', mon: ['rata', 'huesudo', 'ahorcado', 'arquerohu', 'polilla'], boss: 'sepulturero',
    floor: [62, 58, 54], wall: [92, 86, 78], accent: '#c9a46a', light: 7.5 },
  { name: 'Minas Hundidas', levels: [7, 12], gen: 'mines', mon: ['minero', 'golem', 'tejedora', 'topo', 'chaman'], boss: 'madre',
    floor: [70, 56, 42], wall: [98, 72, 50], accent: '#d98b3a', light: 7 },
  { name: 'Gruta de Esporas', levels: [13, 18], gen: 'caves', mon: ['hongo', 'acechador', 'ojo', 'babosa', 'druida'], boss: 'corazon',
    floor: [44, 60, 50], wall: [58, 84, 70], accent: '#c46ad9', light: 6.5 },
  { name: 'Ciudadela de Ceniza', levels: [19, 24], gen: 'citadel', mon: ['caballero', 'heraldo', 'perro', 'cuervo', 'inquisidor'], boss: 'rey',
    floor: [58, 50, 50], wall: [80, 66, 62], accent: '#ff5a2a', light: 6.5 },
];
G.MAX_DEPTH = 24;
G.zoneOf = d => G.ZONES[Math.min(3, Math.floor((d - 1) / 6))];
G.zoneIndex = d => Math.min(3, Math.floor((d - 1) / 6));

G.STORY = {
  intro: 'Bajo la aldea de Valdera duermen criptas más antiguas que su nombre. Hace nueve noches la tierra tembló, ' +
    'los pozos escupieron ceniza tibia y los muertos empezaron a caminar. Algo despertó en lo más hondo: el Rey de Ceniza, ' +
    'que quiere cubrir el mundo con su polvo gris. Desciende, nivel a nivel, y apaga su fuego.',
  sepulturero: 'El Sepulturero cae. Sus palas cavaban hacia abajo, hacia unas minas que nadie recordaba.',
  madre: 'La Madre Tejedora ha muerto. Bajo sus telas se abre una gruta que respira esporas.',
  corazon: 'El Corazón Micelio deja de latir. Más allá, escaleras de piedra negra suben hacia una ciudadela enterrada.',
  rey: 'El Rey de Ceniza se deshace en polvo frío. Por primera vez en nueve noches, Valdera ve el sol.',
};

// Habitantes de la aldea
G.NPCS = [
  { id: 'curandera', n: 'Ilse, la curandera', col: '#d9c8a0', x: 22, y: 26, shop: 'healer',
    talk: ['Te curo gratis, como siempre. Si necesitas pociones, tengo.', 'Las ratas de las criptas traen fiebre. Ten cuidado.'] },
  { id: 'herrero', n: 'Bram, el herrero', col: '#7a5236', x: 34, y: 22, shop: 'smith',
    talk: ['Armas, armaduras, escudos. Compro lo que traigas si vale algo.', 'Los gólems de las minas están hechos de mis peores clavos.'] },
  { id: 'vidente', n: 'Mirela, la vidente', col: '#6a4f8a', x: 38, y: 32, shop: 'witch',
    talk: ['Pociones de maná, pergaminos y tomos. Los tomos enseñan hechizos a quien tiene la mente abierta.', 'He soñado con un corazón que late bajo tierra.'] },
  { id: 'anciano', n: 'Tobías, el anciano', col: '#a8a39a', x: 27, y: 33, shop: null,
    talk: ['Las criptas tienen seis niveles. Debajo, las minas; más abajo, una gruta; y al fondo, la ciudadela del Rey de Ceniza.',
      'Cada vez que vences a un señor de una zona, aparece una piedra de paso aquí, en la plaza. Te lleva directo abajo.',
      'Las armas especiales, las de nombre dorado, tienen poderes únicos. Merece la pena buscarlas.'] },
];
