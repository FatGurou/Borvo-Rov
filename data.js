// ===== Dominion: solo edition — static game data =====
var SPEED = 3;          // economy speed (3x server)
var TROOP_SPEED = 2;    // troop movement multiplier (3x servers run 2x troops)
var MAP_R = 100;        // map is -100..100 on both axes (201 x 201)
var PROTECTION_HOURS = 72;
var RES = ['wood', 'clay', 'iron', 'crop'];
var RES_NAME = ['Lumber', 'Clay', 'Iron', 'Crop'];

// T4-style field production per hour at 1x
var FIELD_PROD = [3, 7, 13, 21, 31, 46, 70, 98, 140, 203, 280, 392, 525, 693, 889, 1120, 1400, 1820, 2240, 2800, 3430];
var STORE_CAP = [800, 1200, 1700, 2300, 3100, 4000, 5000, 6300, 7800, 9600, 11800, 14400, 17600, 21400, 25900, 31300, 37900, 45700, 55100, 66400, 80000];
var CRANNY_CAP = [0, 200, 260, 340, 440, 560, 720, 920, 1200, 1540, 2000];

// unit: a=attack, di=def vs infantry, dc=def vs cavalry, sp=speed (fields/h at 1x), cap=carry,
// cost, up=upkeep, t=train seconds at 1x, b=building, k=kind, req=research prerequisites
function U(id, name, a, di, dc, sp, cap, cost, up, t, b, k, req) {
  return { id: id, name: name, a: a, di: di, dc: dc, sp: sp, cap: cap, cost: cost, up: up, t: t, b: b, k: k, req: req || null };
}
var TRIBES = {
  romans: {
    name: 'Romans', wall: 'cityWall', merchantCap: 500, merchantSpeed: 16, heroPerPoint: 100, loyaltyHit: [20, 30],
    blurb: 'Build a field and a building at the same time. Strongest wall (+3% a level), Horse Drinking Trough, hero gets 100 strength per point. Strong infantry, slow and pricey training.',
    units: [
      U('r1', 'Legionnaire', 50, 40, 55, 7, 50, [100, 80, 130, 30], 1, 1600, 'barracks', 'inf'),
      U('r2', 'Praetorian', 30, 65, 35, 6, 20, [100, 120, 150, 60], 1, 1760, 'barracks', 'inf', { academy: 1, smithy: 1 }),
      U('r3', 'Imperian', 75, 40, 25, 7, 50, [150, 160, 210, 80], 1, 1920, 'barracks', 'inf', { academy: 5, smithy: 1 }),
      U('r4', 'Equites Legati', 0, 20, 10, 16, 0, [140, 160, 20, 40], 2, 1360, 'stable', 'scout', { academy: 5, stable: 1 }),
      U('r5', 'Equites Imperatoris', 130, 65, 50, 15, 100, [480, 380, 280, 80], 3, 2640, 'stable', 'cav', { academy: 5, stable: 5 }),
      U('r6', 'Equites Caesaris', 195, 80, 105, 10, 70, [550, 640, 800, 180], 4, 3520, 'stable', 'cav', { academy: 15, stable: 10 }),
      U('r7', 'Battering Ram', 60, 30, 75, 4, 0, [900, 360, 500, 70], 3, 4600, 'workshop', 'ram', { academy: 10, workshop: 1 }),
      U('r8', 'Fire Catapult', 75, 60, 10, 3, 0, [950, 1350, 600, 90], 6, 9000, 'workshop', 'cat', { academy: 15, workshop: 10 }),
      U('r9', 'Senator', 50, 40, 30, 4, 0, [30750, 27200, 45000, 37500], 5, 90700, 'residence', 'chief', { academy: 20, rally: 10 }),
      U('r10', 'Settler', 0, 80, 80, 5, 3000, [4600, 4200, 5800, 4400], 1, 26900, 'residence', 'settler')
    ]
  },
  teutons: {
    name: 'Teutons', wall: 'earthWall', merchantCap: 1000, merchantSpeed: 12, heroPerPoint: 80, loyaltyHit: [20, 25],
    blurb: 'Cheap, fast-training raiders with the best carry. Merchants carry 1,000. A hero riding with raiders ignores 20% of enemy crannies. Brewery mead festivals boost attack. Weak but sturdy Earth Wall.',
    units: [
      U('t1', 'Clubswinger', 40, 20, 5, 7, 60, [95, 75, 40, 40], 1, 720, 'barracks', 'inf'),
      U('t2', 'Spearman', 10, 35, 60, 7, 40, [145, 70, 85, 40], 1, 1120, 'barracks', 'inf', { barracks: 3, academy: 1 }),
      U('t3', 'Axeman', 65, 30, 30, 7, 50, [130, 120, 170, 70], 1, 1200, 'barracks', 'inf', { academy: 3, smithy: 1 }),
      U('t4', 'Scout', 0, 10, 5, 9, 0, [160, 100, 50, 50], 1, 1120, 'barracks', 'scout', { academy: 1, main: 5 }),
      U('t5', 'Paladin', 90, 100, 40, 14, 110, [370, 270, 290, 75], 2, 2400, 'stable', 'cav', { academy: 5, stable: 3 }),
      U('t6', 'Teutonic Knight', 150, 50, 75, 12, 80, [450, 515, 480, 80], 3, 2960, 'stable', 'cav', { academy: 15, stable: 10 }),
      U('t7', 'Ram', 65, 30, 80, 4, 0, [1000, 300, 350, 70], 3, 4200, 'workshop', 'ram', { academy: 10, workshop: 1 }),
      U('t8', 'Catapult', 50, 60, 10, 3, 0, [900, 1200, 600, 60], 6, 9000, 'workshop', 'cat', { academy: 15, workshop: 10 }),
      U('t9', 'Chief', 40, 60, 40, 4, 0, [35500, 26600, 25000, 27200], 4, 70500, 'residence', 'chief', { academy: 20, rally: 5 }),
      U('t10', 'Settler', 10, 80, 80, 5, 3000, [5800, 4400, 4600, 5200], 1, 31000, 'residence', 'settler')
    ]
  },
  gauls: {
    name: 'Gauls', wall: 'palisade', merchantCap: 750, merchantSpeed: 24, heroPerPoint: 80, loyaltyHit: [20, 25],
    blurb: 'Fastest troops and merchants (24 fields/h). Crannies hide 1.5x, Trapper catches attackers, cheaper settlers. A mounted hero rides 5 fields/h faster.',
    units: [
      U('g1', 'Phalanx', 15, 40, 50, 7, 35, [100, 130, 55, 30], 1, 1040, 'barracks', 'inf'),
      U('g2', 'Swordsman', 70, 35, 20, 7, 45, [140, 150, 185, 60], 1, 1440, 'barracks', 'inf', { academy: 3, smithy: 1 }),
      U('g3', 'Pathfinder', 0, 20, 10, 17, 0, [170, 150, 20, 40], 2, 1360, 'stable', 'scout', { academy: 5, stable: 1 }),
      U('g4', 'Theutates Thunder', 110, 25, 40, 19, 75, [320, 415, 210, 55], 2, 2480, 'stable', 'cav', { academy: 5, stable: 3 }),
      U('g5', 'Druidrider', 45, 115, 55, 16, 35, [360, 330, 280, 120], 2, 2560, 'stable', 'cav', { academy: 5, stable: 5 }),
      U('g6', 'Haeduan', 150, 65, 165, 13, 65, [485, 600, 650, 165], 3, 3120, 'stable', 'cav', { academy: 15, stable: 10 }),
      U('g7', 'Ram', 50, 30, 105, 4, 0, [950, 555, 330, 75], 3, 5000, 'workshop', 'ram', { academy: 10, workshop: 1 }),
      U('g8', 'Trebuchet', 70, 45, 10, 3, 0, [960, 1450, 630, 90], 6, 9000, 'workshop', 'cat', { academy: 15, workshop: 10 }),
      U('g9', 'Chieftain', 40, 50, 50, 5, 0, [30750, 45400, 31000, 37500], 4, 90700, 'residence', 'chief', { academy: 20, rally: 10 }),
      U('g10', 'Settler', 0, 80, 80, 5, 3000, [4400, 5600, 4200, 3900], 1, 22700, 'residence', 'settler')
    ]
  }
};

var NATAR_UNITS = [
  U('n1', 'Pikeman', 20, 35, 50, 6, 0, [0, 0, 0, 0], 1, 0, null, 'inf'),
  U('n2', 'Thorned Warrior', 65, 30, 10, 7, 0, [0, 0, 0, 0], 1, 0, null, 'inf'),
  U('n3', 'Guardsman', 100, 90, 75, 6, 0, [0, 0, 0, 0], 1, 0, null, 'inf'),
  U('n4', 'Birds of Prey', 0, 10, 0, 25, 0, [0, 0, 0, 0], 1, 0, null, 'scout'),
  U('n5', 'Axerider', 155, 80, 50, 14, 0, [0, 0, 0, 0], 2, 0, null, 'cav'),
  U('n6', 'Natarian Knight', 170, 140, 80, 12, 0, [0, 0, 0, 0], 3, 0, null, 'cav'),
  U('n7', 'War Elephant', 250, 120, 150, 5, 0, [0, 0, 0, 0], 4, 0, null, 'cav'),
  U('n8', 'Ballista', 60, 45, 10, 3, 0, [0, 0, 0, 0], 5, 0, null, 'cat')
];
var ANIMALS = [
  U('a1', 'Rat', 10, 25, 20, 20, 0, [0, 0, 0, 0], 1, 0, null, 'inf'),
  U('a2', 'Spider', 20, 35, 40, 20, 0, [0, 0, 0, 0], 1, 0, null, 'inf'),
  U('a3', 'Snake', 60, 40, 60, 20, 0, [0, 0, 0, 0], 1, 0, null, 'inf'),
  U('a4', 'Bat', 80, 66, 50, 20, 0, [0, 0, 0, 0], 1, 0, null, 'inf'),
  U('a5', 'Wild Boar', 50, 70, 33, 20, 0, [0, 0, 0, 0], 2, 0, null, 'inf'),
  U('a6', 'Wolf', 100, 80, 70, 20, 0, [0, 0, 0, 0], 2, 0, null, 'inf'),
  U('a7', 'Bear', 250, 140, 200, 20, 0, [0, 0, 0, 0], 3, 0, null, 'inf'),
  U('a8', 'Crocodile', 450, 380, 240, 20, 0, [0, 0, 0, 0], 3, 0, null, 'inf'),
  U('a9', 'Tiger', 200, 170, 250, 20, 0, [0, 0, 0, 0], 3, 0, null, 'inf'),
  U('a10', 'Elephant', 600, 440, 520, 20, 0, [0, 0, 0, 0], 5, 0, null, 'inf')
];
var UNIT = {};
(function () {
  for (var tr in TRIBES) TRIBES[tr].units.forEach(function (u) { u.tribe = tr; UNIT[u.id] = u; });
  NATAR_UNITS.forEach(function (u) { u.tribe = 'natars'; UNIT[u.id] = u; });
  ANIMALS.forEach(function (u) { u.tribe = 'nature'; UNIT[u.id] = u; });
})();

// oasis types: bonus = array of [resIndex, percent]; animals = spawn table ids with weights
var OASIS_TYPES = {
  w25: { name: 'Lumber +25%', bonus: [[0, 25]], animals: ['a5', 'a6', 'a7'] },
  w25c: { name: 'Lumber +25%, Crop +25%', bonus: [[0, 25], [3, 25]], animals: ['a5', 'a6', 'a7'] },
  c25: { name: 'Clay +25%', bonus: [[1, 25]], animals: ['a1', 'a2', 'a5'] },
  c25c: { name: 'Clay +25%, Crop +25%', bonus: [[1, 25], [3, 25]], animals: ['a1', 'a2', 'a5'] },
  i25: { name: 'Iron +25%', bonus: [[2, 25]], animals: ['a1', 'a2', 'a4'] },
  i25c: { name: 'Iron +25%, Crop +25%', bonus: [[2, 25], [3, 25]], animals: ['a1', 'a2', 'a4'] },
  k25: { name: 'Crop +25%', bonus: [[3, 25]], animals: ['a1', 'a3', 'a7', 'a9'] },
  k50: { name: 'Crop +50%', bonus: [[3, 50]], animals: ['a1', 'a3', 'a9', 'a8'] }
};

// buildings: cost at level 1, k = cost multiplier, t = seconds at 1x for level 1, tk = time multiplier
// pop = population per level, cp = culture base, req = prerequisites
function B(id, name, cost, max, t, pop, cp, req, desc, extra) {
  var o = { id: id, name: name, cost: cost, k: 1.28, max: max, t: t, tk: 1.22, pop: pop, cp: cp, req: req || {}, desc: desc };
  if (extra) for (var k in extra) o[k] = extra[k];
  return o;
}
var BUILD = {
  main: B('main', 'Main Building', [70, 40, 60, 20], 20, 2000, 2, 2, {}, 'Speeds up every construction in this village.'),
  warehouse: B('warehouse', 'Warehouse', [130, 160, 90, 40], 20, 2000, 1, 1, { main: 1 }, 'Stores lumber, clay and iron.', { multi: true }),
  granary: B('granary', 'Granary', [80, 100, 70, 20], 20, 1600, 1, 1, { main: 1 }, 'Stores crop.', { multi: true }),
  cranny: B('cranny', 'Cranny', [40, 50, 30, 10], 10, 750, 0, 1, {}, 'Hides resources from raiders.', { multi: true }),
  rally: B('rally', 'Rally Point', [110, 160, 90, 70], 20, 2000, 1, 1, {}, 'Send troops. Level 10 lets catapults pick targets.', { fixed: 39 }),
  marketplace: B('marketplace', 'Marketplace', [80, 70, 120, 70], 20, 1800, 4, 3, { main: 3, warehouse: 1, granary: 1 }, 'Merchants carry resources between your villages. One merchant per level.'),
  barracks: B('barracks', 'Barracks', [210, 140, 260, 120], 20, 2000, 4, 1, { main: 3, rally: 1 }, 'Trains infantry.'),
  academy: B('academy', 'Academy', [220, 160, 90, 40], 20, 2000, 4, 4, { main: 3, barracks: 3 }, 'Researches new troop types.'),
  smithy: B('smithy', 'Smithy', [180, 250, 500, 160], 20, 2000, 4, 2, { main: 3, academy: 1 }, 'Upgrades attack and defence of your troops.'),
  stable: B('stable', 'Stable', [260, 140, 220, 100], 20, 2200, 5, 2, { academy: 5, smithy: 3 }, 'Trains cavalry and scouts.'),
  workshop: B('workshop', 'Workshop', [460, 510, 600, 320], 20, 3000, 3, 4, { academy: 10, main: 5 }, 'Builds rams and catapults.'),
  residence: B('residence', 'Residence', [580, 460, 350, 180], 20, 2000, 1, 2, { main: 5 }, 'Trains settlers and chiefs. Expansion slots at levels 10 and 20.', { excl: ['palace'] }),
  palace: B('palace', 'Palace', [550, 800, 750, 250], 20, 3000, 1, 5, { main: 5, embassy: 1 }, 'Makes this village your capital (fields to 20). Expansion slots at 10, 15, 20.', { excl: ['residence'], unique: true }),
  townhall: B('townhall', 'Town Hall', [1250, 1110, 1260, 600], 20, 4000, 4, 5, { main: 10, academy: 10 }, 'Hold celebrations for culture points.'),
  heroMansion: B('heroMansion', "Hero's Mansion", [700, 670, 700, 240], 20, 2300, 2, 2, { main: 3, rally: 1 }, 'Revives your hero. Annex oases at levels 10, 15 and 20.'),
  sawmill: B('sawmill', 'Sawmill', [520, 380, 290, 90], 5, 3000, 4, 1, { main: 5, field0: 10 }, '+5% lumber per level.'),
  brickyard: B('brickyard', 'Brickyard', [440, 480, 320, 50], 5, 2240, 3, 1, { main: 5, field1: 10 }, '+5% clay per level.'),
  ironFoundry: B('ironFoundry', 'Iron Foundry', [200, 450, 510, 120], 5, 3200, 6, 1, { main: 5, field2: 10 }, '+5% iron per level.'),
  grainMill: B('grainMill', 'Grain Mill', [500, 440, 380, 1240], 5, 1840, 3, 1, { field3: 5 }, '+5% crop per level.'),
  bakery: B('bakery', 'Bakery', [1200, 1480, 870, 1600], 5, 3200, 4, 1, { main: 5, field3: 10, grainMill: 5 }, 'Another +5% crop per level.'),
  greatWarehouse: B('greatWarehouse', 'Great Warehouse', [650, 800, 450, 200], 20, 9000, 1, 1, { main: 10 }, 'Three times a warehouse. Only in a Wonder village.', { multi: true, wwOnly: true }),
  greatGranary: B('greatGranary', 'Great Granary', [400, 500, 350, 100], 20, 9000, 1, 1, { main: 10 }, 'Three times a granary. Only in a Wonder village.', { multi: true, wwOnly: true }),
  cityWall: B('cityWall', 'City Wall', [70, 90, 170, 70], 20, 2000, 0, 1, {}, '+3% defence per level.', { fixed: 40, wallBonus: 1.03 }),
  earthWall: B('earthWall', 'Earth Wall', [120, 200, 0, 80], 20, 2000, 0, 1, {}, '+2% defence per level. Nearly indestructible: rams do a fifth of the damage.', { fixed: 40, wallBonus: 1.02 }),
  palisade: B('palisade', 'Palisade', [160, 100, 80, 60], 20, 2000, 0, 1, {}, '+2.5% defence per level.', { fixed: 40, wallBonus: 1.025 }),
  embassy: B('embassy', 'Embassy', [180, 130, 150, 80], 20, 2000, 3, 4, { main: 1 }, 'Diplomatic hall. Needed before a Palace.'),
  tournament: B('tournament', 'Tournament Square', [1750, 2250, 1530, 240], 20, 3500, 1, 1, { rally: 15 }, 'Troops march 10% faster per level on any trip longer than 20 fields.'),
  treasury: B('treasury', 'Treasury', [2880, 2740, 2580, 990], 20, 4000, 4, 7, { main: 10 }, 'Construction plans only count while you own a Treasury at level 10.'),
  tradeOffice: B('tradeOffice', 'Trade Office', [1400, 1330, 1200, 400], 20, 3000, 3, 3, { marketplace: 20, stable: 10 }, 'Each merchant carries 10% more per level.'),
  greatBarracks: B('greatBarracks', 'Great Barracks', [630, 420, 780, 360], 20, 2000, 4, 1, { barracks: 20 }, 'Trains infantry alongside the barracks, at 3x the cost.', { notCapital: true }),
  greatStable: B('greatStable', 'Great Stable', [780, 420, 660, 300], 20, 2200, 5, 2, { stable: 20 }, 'Trains cavalry alongside the stable, at 3x the cost.', { notCapital: true }),
  stonemason: B('stonemason', "Stonemason's Lodge", [155, 130, 125, 70], 20, 2200, 2, 1, { palace: 3, main: 5 }, 'Buildings in the capital are 10% sturdier against catapults per level.', { capitalOnly: true }),
  brewery: B('brewery', 'Brewery', [1460, 930, 1250, 1740], 10, 8000, 6, 4, { granary: 20, rally: 10 }, 'Brews mead for festivals. While a mead festival runs, all your attacking troops get +1% attack per level, but chiefs persuade only half as well.', { capitalOnly: true, tribe: 'teutons' }),
  trapper: B('trapper', 'Trapper', [80, 120, 70, 90], 20, 2000, 4, 1, { rally: 1 }, 'Lays 10 traps per level that catch attackers before the battle.', { tribe: 'gauls' }),
  horseTrough: B('horseTrough', 'Horse Drinking Trough', [780, 420, 660, 540], 20, 5000, 5, 1, { rally: 10, stable: 20 }, 'Stable trains 1% faster per level; cavalry eat less at levels 10, 15 and 20.', { tribe: 'romans' }),
  wonder: B('wonder', 'Wonder of the World', [66700, 69050, 72200, 13200], 100, 18000, 1, 0, {}, 'Reach level 100 to win the game.', { fixed: 41, k: 1.0275, tk: 1.012, wwOnly: true })
};
var FIELD_BASE = [
  { name: 'Woodcutter', cost: [40, 100, 50, 60], t: 260 },
  { name: 'Clay Pit', cost: [80, 40, 80, 50], t: 220 },
  { name: 'Iron Mine', cost: [100, 80, 30, 60], t: 450 },
  { name: 'Cropland', cost: [70, 90, 70, 20], t: 150 }
];
// valley distributions: counts of [wood, clay, iron, crop]
var VALLEYS = [
  { d: [4, 4, 4, 6], w: 45 }, { d: [3, 5, 4, 6], w: 5 }, { d: [4, 3, 5, 6], w: 5 }, { d: [5, 4, 3, 6], w: 5 },
  { d: [3, 4, 5, 6], w: 5 }, { d: [4, 5, 3, 6], w: 5 }, { d: [5, 3, 4, 6], w: 5 },
  { d: [4, 4, 3, 7], w: 4 }, { d: [3, 4, 4, 7], w: 4 }, { d: [4, 3, 4, 7], w: 4 },
  { d: [3, 3, 3, 9], w: 9 }, { d: [1, 1, 1, 15], w: 4 }
];
var CP_NEEDED = [0, 0, 500, 2600, 6700, 12900, 21600, 32900, 46000, 63000, 83500, 108000, 136000, 168000];
var CELEBRATIONS = {
  small: { name: 'Small celebration', cost: [6400, 6650, 5940, 1340], hours: 24, cp: 500, th: 1 },
  great: { name: 'Great celebration', cost: [29700, 33250, 32000, 6700], hours: 60, cp: 2000, th: 10 }
};

// hero items: v = value per tier (1..3)
var ITEMS = {
  helmXp: { slot: 'helmet', name: 'Helmet of Awareness', v: [15, 20, 25], d: function (x) { return '+' + x + '% experience'; } },
  helmRegen: { slot: 'helmet', name: 'Helmet of Regeneration', v: [10, 15, 20], d: function (x) { return '+' + x + ' health per day'; } },
  helmMerc: { slot: 'helmet', name: 'Helmet of the Mercenary', v: [10, 15, 20], d: function (x) { return 'Barracks train ' + x + '% faster where the hero stays'; } },
  helmKnight: { slot: 'helmet', name: 'Helmet of the Knight', v: [10, 15, 20], d: function (x) { return 'Stable trains ' + x + '% faster where the hero stays'; } },
  bodyRegen: { slot: 'body', name: 'Armour of Regeneration', v: [20, 30, 40], d: function (x) { return '+' + x + ' health per day'; } },
  bodyPlate: { slot: 'body', name: 'Breastplate', v: [500, 1000, 1500], d: function (x) { return '+' + x + ' fighting strength'; } },
  bodyScale: { slot: 'body', name: 'Scale Armour', v: [4, 6, 8], d: function (x) { return 'Takes ' + x + ' less damage per fight'; } },
  weapon: { slot: 'right', name: 'Weapon', v: [3, 4, 5], d: function (x, it) { return '+' + x + ' attack and defence for every ' + (UNIT[it.uid] ? UNIT[it.uid].name : 'unit') + ' with the hero'; } },
  leftMap: { slot: 'left', name: 'Map', v: [30, 40, 50], d: function (x) { return 'Armies with the hero return ' + x + '% faster'; } },
  leftPennant: { slot: 'left', name: 'Pennant', v: [30, 40, 50], d: function (x) { return x + '% faster between your own villages'; } },
  leftShield: { slot: 'left', name: 'Shield', v: [500, 1000, 1500], d: function (x) { return '+' + x + ' fighting strength'; } },
  leftHorn: { slot: 'left', name: 'Natarian Horn', v: [20, 25, 30], d: function (x) { return '+' + x + '% attack against the Natars'; } },
  shoeRegen: { slot: 'shoes', name: 'Boots of Regeneration', v: [10, 15, 20], d: function (x) { return '+' + x + ' health per day'; } },
  shoeSpurs: { slot: 'shoes', name: 'Spurs', v: [3, 4, 5], d: function (x) { return '+' + x + ' hero speed when riding'; } },
  horse: { slot: 'horse', name: 'Horse', v: [14, 17, 20], d: function (x) { return 'Hero rides at ' + x + ' fields per hour'; } }
};
var ITEM_TIER = ['', 'Small', 'Fine', 'Masterwork'];
var HORSE_NAMES = ['', 'Gelding', 'Thoroughbred', 'Warhorse'];
var SLOTS = [['helmet', 'Helmet'], ['body', 'Armour'], ['right', 'Weapon'], ['left', 'Left hand'], ['shoes', 'Boots'], ['horse', 'Horse']];
var CONSUMABLES = {
  ointment: { name: 'Ointment', d: 'Heals 1% health each.' },
  cage: { name: 'Cage', d: 'Catches one oasis animal each when the hero attacks an oasis.' },
  scroll: { name: 'Scroll', d: '+10 experience each.' },
  bucket: { name: 'Bucket of Water', d: 'Revives a dead hero instantly.' },
  book: { name: 'Book of Wisdom', d: 'Returns all attribute points so you can spend them again.' }
};

// artefacts: v = effect value per size. small works in its village, large and unique across the empire
var ART_TYPES = {
  architect: { name: "Architect's Secret", v: { small: 4, large: 3, unique: 5 }, d: function (x) { return 'Buildings are ' + x + 'x sturdier against catapults'; } },
  boots: { name: 'Titan Boots', v: { small: 2, large: 1.5, unique: 3 }, d: function (x) { return 'Troops march ' + x + 'x as fast'; } },
  eyes: { name: "Eagle's Eyes", v: { small: 5, large: 3, unique: 10 }, d: function (x) { return 'Scouts are ' + x + 'x stronger'; } },
  diet: { name: 'Diet Control', v: { small: 0.5, large: 0.75, unique: 0.5 }, d: function (x) { return 'Troops eat ' + Math.round((1 - x) * 100) + '% less crop'; } },
  trainer: { name: "Trainer's Talent", v: { small: 0.5, large: 0.75, unique: 0.5 }, d: function (x) { return 'Troops train ' + Math.round((1 - x) * 100) + '% faster'; } },
  storage: { name: 'Storage Masterplan', v: { small: 1, large: 1 }, d: function () { return 'Lets you build the Great Warehouse and Great Granary'; } },
  confusion: { name: "Rival's Confusion", v: { small: 3, large: 2, unique: 5 }, d: function (x) { return 'Crannies hide ' + x + 'x as much'; } },
  fool: { name: 'Artefact of the Fool', v: { small: 1, unique: 1 }, d: function () { return 'A random effect, good or bad, that changes every 8 hours'; } }
};
var ART_SIZE = { small: { name: 'Small', scope: 'this village', treasury: 10, def: 0.9, min: 400 }, large: { name: 'Large', scope: 'all your villages', treasury: 20, def: 2.2, min: 1200 }, unique: { name: 'Unique', scope: 'all your villages', treasury: 20, def: 4, min: 2500 } };
var FOOL_FX = { architect: [4, 0.5], boots: [2, 0.5], eyes: [5, 0.2], diet: [0.5, 1.5], trainer: [0.5, 1.5], confusion: [3, 0.5] };

var MEAD = { cost: [12000, 8000, 10000, 16000], hours: 72 };
