// ===== Dominion: solo edition — game engine =====
var S = null;            // the whole game state (saved as JSON)
var HOUR = 3600000, MIN = 60000, DAY = 24 * HOUR;
var TICK = 15 * MIN;

// ---------- small helpers ----------
function r5(n) { return Math.round(n / 5) * 5; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function rint(a, b) { return Math.floor(rnd(a, b + 1)); }
function key(x, y) { return x + ',' + y; }
function dist(ax, ay, bx, by) { return Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)); }
function sumUnits(u) { var s = 0; for (var k in u) s += u[k] || 0; return s; }
function addUnits(a, b) { for (var k in b) if (b[k] > 0) a[k] = (a[k] || 0) + b[k]; return a; }
function cleanUnits(u) { for (var k in u) if (!(u[k] > 0)) delete u[k]; return u; }
function copy(o) { return JSON.parse(JSON.stringify(o)); }
function seeded(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash2(seed, x, y) { return seeded(seed * 31 + (x + 100) * 977 + (y + 100) * 7919)(); }
function tribe() { return TRIBES[S.tribe]; }
function myUnits() { return tribe().units; }
function vById(id) { for (var i = 0; i < S.villages.length; i++) if (S.villages[i].id === id) return S.villages[i]; return null; }
function tileAt(x, y) { return S.tiles[key(x, y)] || null; }
function inMap(x, y) { return Math.abs(x) <= MAP_R && Math.abs(y) <= MAP_R; }
function nid() { return ++S.nextId; }

// ---------- valleys ----------
function valleyDist(x, y) {
  var r = hash2(S.seed, x, y) * 100, acc = 0;
  for (var i = 0; i < VALLEYS.length; i++) { acc += VALLEYS[i].w; if (r < acc) return VALLEYS[i].d; }
  return VALLEYS[0].d;
}
function fieldTypes(d, x, y) {
  var arr = [];
  for (var t = 0; t < 4; t++) for (var i = 0; i < d[t]; i++) arr.push(t);
  var rng = seeded(S.seed + x * 131 + y * 17);
  for (var j = arr.length - 1; j > 0; j--) { var k = Math.floor(rng() * (j + 1)); var tmp = arr[j]; arr[j] = arr[k]; arr[k] = tmp; }
  return arr;
}

// ---------- events ----------
function addEvent(e) {
  var a = S.events, lo = 0, hi = a.length;
  while (lo < hi) { var m = (lo + hi) >> 1; if (a[m].t <= e.t) lo = m + 1; else hi = m; }
  a.splice(lo, 0, e);
  return e;
}
function removeEvents(pred) { S.events = S.events.filter(function (e) { return !pred(e); }); }

// ---------- reports ----------
function report(r) {
  r.id = nid(); r.t = r.t || S.now; r.read = false;
  S.reports.unshift(r);
  var farm = 0;
  for (var i = 0; i < S.reports.length; i++) if (S.reports[i].kind === 'farm' && ++farm > 120) { S.reports.splice(i, 1); i--; }
  if (S.reports.length > 300) S.reports.length = 300;
  if (typeof onReport === 'function') onReport(r);
  return r;
}

// ---------- village economy ----------
function bLevel(v, id) {
  var best = 0;
  for (var s in v.b) if (v.b[s].id === id && v.b[s].lvl > best) best = v.b[s].lvl;
  return best;
}
function hasBuilding(v, id) { for (var s in v.b) if (v.b[s].id === id) return true; return false; }
function fieldMaxLevel(v, type) { var m = 0; for (var i = 0; i < 18; i++) if (v.ft[i] === type && v.f[i] > m) m = v.f[i]; return m; }
function isCapital(v) { return bLevel(v, 'palace') > 0; }
function capacity(v) {
  var wh = 0, gr = 0, any1 = false, any2 = false;
  for (var s in v.b) {
    var b = v.b[s];
    if (b.id === 'warehouse' && b.lvl > 0) { wh += STORE_CAP[b.lvl]; any1 = true; }
    if (b.id === 'greatWarehouse' && b.lvl > 0) { wh += STORE_CAP[b.lvl] * 3; any1 = true; }
    if (b.id === 'granary' && b.lvl > 0) { gr += STORE_CAP[b.lvl]; any2 = true; }
    if (b.id === 'greatGranary' && b.lvl > 0) { gr += STORE_CAP[b.lvl] * 3; any2 = true; }
  }
  if (!any1) wh = 800; if (!any2) gr = 800;
  return [wh, wh, wh, gr];
}
function crannyCap(v) {
  var c = 0;
  for (var s in v.b) if (v.b[s].id === 'cranny') c += CRANNY_CAP[v.b[s].lvl];
  c = S.tribe === 'gauls' ? c * 1.5 : c;
  return Math.round(c * artVal('confusion', v));
}
// ---------- artefacts ----------
function artActive(a) { return a.vid && a.active && a.active <= S.now; }
function artApplies(a, v) { return artActive(a) && (a.size !== 'small' || (v && a.vid === v.id)); }
// combined multiplier of all artefacts of one effect that reach village v (1 when none)
function artVal(type, v) {
  var m = 1; if (!S || !S.artifacts) return 1;
  S.artifacts.forEach(function (a) {
    if (!artApplies(a, v)) return;
    if (a.type === 'fool') { if (a.fx && a.fx.type === type) m *= a.fx.val; }
    else if (a.type === type) m *= ART_TYPES[type].v[a.size];
  });
  return m;
}
function artHas(type, v) { return !!(S.artifacts || []).some(function (a) { return a.type === type && artApplies(a, v); }); }
function artName(a) { return ART_SIZE[a.size].name + ' ' + ART_TYPES[a.type].name; }
function artEffectText(a) {
  if (a.type === 'fool') return a.fx ? 'Right now: ' + (a.fx.good ? '' : 'cursed — ') + ART_TYPES[a.fx.type].d(a.fx.val) : ART_TYPES.fool.d();
  return ART_TYPES[a.type].d(ART_TYPES[a.type].v[a.size]);
}
function rollFool(a) {
  var types = Object.keys(FOOL_FX), t = types[rint(0, types.length - 1)], good = Math.random() < 0.6;
  a.fx = { type: t, good: good, val: FOOL_FX[t][good ? 0 : 1] };
  a.nextRoll = S.now + 24 * HOUR / SPEED;
}
function heldArtifact(v) { return (S.artifacts || []).find(function (a) { return a.vid === v.id; }) || null; }
function artCaptureBlock(v, a) {
  var need = ART_SIZE[a.size].treasury, have = bLevel(v, 'treasury');
  if (have < need) return 'the attack must come from a village with a Treasury at level ' + need + ' (' + v.name + ' has ' + have + ')';
  if (heldArtifact(v)) return v.name + '\'s Treasury already holds an artefact';
  return null;
}
function spawnArtifacts() {
  S.artReleased = S.now;
  var pop = totalPop(), list = [];
  Object.keys(ART_TYPES).forEach(function (t) { Object.keys(ART_TYPES[t].v).forEach(function (sz) { list.push([t, sz]); }); });
  list.forEach(function (it) {
    var sz = ART_SIZE[it[1]], range = it[1] === 'small' ? [5, 14] : it[1] === 'large' ? [8, 18] : [11, 20];
    var p = freeSpot(range[0], range[1]); if (!p) return;
    var a = { id: nid(), type: it[0], size: it[1], x: p.x, y: p.y, vid: null, active: null };
    S.artifacts.push(a);
    var n = Math.max(sz.min, Math.round(pop * sz.def));
    S.tiles[key(p.x, p.y)] = { t: 'art', name: 'Natar Treasury', aid: a.id, pop: 250, wall: it[1] === 'small' ? 10 : 20, cranny: 0,
      units: mixUnits(n, { n1: 0.35, n3: 0.3, n2: 0.1, n6: 0.15, n4: 0.05, n7: 0.05 }), prod: 80, cap: 20000, res: [6000, 6000, 6000, 6000], last: S.now };
  });
  report({ kind: 'info', color: 'b', title: 'Artefacts have appeared', notes: ['The Natars have hidden ' + S.artifacts.length + ' artefacts in treasuries across the map. See the Artefacts tab.', 'To take one, win a normal attack with your hero alive, sent from a village whose Treasury is level 10 (small) or 20 (large and unique) and still empty.'] });
}
function population(v) {
  var p = 0;
  for (var i = 0; i < 18; i++) p += v.f[i];
  for (var s in v.b) { var d = BUILD[v.b[s].id]; p += d.pop * v.b[s].lvl; }
  return Math.max(2, p);
}
function totalPop() { var p = 0; S.villages.forEach(function (v) { p += population(v); }); return p; }
function heroAt(vid) { return S.hero && S.hero.alive && S.hero.status === 'home' && S.hero.vid === vid; }
function ensureHero() {
  var h = S.hero; if (!h) return;
  h.items = h.items || {};
  ['ointment', 'cage', 'scroll', 'bucket', 'book'].forEach(function (k) { if (h.items[k] == null) h.items[k] = 0; });
  h.bag = h.bag || []; h.eq = h.eq || {};
  if (!h.stash) h.stash = [0, 0, 0, 0];
}
function eqItem(slot) { var h = S.hero; return h && h.eq ? h.eq[slot] || null : null; }
// value of an equipped item of kind k, or 0
function heq(k) { var h = S.hero; if (!h || !h.eq) return 0; for (var s in h.eq) { var it = h.eq[s]; if (it && it.k === k) return ITEMS[k].v[it.tier - 1]; } return 0; }
function heroStrength() { return 100 + S.hero.pts.str * tribe().heroPerPoint + S.hero.level * 10 + heq('bodyPlate') + heq('leftShield'); }
function heroSpeed() { var h = heq('horse'); return h ? h + heq('shoeSpurs') + (S.tribe === 'gauls' ? 5 : 0) : 7; }
// Legends: fixed base heal (10%/day x speed = 30% on 3x); only regeneration items add to it
function heroRegen() { return 10 + heq('helmRegen') + heq('bodyRegen') + heq('shoeRegen'); }
function heroWeapon() { var it = eqItem('right'); return it && it.k === 'weapon' ? { uid: it.uid, b: ITEMS.weapon.v[it.tier - 1] } : null; }
function heroUpkeep(vid) { return S.hero && S.hero.alive && S.hero.vid === vid ? 6 : 0; }
function upkeepOf(units) { var c = 0; for (var k in units) c += (units[k] || 0) * UNIT[k].up; return c; }
function upkeep(v) {
  var c = upkeepOf(v.units);
  S.villages.forEach(function (o) { if (o.support && o.support[v.id]) c += upkeepOf(o.support[v.id]); });
  S.moves.forEach(function (m) { if (m.owner === 'p' && m.from === v.id && m.units) c += upkeepOf(m.units); });
  if (S.tribe === 'romans') {
    var tr = bLevel(v, 'horseTrough');
    if (tr >= 10) { var own = ownedUnits(v); c -= (own.r4 || 0) * (tr >= 10 ? 1 : 0) + (own.r5 || 0) * (tr >= 15 ? 1 : 0) + (own.r6 || 0) * (tr >= 20 ? 1 : 0); }
  }
  return Math.round(c * artVal('diet', v)) + heroUpkeep(v.id);
}
function ownedUnits(v) {
  var all = copy(v.units);
  S.villages.forEach(function (o) { if (o.support && o.support[v.id]) addUnits(all, o.support[v.id]); });
  S.moves.forEach(function (m) { if (m.owner === 'p' && m.from === v.id && m.units) addUnits(all, m.units); });
  return all;
}
function oasisBonus(v) {
  var b = [0, 0, 0, 0];
  for (var k in S.tiles) {
    var t = S.tiles[k];
    if (t.t === 'oasis' && t.owner === v.id) OASIS_TYPES[t.ot].bonus.forEach(function (x) { b[x[0]] += x[1]; });
  }
  return b;
}
function production(v) {
  var base = [0, 0, 0, 0];
  for (var i = 0; i < 18; i++) base[v.ft[i]] += FIELD_PROD[v.f[i]];
  var ob = oasisBonus(v);
  var bb = [bLevel(v, 'sawmill') * 5, bLevel(v, 'brickyard') * 5, bLevel(v, 'ironFoundry') * 5, (bLevel(v, 'grainMill') + bLevel(v, 'bakery')) * 5];
  var p = [];
  for (var r = 0; r < 4; r++) p[r] = base[r] * (1 + (ob[r] + bb[r]) / 100) * SPEED * (bonusOn(r) ? 1.25 : 1);
  if (S.hero && S.hero.alive && S.hero.vid === v.id) {
    var hp = S.hero.pts.res;
    if (S.hero.resType === 'all') for (var r2 = 0; r2 < 4; r2++) p[r2] += hp * 3 * SPEED;
    else p[S.hero.resType] += hp * 10 * SPEED;
  }
  var pop = population(v), up = upkeep(v);
  return { gross: p, use: pop + up, net: [p[0], p[1], p[2], p[3] - pop - up], pop: pop, up: up };
}
function cpRate(v) {
  var c = 0;
  for (var s in v.b) { var b = v.b[s], d = BUILD[b.id]; if (b.lvl > 0) c += Math.round(d.cp * Math.pow(1.2, b.lvl)); }
  return c * SPEED * ebMul('phil');
}
function totalCpRate() { var c = 0; S.villages.forEach(function (v) { c += cpRate(v); }); return c; }
function villagesAllowed() { var n = 1; while (n + 1 < CP_NEEDED.length && S.cp >= CP_NEEDED[n + 1]) n++; return n; }
function slotsTotal(v) {
  var r = bLevel(v, 'residence'), p = bLevel(v, 'palace');
  return (r >= 10 ? 1 : 0) + (r >= 20 ? 1 : 0) + (p >= 10 ? 1 : 0) + (p >= 15 ? 1 : 0) + (p >= 20 ? 1 : 0);
}
function oasisSlots(v) { var h = bLevel(v, 'heroMansion'); return (h >= 10 ? 1 : 0) + (h >= 15 ? 1 : 0) + (h >= 20 ? 1 : 0); }
function oasesOwned(v) { var n = 0; for (var k in S.tiles) if (S.tiles[k].t === 'oasis' && S.tiles[k].owner === v.id) n++; return n; }

function processTraining(v, t) {
  for (var i = 0; i < v.train.length; i++) {
    var q = v.train[i];
    var done = Math.min(q.n, Math.max(0, Math.floor((t - q.start) / q.each)));
    if (done > q.done) { v.units[q.uid] = (v.units[q.uid] || 0) + done - q.done; q.done = done; }
  }
  v.train = v.train.filter(function (q) { return q.done < q.n; });
}
function starve(v) {
  // kill units until crop production is no longer negative
  var guard = 0;
  while (production(v).net[3] < 0 && guard++ < 5000) {
    var ids = Object.keys(v.units).filter(function (k) { return v.units[k] > 0; });
    if (!ids.length) break;
    ids.sort(function (a, b) { return UNIT[b].up - UNIT[a].up; });
    var id = ids[0], need = Math.ceil(-production(v).net[3] / UNIT[id].up);
    var kill = Math.min(v.units[id], Math.max(1, need));
    v.units[id] -= kill; cleanUnits(v.units);
    report({ kind: 'info', color: 'r', title: v.name + ': ' + kill + ' ' + UNIT[id].name + ' starved', notes: ['Your granary ran empty while crop production was negative.'] });
  }
}
function updateVillage(v, t) {
  if (t <= v.last) return;
  processTraining(v, t);
  var dt = (t - v.last) / HOUR, pr = production(v), cap = capacity(v);
  for (var r = 0; r < 4; r++) v.res[r] = Math.min(cap[r], v.res[r] + pr.net[r] * dt);
  if (v.res[3] < 0) { v.res[3] = 0; starve(v); }
  S.cp += cpRate(v) * dt / 24;
  if (v.loyalty < 100) v.loyalty = Math.min(100, v.loyalty + dt * SPEED);
  v.last = t;
}
function updateHero(t) {
  var h = S.hero; if (!h) return;
  var dt = (t - h.last) / HOUR;
  if (h.alive && h.health < 100) h.health = Math.min(100, h.health + dt * heroRegen() / 24 * SPEED);
  h.last = t;
}
function updateAll(t) { S.villages.forEach(function (v) { updateVillage(v, t); }); updateHero(t); }

// remote tiles (oases, abandoned villages, Natars) accumulate resources lazily
function tileProd(t) {
  // Travian 3x: 30/h of every resource, the bonus resource 120/h (+25%) or 240/h (+50%)
  if (t.t === 'oasis') { var p = [10, 10, 10, 10]; OASIS_TYPES[t.ot].bonus.forEach(function (x) { p[x[0]] = x[1] / 25 * 40; }); return p.map(function (x) { return x * SPEED; }); }
  return [t.prod * SPEED, t.prod * SPEED, t.prod * SPEED, t.prod * SPEED];
}
function tileCap(t) { return t.t === 'oasis' ? 3000 : t.cap; }
function oasisCleared(t) { if (t.t === 'oasis' && !t.cleared && !sumUnits(t.an)) { t.cleared = true; t.last = S.now; } }
function updateTile(t, now) {
  if (!t.res || t.owner) return;
  if (t.t === 'oasis' && !t.cleared) { t.last = now; return; } // no production until its first animals are cleared
  var dt = (now - t.last) / HOUR; if (dt <= 0) return;
  var p = tileProd(t), c = tileCap(t);
  for (var r = 0; r < 4; r++) t.res[r] = Math.min(c, t.res[r] + p[r] * dt);
  if (t.loyalty != null && t.loyalty < 100) t.loyalty = Math.min(100, t.loyalty + dt * SPEED);
  t.last = now;
}

// ---------- construction ----------
function buildCost(kind, id, lvl) {
  var base, k;
  if (kind === 'f') { base = FIELD_BASE[id].cost; k = 1.6; }
  else { base = BUILD[id].cost; k = BUILD[id].k; }
  return base.map(function (c) { return r5(c * Math.pow(k, lvl - 1)); });
}
function buildTime(v, kind, id, lvl) {
  var t;
  if (kind === 'f') { var b = FIELD_BASE[id].t; t = lvl <= 10 ? b * Math.pow(1.6, lvl - 1) : b * Math.pow(1.6, 9) * Math.pow(1.3, lvl - 10); }
  else t = BUILD[id].t * Math.pow(BUILD[id].tk, lvl - 1);
  var mb = Math.max(1, bLevel(v, 'main'));
  return Math.max(5, Math.round(t / SPEED * Math.pow(0.964, mb - 1))) * 1000;
}
function queuedLevels(v, kind, slot) { return v.queue.filter(function (q) { return q.kind === kind && q.slot === slot; }).length; }
function lane(kind) { return S.tribe === 'romans' ? kind : 'all'; }
function maxQueue() { return S.tribe === 'romans' ? 6 : 5; }
function canAfford(v, cost) { for (var r = 0; r < 4; r++) if (v.res[r] < cost[r]) return false; return true; }
function pay(v, cost, mult) { mult = mult || 1; for (var r = 0; r < 4; r++) v.res[r] -= cost[r] * mult; }
function hasTreasury() { return S.villages.some(function (v) { return bLevel(v, 'treasury') >= 10; }); }
function wwMax() { if (!hasTreasury()) return 0; return S.plans >= 2 ? 100 : S.plans >= 1 ? 50 : 0; }
function reqMet(v, id) {
  var d = BUILD[id], miss = [];
  for (var r in d.req) {
    var need = d.req[r], have;
    if (r.indexOf('field') === 0) { have = fieldMaxLevel(v, +r.slice(5)); if (have < need) miss.push(FIELD_BASE[+r.slice(5)].name + ' ' + need); }
    else { have = bLevel(v, r); if (have < need) miss.push(BUILD[r].name + ' ' + need); }
  }
  [].concat(d.excl || []).forEach(function (x) { if (hasBuilding(v, x)) miss.push('not with ' + BUILD[x].name); });
  if (d.tribe && d.tribe !== S.tribe) miss.push(TRIBES[d.tribe].name + ' only');
  if (d.capitalOnly && !isCapital(v)) miss.push('capital only');
  if (d.notCapital && isCapital(v)) miss.push('not in the capital');
  if (d.unique && S.villages.some(function (o) { return o !== v && hasBuilding(o, id); })) miss.push('only one per empire');
  if (d.wwOnly && !v.ww && !(id !== 'wonder' && artHas('storage', v))) miss.push(id === 'wonder' ? 'Wonder village only' : 'Wonder village or a Storage Masterplan artefact');
  if (d.multi && hasBuilding(v, id)) {
    var allMax = true; for (var s in v.b) if (v.b[s].id === id && v.b[s].lvl < d.max) allMax = false;
    if (!allMax) miss.push('the existing one at level ' + d.max);
  } else if (!d.multi && hasBuilding(v, id)) miss.push('already built');
  return miss;
}
// returns {ok, why, cost, time, lvl}
function upgradeInfo(v, kind, slot) {
  var cur, id, max;
  if (kind === 'f') { cur = v.f[slot]; id = v.ft[slot]; max = isCapital(v) ? 20 : 10; }
  else { var b = v.b[slot]; if (!b) return { ok: false, why: 'empty' }; cur = b.lvl; id = b.id; max = BUILD[id].max; if (id === 'wonder') max = Math.min(max, wwMax()); }
  var lvl = cur + queuedLevels(v, kind, slot) + 1;
  var res = { lvl: lvl, cost: null, time: 0, ok: true, why: '' };
  if (lvl > max) { res.ok = false; res.why = id === 'wonder' ? (S.plans < 1 ? 'Needs a construction plan' : !hasTreasury() ? 'Needs a Treasury at level 10' : 'Needs a second construction plan') : 'Maximum level reached'; return res; }
  res.cost = buildCost(kind, id, lvl); res.time = buildTime(v, kind, id, lvl);
  var cap = capacity(v);
  for (var r = 0; r < 4; r++) if (res.cost[r] > cap[r]) { res.ok = false; res.why = 'Upgrade your ' + (r === 3 ? 'granary' : 'warehouse') + ' first'; return res; }
  if (v.queue.length >= maxQueue()) { res.ok = false; res.why = 'Build queue is full'; return res; }
  if (!canAfford(v, res.cost)) { res.ok = false; res.why = 'Not enough resources'; }
  return res;
}
function enqueue(v, kind, slot, newId) {
  if (newId) {
    if (v.b[slot]) return 'Slot taken';
    var miss = reqMet(v, newId); if (miss.length) return 'Requires ' + miss.join(', ');
    v.b[slot] = { id: newId, lvl: 0 };
  }
  var info = upgradeInfo(v, kind, slot);
  if (!info.ok) { if (newId && v.b[slot].lvl === 0 && !queuedLevels(v, kind, slot)) delete v.b[slot]; return info.why; }
  pay(v, info.cost);
  var ln = lane(kind), start = S.now;
  v.queue.forEach(function (q) { if (q.lane === ln && q.end > start) start = q.end; });
  var q = { id: nid(), kind: kind, slot: slot, lvl: info.lvl, lane: ln, start: start, end: start + info.time, cost: info.cost };
  q.name = kind === 'f' ? FIELD_BASE[v.ft[slot]].name : BUILD[v.b[slot].id].name;
  v.queue.push(q);
  addEvent({ t: q.end, type: 'build', vid: v.id, qid: q.id });
  return null;
}
function cancelBuild(v, qid) {
  var q = v.queue.find(function (x) { return x.id === qid; }); if (!q) return;
  var later = v.queue.some(function (x) { return x.lane === q.lane && x.start >= q.end; });
  if (later) return 'Cancel the later item in this queue first';
  v.queue = v.queue.filter(function (x) { return x !== q; });
  for (var r = 0; r < 4; r++) v.res[r] = Math.min(capacity(v)[r], v.res[r] + q.cost[r]);
  removeEvents(function (e) { return e.type === 'build' && e.qid === qid; });
  if (q.kind === 'b' && v.b[q.slot] && v.b[q.slot].lvl === 0 && !queuedLevels(v, 'b', q.slot) && v.b[q.slot].id !== 'wonder') delete v.b[q.slot];
  return null;
}
function onBuild(e) {
  var v = vById(e.vid); if (!v) return;
  var q = v.queue.find(function (x) { return x.id === e.qid; }); if (!q) return;
  v.queue = v.queue.filter(function (x) { return x !== q; });
  if (q.kind === 'f') v.f[q.slot] = q.lvl; else if (v.b[q.slot]) v.b[q.slot].lvl = q.lvl;
  stat('levels', 1);
  if (q.kind === 'b' && v.b[q.slot] && v.b[q.slot].id === 'wonder') {
    report({ kind: 'info', color: 'b', title: 'Wonder of the World reached level ' + q.lvl });
    if (q.lvl >= 100 && !S.won) { S.won = S.now; report({ kind: 'info', color: 'g', title: 'Victory! Your Wonder of the World is complete.' }); }
    else if (q.lvl % 5 === 0) natarWave(v, q.lvl);
  }
}

// ---------- troops: research, smithy, training ----------
function researched(v, uid) { var u = UNIT[uid]; return !u.req || v.research.indexOf(uid) >= 0; }
function reqMissing(v, uid) {
  var u = UNIT[uid], miss = [];
  if (!u.req) return miss;
  for (var b in u.req) if (bLevel(v, b) < u.req[b]) miss.push(BUILD[b].name + ' ' + u.req[b]);
  return miss;
}
function researchCost(uid) { return UNIT[uid].cost.map(function (c) { return r5(c * 4); }); }
function researchTime(v, uid) { return Math.round(UNIT[uid].t * 3 / SPEED * Math.pow(0.964, bLevel(v, 'academy') - 1)) * 1000; }
function startResearch(v, uid) {
  if (v.researching) return 'Already researching';
  if (researched(v, uid)) return 'Already researched';
  if (reqMissing(v, uid).length) return 'Requires ' + reqMissing(v, uid).join(', ');
  var c = researchCost(uid); if (!canAfford(v, c)) return 'Not enough resources';
  pay(v, c);
  v.researching = { uid: uid, end: S.now + researchTime(v, uid) };
  addEvent({ t: v.researching.end, type: 'research', vid: v.id });
  return null;
}
function smithCost(uid, lvl) { return UNIT[uid].cost.map(function (c) { return r5(c * (2.5 + lvl * 1.2) * Math.pow(1.05, lvl)); }); }
function smithTime(v, uid, lvl) { return Math.round(UNIT[uid].t * 1.5 * Math.pow(1.12, lvl) / SPEED * Math.pow(0.964, bLevel(v, 'smithy') - 1)) * 1000; }
function startSmith(v, uid) {
  if (v.smithing) return 'Smithy is busy';
  var lvl = v.smith[uid] || 0;
  if (lvl >= bLevel(v, 'smithy')) return 'Upgrade the smithy first';
  if (!researched(v, uid)) return 'Research it first';
  var c = smithCost(uid, lvl); if (!canAfford(v, c)) return 'Not enough resources';
  pay(v, c);
  v.smithing = { uid: uid, lvl: lvl + 1, end: S.now + smithTime(v, uid, lvl) };
  addEvent({ t: v.smithing.end, type: 'smith', vid: v.id });
  return null;
}
function greatOf(b) { return b === 'barracks' ? 'greatBarracks' : b === 'stable' ? 'greatStable' : null; }
function trainLane(u, great) { return great ? greatOf(u.b) : u.b; }
function trainBuildingLevel(v, u, great) {
  if (great) return bLevel(v, greatOf(u.b));
  if (u.b === 'residence') return Math.max(bLevel(v, 'residence'), bLevel(v, 'palace'));
  return bLevel(v, u.b);
}
function expansionCapacity(v, kind) {
  var free = slotsTotal(v) - v.slotsUsed;
  if (free <= 0) return 0;
  var have = 0;
  myUnits().forEach(function (u) {
    if (u.k !== 'settler' && u.k !== 'chief') return;
    var w = u.k === 'settler' ? 1 : 3;
    have += (v.units[u.id] || 0) * w;
    v.train.forEach(function (q) { if (q.uid === u.id) have += (q.n - q.done) * w; });
    S.moves.forEach(function (m) { if (m.owner === 'p' && m.from === v.id && m.units && m.units[u.id]) have += m.units[u.id] * w; });
  });
  var room = free * 3 - have;
  return kind === 'settler' ? Math.max(0, room) : Math.max(0, Math.floor(room / 3));
}
function maxTrainable(v, uid, great) {
  var u = UNIT[uid], m = Infinity, mul = great ? 3 : 1;
  for (var r = 0; r < 4; r++) m = Math.min(m, Math.floor(v.res[r] / (u.cost[r] * mul)));
  if (u.k === 'settler' || u.k === 'chief') m = Math.min(m, expansionCapacity(v, u.k));
  return Math.max(0, m);
}
function canTrain(v, uid, great) {
  var u = UNIT[uid];
  if (trainBuildingLevel(v, u, great) < 1) return 'Needs ' + BUILD[great ? greatOf(u.b) : u.b].name;
  if (!researched(v, uid)) return 'Research in the Academy first';
  return null;
}
function trainTime(v, u, great) {
  var f = 1;
  if (heroAt(v.id)) { if (u.b === 'barracks') f -= heq('helmMerc') / 100; if (u.b === 'stable') f -= heq('helmKnight') / 100; }
  if (u.b === 'stable') f -= bLevel(v, 'horseTrough') / 100;
  return Math.max(1000, Math.round(u.t / SPEED * Math.pow(0.9, trainBuildingLevel(v, u, great) - 1) * f * artVal('trainer', v) / ebMul('rec') * 1000));
}
function train(v, uid, n, great) {
  n = Math.floor(n); if (!(n > 0)) return 'Enter an amount';
  var u = UNIT[uid], why = canTrain(v, uid, great); if (why) return why;
  if (n > maxTrainable(v, uid, great)) return 'Not enough resources' + (u.k === 'settler' || u.k === 'chief' ? ' or expansion slots' : '');
  pay(v, u.cost, n * (great ? 3 : 1));
  var ln = trainLane(u, great), start = S.now;
  v.train.forEach(function (q) { if (q.lane === ln) start = Math.max(start, q.start + q.each * q.n); });
  v.train.push({ lane: ln, uid: uid, n: n, done: 0, each: trainTime(v, u, great), start: start });
  stat('trained', n);
  return null;
}

// ---------- combat ----------
function smithMul(smith, id) { return Math.pow(1.015, (smith && smith[id]) || 0) * (smith ? ebMul('met') : 1); } // smith is only set for your own troops
// side: {units, smith, hero: {str, bonus} }
function battle(att, defs, opt) {
  var Ai = 0, Ac = 0, N = 0;
  for (var id in att.units) {
    var u = UNIT[id], n = att.units[id]; N += n;
    var a = u.a * n * smithMul(att.smith, id);
    if (u.k === 'cav') Ac += a; else Ai += a;
  }
  if (att.hero) {
    if (att.hero.cav) Ac += att.hero.str; else Ai += att.hero.str; N += 1;
    var w = att.hero.wpn;
    if (w && att.units[w.uid]) { var add = w.b * att.units[w.uid]; if (UNIT[w.uid].k === 'cav') Ac += add; else Ai += add; }
  }
  var bonus = (att.hero ? 1 + att.hero.bonus : 1) * (opt.attMul || 1);
  Ai *= bonus; Ac *= bonus;
  var A = Ai + Ac;
  var fi = A > 0 ? Ai / A : 1, fc = A > 0 ? Ac / A : 0;
  var D = 0;
  defs.forEach(function (d) {
    var dd = 0;
    for (var id in d.units) {
      var u = UNIT[id], n = d.units[id]; N += n;
      dd += n * (u.di * fi + u.dc * fc) * smithMul(d.smith, id);
    }
    if (d.dbonus) dd *= 1 + d.dbonus;
    if (d.hero) { dd += d.hero.str; N += 1; if (d.hero.wpn && d.units[d.hero.wpn.uid]) dd += d.hero.wpn.b * d.units[d.hero.wpn.uid]; dd *= 1 + d.hero.bonus; }
    D += dd;
  });
  D = (D + (opt.baseDef || 0)) * Math.pow(opt.wallBonus || 1, opt.wall || 0);
  var K = Math.max(1.2578, Math.min(1.5, 2 * (1.8592 - Math.pow(Math.max(N, 1), 0.015))));
  var res = { A: A, D: D };
  if (A > D) {
    var x = D > 0 ? Math.pow(D / A, K) : 0;
    res.win = true;
    if (opt.raid) { res.attLoss = x / (1 + x); res.defLoss = 1 / (1 + x); } else { res.attLoss = x; res.defLoss = 1; }
  } else {
    var y = D > 0 ? Math.pow(A / D, K) : 0;
    res.win = false;
    if (opt.raid) { res.attLoss = 1 / (1 + y); res.defLoss = y / (1 + y); } else { res.attLoss = 1; res.defLoss = y; }
  }
  return res;
}
function applyLoss(units, frac) {
  var lost = {};
  for (var id in units) {
    var l = Math.min(units[id], Math.round(units[id] * frac));
    if (l > 0) { lost[id] = l; units[id] -= l; }
  }
  cleanUnits(units);
  return lost;
}
function demolishCost(l) { return Math.round(2 + l * 2 + 0.12 * l * l); }
function demolish(lvl, power) {
  var down = 0;
  while (lvl > 0 && power >= demolishCost(lvl)) { power -= demolishCost(lvl); lvl--; down++; }
  return { lvl: lvl, down: down };
}
function lootFrom(store, hidden, capacity) {
  var avail = store.map(function (x, i) { return Math.max(0, Math.floor(x - hidden[i])); });
  var take = [0, 0, 0, 0], left = capacity, open = [0, 1, 2, 3];
  while (left > 0.5 && open.length) {
    var share = left / open.length, next = [];
    open.forEach(function (r) {
      var can = avail[r] - take[r], t = Math.min(can, share);
      take[r] += t; left -= t;
      if (avail[r] - take[r] > 0.5) next.push(r);
    });
    open = next;
    if (share < 1) break;
  }
  return take.map(Math.floor);
}
function carryOf(units) { var c = 0; for (var id in units) c += UNIT[id].cap * units[id]; return c; }
function slowest(units, hero) {
  var s = Infinity;
  for (var id in units) if (units[id] > 0) s = Math.min(s, UNIT[id].sp);
  if (hero) s = Math.min(s, heroSpeed());
  return s === Infinity ? 7 : s;
}
function travelMs(fx, fy, x, y, sp, ts) {
  var d = dist(fx, fy, x, y), v = sp * TROOP_SPEED, h;
  if (ts && d > 20) h = 20 / v + (d - 20) / (v * (1 + 0.1 * ts)); else h = d / v;
  return Math.max(1000, Math.round(h * HOUR));
}

// ---------- sending troops ----------
function sendTroops(v, x, y, units, type, opt) {
  opt = opt || {};
  units = cleanUnits(copy(units || {}));
  if (bLevel(v, 'rally') < 1) return 'Build a Rally Point first';
  for (var id in units) if ((v.units[id] || 0) < units[id]) return 'Not enough ' + UNIT[id].name;
  for (var id2 in units) if (UNIT[id2].tribe === 'nature') return 'Captured animals cannot leave the village';
  var withHero = !!opt.hero;
  if (withHero && !heroAt(v.id)) return 'Your hero is not in this village';
  if (!sumUnits(units) && !withHero) return 'Select some troops';
  if (!inMap(x, y)) return 'Outside the map';
  if (x === v.x && y === v.y) return 'That is this village';
  var t = tileAt(x, y);
  if (type === 'settle') {
    var sid = myUnits()[9].id;
    if ((units[sid] || 0) !== 3 || sumUnits(units) !== 3 || withHero) return 'Send exactly 3 settlers';
    if (t) return 'That tile is not an empty valley';
    if (S.villages.length >= villagesAllowed()) return 'Not enough culture points (' + Math.floor(S.cp) + ' / ' + CP_NEEDED[S.villages.length + 1] + ')';
    if (!canAfford(v, [750, 750, 750, 750])) return 'Settlers need 750 of each resource';
    pay(v, [750, 750, 750, 750]);
  } else if (type === 'reinforce') {
    if (!t || t.t !== 'village') return 'You can only reinforce your own villages';
  } else if (type === 'adventure') {
    // validated by caller
  } else {
    if (!t) return 'Nothing to attack there';
    if (t.t === 'village') return 'That is your own village';
    if (t.t === 'oasis' && t.owner) return 'That oasis is already yours';
    var pb = attackBlocked(t); if (pb) return pb;
    if (type === 'scout') { for (var s in units) if (UNIT[s].k !== 'scout') return 'Scouting uses scouts only'; if (withHero) return 'Scouting uses scouts only'; }
  }
  for (var id3 in units) { v.units[id3] -= units[id3]; }
  cleanUnits(v.units);
  if (withHero) S.hero.status = 'moving';
  var ms = travelMs(v.x, v.y, x, y, slowest(units, withHero) * artVal('boots', v), bLevel(v, 'tournament'));
  if (withHero && type === 'reinforce' && heq('leftPennant')) ms = Math.round(ms / (1 + heq('leftPennant') / 100));
  var arrive = S.now + ms;
  var m = { id: nid(), type: type, owner: 'p', from: v.id, fx: v.x, fy: v.y, x: x, y: y, units: units, hero: withHero, start: S.now, arrive: arrive };
  if (opt.cats) m.cats = opt.cats;
  if (opt.fe) m.fe = opt.fe;
  if (opt.adv) m.adv = opt.adv;
  if (withHero && opt.cages) m.cages = Math.min(opt.cages, S.hero.items.cage);
  if (m.cages) S.hero.items.cage -= m.cages;
  S.moves.push(m);
  addEvent({ t: arrive, type: 'arrive', mid: m.id });
  if (type === 'raid' || type === 'attack') stat('raids', 1);
  return null;
}
function sendReturn(m, units, extra) {
  var v = vById(m.from);
  if (!v) return;
  var hasHero = extra && extra.hero;
  if (!sumUnits(units) && !hasHero && !(extra && extra.carry)) return;
  var ms = travelMs(m.x, m.y, v.x, v.y, slowest(units, hasHero) * artVal('boots', v), bLevel(v, 'tournament'));
  if (hasHero && heq('leftMap')) ms = Math.round(ms / (1 + heq('leftMap') / 100));
  var arrive = S.now + ms;
  var r = { id: nid(), type: 'return', owner: 'p', from: m.from, fx: m.x, fy: m.y, x: v.x, y: v.y, units: units, hero: hasHero, start: S.now, arrive: arrive, loot: (extra && extra.loot) || null, plan: extra && extra.plan, art: extra && extra.art, fe: m.fe };
  S.moves.push(r);
  addEvent({ t: arrive, type: 'arrive', mid: r.id });
}
function heroSide() {
  return { str: heroStrength(), bonus: S.hero.pts.off * 0.002, wpn: heroWeapon(), cav: !!heq('horse') };
}
function heroDefSide() { return { str: heroStrength(), bonus: S.hero.pts.def * 0.002, wpn: heroWeapon() }; }
function meadOn() { return S.tribe === 'teutons' && S.mead && S.mead > S.now && maxBrewery() > 0; }
function startMead(v) {
  var lvl = bLevel(v, 'brewery'); if (!lvl) return 'Needs a Brewery';
  if (meadOn()) return 'A mead festival is already running';
  if (!canAfford(v, MEAD.cost)) return 'Not enough resources';
  pay(v, MEAD.cost);
  S.mead = S.now + Math.round(MEAD.hours * HOUR / SPEED);
  addEvent({ t: S.mead, type: 'meadEnd' });
  return null;
}
function maxBrewery() { var m = 0; S.villages.forEach(function (v) { m = Math.max(m, bLevel(v, 'brewery')); }); return m; }
function attackMul(t) {
  var m = 1;
  if (meadOn()) m *= 1 + maxBrewery() / 100;
  return m;
}
function heroHit(frac, reportNotes) {
  var h = S.hero;
  var dmg = Math.round(frac * 100);
  if (frac >= 0.9) dmg = 100; else dmg = Math.max(0, dmg - heq('bodyScale'));
  h.health -= dmg;
  if (h.health <= 0) { h.health = 0; h.alive = false; h.status = 'dead'; reportNotes.push('Your hero fell in battle.'); return false; }
  if (dmg > 0) reportNotes.push('Your hero lost ' + dmg + ' health.');
  return true;
}
function heroXp(xp) {
  var h = S.hero; if (!h.alive) return;
  h.xp += Math.round(xp * (1 + heq('helmXp') / 100));
  while (h.xp >= xpFor(h.level + 1)) {
    h.level++; h.health = 100;
    var note;
    if (h.level >= HERO_MAX_LEVEL) {
      var full = h.pts.str >= 100 && h.pts.off >= 100 && h.pts.def >= 100 && h.pts.res >= 100;
      h.pts.str = h.pts.off = h.pts.def = h.pts.res = 100; h.free = 0;
      note = full ? 'Fully healed. All attributes are already at their maximum.' : 'Fully healed, and every attribute is now at its maximum of 100.';
    } else { h.free += 4; note = 'Fully healed. 4 new attribute points to spend.'; }
    report({ kind: 'info', color: 'b', title: 'Your hero reached level ' + h.level, notes: [note] });
  }
}
function xpFor(l) { return 25 * l * (l + 1); }
var HERO_MAX_LEVEL = 100;
// rewards grow with the hero: 100% at level 0, +2% per level
function heroRewardMul() { return 1 + 0.02 * ((S.hero && S.hero.level) || 0); }
function defenderSmith(t) { return null; }

function onArrive(e) {
  var m = S.moves.find(function (x) { return x.id === e.mid; });
  if (!m) return;
  S.moves = S.moves.filter(function (x) { return x !== m; });
  if (m.owner === 'n') return natarArrive(m);
  var v = vById(m.from);
  var t = tileAt(m.x, m.y);
  if (m.type === 'return') return arriveHome(m);
  if (m.type === 'trade') return tradeArrive(m);
  if (m.type === 'tradeback') return;
  if (m.type === 'reinforce') {
    var tv = t && t.t === 'village' ? vById(t.vid) : null;
    if (!tv) return sendReturn(m, m.units, { hero: m.hero });
    if (sumUnits(m.units)) { tv.support[m.from] = addUnits(tv.support[m.from] || {}, m.units); }
    if (m.hero) { S.hero.vid = tv.id; S.hero.status = 'home'; }
    report({ kind: 'info', color: 'b', title: 'Reinforcements arrived at ' + tv.name, att: { name: v ? v.name : '', units: m.units, hero: m.hero } });
    return;
  }
  if (m.type === 'settle') return settleArrive(m, v, t);
  if (m.type === 'adventure') return adventureArrive(m);
  if (m.type === 'scout') return scoutArrive(m, v, t);
  return attackArrive(m, v, t);
}
function arriveHome(m) {
  var v = vById(m.from);
  if (!v) return;
  addUnits(v.units, m.units);
  if (m.hero && S.hero.alive) { S.hero.status = 'home'; S.hero.vid = v.id; }
  if (m.loot) { var cap = capacity(v); for (var r = 0; r < 4; r++) v.res[r] = Math.min(cap[r], v.res[r] + m.loot[r]); if (m.type === 'return' && sumUnits(m.units)) stat('loot', m.loot[0] + m.loot[1] + m.loot[2] + m.loot[3]); }
  if (m.art) {
    var a = S.artifacts.find(function (x) { return x.id === m.art; });
    if (a) { a.vid = v.id; a.active = S.now + 24 * HOUR / SPEED; if (a.type === 'fool') rollFool(a);
      earnGold(50);
      report({ kind: 'info', color: 'g', title: 'The ' + artName(a) + ' is in ' + v.name + '\'s Treasury', notes: ['It wakes up in ' + Math.round(24 / SPEED) + ' hours. ' + artEffectText(a) + ' (' + ART_SIZE[a.size].scope + ').'] }); }
  }
  if (m.plan) { S.plans++; report({ kind: 'info', color: 'g', title: 'A construction plan reached ' + v.name, notes: ['You now hold ' + S.plans + ' plan' + (S.plans > 1 ? 's' : '') + '. Wonder level cap: ' + wwMax() + '.' + (hasTreasury() ? '' : ' Plans only count once you own a Treasury at level 10.')] }); }
}
function tileDefenders(t) {
  if (t.t === 'oasis') return t.an;
  return t.units || {};
}
function tileLabel(t, x, y) {
  if (!t) return 'Valley (' + x + '|' + y + ')';
  if (t.t === 'oasis') return (t.owner ? 'Your oasis' : 'Unoccupied oasis') + ' (' + x + '|' + y + ')';
  if (t.t === 'village') { var v = vById(t.vid); return (v ? v.name : 'Village') + ' (' + x + '|' + y + ')'; }
  return t.name + ' (' + x + '|' + y + ')';
}
function attackArrive(m, v, t) {
  var raid = m.type === 'raid';
  var notes = [];
  var label = tileLabel(t, m.x, m.y);
  if (!t || t.t === 'village' || (t.t === 'oasis' && t.owner)) {
    notes.push('There was nothing to fight.');
    report({ kind: raid ? 'raid' : 'attack', color: 'y', title: (v ? v.name : 'Troops') + ' found nothing at ' + label, notes: notes });
    return sendReturn(m, m.units, { hero: m.hero });
  }
  updateTile(t, S.now);
  // hero with cages captures animals without a fight
  if (t.t === 'oasis' && m.hero && m.cages && sumUnits(t.an)) {
    var caught = {}, left = m.cages;
    var ids = Object.keys(t.an).sort(function (a, b) { return UNIT[b].di - UNIT[a].di; });
    ids.forEach(function (id) { var c = Math.min(left, t.an[id]); if (c > 0) { caught[id] = c; t.an[id] -= c; left -= c; } });
    cleanUnits(t.an); S.hero.items.cage += left; oasisCleared(t);
    report({ kind: 'attack', color: 'g', title: 'Your hero caged animals at ' + label, def: [{ name: 'Captured', units: caught, lost: {} }], notes: ['Captured animals will defend ' + (v ? v.name : 'your village') + '.'] });
    var back = addUnits(copy(m.units), caught);
    return sendReturn(m, back, { hero: true });
  }
  var defUnits = tileDefenders(t);
  var defBefore = copy(defUnits);
  var attBefore = copy(m.units);
  var wall = t.wall || 0;
  var natarT = t.t === 'natar' || t.t === 'ww' || t.t === 'plan' || t.t === 'art';
  var res = battle({ units: m.units, smith: v ? v.smith : null, hero: m.hero ? heroSide() : null }, [{ units: defUnits }],
    { raid: raid, wall: wall, wallBonus: t.tribe ? BUILD[TRIBES[t.tribe].wall].wallBonus : 1.025, baseDef: t.t === 'oasis' ? 0 : 10, attMul: attackMul() * (natarT && m.hero ? 1 + heq('leftHorn') / 100 : 1) });
  var attLost = applyLoss(m.units, res.attLoss);
  var defLost = applyLoss(defUnits, res.defLoss);
  if (t.t === 'oasis') { stat('animals', sumUnits(defLost)); cleanUnits(t.an); oasisCleared(t); }
  var heroAlive = m.hero ? heroHit(res.attLoss, notes) : false;
  if (t.t === 'oasis' && m.hero && heroAlive && sumUnits(defLost)) {
    var bounty = animalBounty(defLost); stashAdd([bounty, bounty, bounty, bounty]);
    notes.push('Your hero collected ' + fmt4(bounty * 4) + ' resources (' + bounty + ' of each) from the defeated animals. They wait in the hero\'s resources.');
  }
  if (m.hero && heroAlive) heroXp(upkeepOf(defLost));
  var survivors = m.units;
  var won = res.win;
  var loot = null, carryCap = 0;
  if (won || raid) {
    carryCap = carryOf(survivors);
    if (t.res && carryCap > 0) {
      var dip = S.tribe === 'teutons' && m.hero ? 0.8 : 1;
      var hidden = [0, 0, 0, 0].map(function () { return (t.cranny || 0) * dip; });
      loot = lootFrom(t.res, hidden, carryCap);
      for (var r = 0; r < 4; r++) t.res[r] -= loot[r];
    }
  }
  var extra = { hero: m.hero && heroAlive, loot: loot };
  // siege, conquest, oasis and plans need a winning normal attack
  if (won && !raid) {
    var rams = 0, cats = 0, chiefs = 0, chiefId = null;
    for (var id in survivors) { var k = UNIT[id].k; if (k === 'ram') rams += survivors[id]; if (k === 'cat') cats += survivors[id]; if (k === 'chief') { chiefs += survivors[id]; chiefId = id; } }
    if (rams && t.wall) { var d = demolish(t.wall, t.tribe === 'teutons' ? rams / 5 : rams); if (d.down) notes.push('Rams knocked the wall down ' + d.down + ' level' + (d.down > 1 ? 's' : '') + ' (now ' + d.lvl + ').'); t.wall = d.lvl; }
    if (cats && t.pop) { var dp = demolish(Math.min(20, Math.round(t.pop / 40)), cats); if (dp.down) { t.pop = Math.max(5, t.pop - dp.down * 25); notes.push('Catapults damaged buildings; population now ' + t.pop + '.'); } }
    if (t.t === 'oasis' && m.hero && heroAlive && !sumUnits(t.an)) {
      var free = v ? oasisSlots(v) - oasesOwned(v) : 0;
      var near = v && Math.abs(m.x - v.x) <= 3 && Math.abs(m.y - v.y) <= 3;
      if (free > 0 && near) { t.owner = v.id; t.res = [0, 0, 0, 0]; notes.push('Your hero annexed this oasis for ' + v.name + '.'); }
      else if (!near) notes.push('Too far to annex: oases must be within 3 fields of the village.');
      else notes.push("No free oasis slot: raise the Hero's Mansion to 10, 15 or 20.");
    }
    if (t.t === 'art' && t.aid) {
      var art = S.artifacts.find(function (a) { return a.id === t.aid; }), blk = !m.hero ? 'your hero must lead the attack' : !heroAlive ? 'your hero fell' : artCaptureBlock(v, art);
      if (blk) notes.push('The artefact stays here: ' + blk + '.');
      else { t.aid = null; t.name = 'Natar Treasury (looted)'; extra.art = art.id; art.x = null; art.y = null; notes.push('Your hero took the ' + artName(art) + ' and is carrying it home.'); }
    }
    if (t.t === 'plan' && m.hero && heroAlive && t.plan) { t.plan = false; extra.plan = true; notes.push('Your hero seized the construction plan and is carrying it home.'); }
    if (chiefs && (t.t === 'inactive' || t.t === 'natar' || t.t === 'ww')) {
      var hit = 0; for (var c = 0; c < chiefs; c++) hit += rint(tribe().loyaltyHit[0], tribe().loyaltyHit[1]);
      if (meadOn()) { hit = Math.round(hit / 2); notes.push('The mead festival halves your chiefs\' persuasion.'); }
      t.loyalty = Math.max(0, (t.loyalty == null ? 100 : t.loyalty) - hit);
      notes.push('Loyalty dropped to ' + Math.round(t.loyalty) + '.');
      if (t.loyalty <= 0) {
        var why = conquerBlock(v);
        if (why) notes.push('Could not take the village: ' + why + '.');
        else { survivors[chiefId]--; cleanUnits(survivors); var nv = conquer(t, m.x, m.y, v); notes.push('You conquered ' + nv.name + '!'); }
      }
    }
  }
  t.lastRaid = S.now;
  if (t.t !== 'oasis') S.intel[key(m.x, m.y)] = { t: S.now, units: copy(defUnits), wall: t.wall || 0 };
  var color = !won ? 'r' : (sumUnits(attLost) || (m.hero && !heroAlive) ? 'y' : 'g');
  var full = loot && carryCap > 0 && (loot[0] + loot[1] + loot[2] + loot[3]) >= carryCap * 0.95;
  report({
    kind: m.fe ? 'farm' : (raid ? 'raid' : 'attack'), color: color, title: (v ? v.name : 'Your troops') + (raid ? ' raids ' : ' attacks ') + label,
    att: { name: v ? v.name : '', units: attBefore, lost: attLost, hero: m.hero },
    def: [{ name: t.t === 'oasis' ? 'Oasis animals' : (t.name || 'Defenders'), units: defBefore, lost: defLost }], loot: loot, cap: carryCap, notes: notes
  });
  if (m.fe) markFarm(m.fe, color, loot, full, !sumUnits(survivors) && !(m.hero && heroAlive));
  sendReturn(m, survivors, extra);
}
function markFarm(feId, color, loot, full, wiped) {
  S.farmStat = S.farmStat || { sent: 0, loot: 0 };
  if (loot) S.farmStat.loot += loot.reduce(function (a, b) { return a + b; }, 0);
  S.farmLists.forEach(function (fl) { fl.entries.forEach(function (en) {
    if (en.id !== feId) return;
    en.last = { t: S.now, c: color, loot: loot ? loot.reduce(function (a, b) { return a + b; }, 0) : 0, full: !!full };
    en.tot = (en.tot || 0) + en.last.loot; en.n = (en.n || 0) + 1; fl.tot = (fl.tot || 0) + en.last.loot;
    // stop sending to a target that wiped out the whole raid (can be switched off per list)
    if (wiped && fl.stopOnLoss !== false && !en.off) { en.off = true; en.lost = S.now; report({ kind: 'info', color: 'r', title: 'Farm list "' + fl.name + '": a target was paused', notes: ['Every unit in the last raid on (' + en.x + '|' + en.y + ') died, so the list will skip it until you enable it again.'] }); }
  }); });
}
function scoutArrive(m, v, t) {
  var label = tileLabel(t, m.x, m.y);
  var mine = sumUnits(m.units), defScouts = 0;
  var defs = t ? tileDefenders(t) : {};
  for (var id in defs) if (UNIT[id].k === 'scout') defScouts += defs[id];
  var frac = defScouts ? Math.min(1, Math.pow((defScouts * 20 * Math.pow(1.025, (t && t.wall) || 0)) / (mine * 35 * artVal('eyes', v)), 1.5)) : 0;
  var lost = applyLoss(m.units, frac);
  stat('scouts', 1);
  var notes = [];
  if (sumUnits(m.units) && t) {
    updateTile(t, S.now);
    if (t.t !== 'oasis') S.intel[key(m.x, m.y)] = { t: S.now, units: copy(defs), wall: t.wall || 0 };
    if (t.res) notes.push('Resources: ' + t.res.map(function (x, i) { return RES_NAME[i] + ' ' + Math.floor(x); }).join(', ') + (t.cranny ? ' (cranny hides ' + t.cranny + ' each)' : ''));
    if (t.wall) notes.push('Wall level ' + t.wall);
    if (t.loyalty != null) notes.push('Loyalty ' + Math.round(t.loyalty));
  } else if (!t) notes.push('An empty valley.');
  else notes.push('All your scouts were caught.');
  report({ kind: 'scout', color: sumUnits(m.units) ? (sumUnits(lost) ? 'y' : 'g') : 'r', title: (v ? v.name : 'Scouts') + ' scouts ' + label,
    att: { name: v ? v.name : '', units: copy(addUnits(copy(m.units), lost)), lost: lost }, def: sumUnits(m.units) && t ? [{ name: t.name || 'Defenders', units: copy(defs), lost: {} }] : [], notes: notes });
  sendReturn(m, m.units, {});
}
function conquerBlock(v) {
  if (!v) return 'no home village';
  if (slotsTotal(v) - v.slotsUsed <= 0) return 'no free expansion slot in ' + v.name;
  if (S.villages.length >= villagesAllowed()) return 'not enough culture points';
  return null;
}
function makeVillage(x, y, name, ft) {
  var v = { id: nid(), name: name, x: x, y: y, ft: ft, f: new Array(18).fill(0), b: {}, res: [750, 750, 750, 750], last: S.now, units: {}, support: {},
    research: [], smith: {}, queue: [], train: [], loyalty: 100, slotsUsed: 0, ww: false, founded: S.now };
  v.b[19] = { id: 'main', lvl: 1 };
  S.villages.push(v);
  S.tiles[key(x, y)] = { t: 'village', vid: v.id };
  return v;
}
function conquer(t, x, y, fromV) {
  var lv = Math.min(10, Math.max(1, Math.round((t.pop || 100) / 60)));
  var v = makeVillage(x, y, t.t === 'ww' ? 'Wonder ' + S.villages.length : 'New village ' + S.villages.length, fieldTypes(valleyDist(x, y), x, y));
  for (var i = 0; i < 18; i++) v.f[i] = Math.max(0, lv - rint(0, 2));
  v.b[19] = { id: 'main', lvl: Math.min(15, lv + 2) };
  v.b[20] = { id: 'warehouse', lvl: Math.min(15, lv + 1) };
  v.b[21] = { id: 'granary', lvl: Math.min(15, lv + 1) };
  if (t.wall) v.b[40] = { id: tribe().wall, lvl: t.wall };
  if (t.res) v.res = t.res.slice();
  v.loyalty = 25;
  if (t.t === 'ww') { v.ww = true; v.b[41] = { id: 'wonder', lvl: 0 }; v.b[22] = { id: 'greatWarehouse', lvl: 5 }; v.b[23] = { id: 'greatGranary', lvl: 5 }; }
  fromV.slotsUsed++;
  stat('conquered', 1);
  return v;
}
function settleArrive(m, v, t) {
  var why = null;
  if (t) why = 'the valley is taken';
  else if (S.villages.length >= villagesAllowed()) why = 'not enough culture points';
  else if (!v || slotsTotal(v) - v.slotsUsed <= 0) why = 'no free expansion slot';
  if (why) {
    report({ kind: 'info', color: 'r', title: 'Settlers could not found a village', notes: ['Reason: ' + why + '. They are heading home; the 750 of each resource is lost.'] });
    return sendReturn(m, m.units, {});
  }
  var nv = makeVillage(m.x, m.y, 'New village ' + (S.villages.length + 1), fieldTypes(valleyDist(m.x, m.y), m.x, m.y));
  v.slotsUsed++;
  report({ kind: 'info', color: 'g', title: 'You founded ' + nv.name + ' (' + m.x + '|' + m.y + ')' });
}

function recallSupport(host, fromVid) {
  var units = host.support[fromVid]; if (!units) return;
  delete host.support[fromVid];
  var home = vById(fromVid); if (!home) return;
  var r = { id: nid(), type: 'return', owner: 'p', from: fromVid, fx: host.x, fy: host.y, x: home.x, y: home.y, units: units, start: S.now, arrive: S.now + travelMs(host.x, host.y, home.x, home.y, slowest(units)) };
  S.moves.push(r); addEvent({ t: r.arrive, type: 'arrive', mid: r.id });
}

// ---------- marketplace ----------
function merchantsTotal(v) { return bLevel(v, 'marketplace'); }
function merchantCap(v) { return Math.round(tribe().merchantCap * (1 + bLevel(v, 'tradeOffice') * 0.1) * ebMul('com')); }
function merchantsBusy(v) { var n = 0; S.moves.forEach(function (m) { if ((m.type === 'trade' || m.type === 'tradeback') && m.from === v.id) n += m.merchants; }); return n; }
function sendResources(v, target, amounts) {
  amounts = amounts.map(function (a) { return Math.max(0, Math.floor(a || 0)); });
  var total = amounts.reduce(function (a, b) { return a + b; }, 0);
  if (!total) return 'Enter amounts';
  if (target === v) return 'Choose another village';
  for (var r = 0; r < 4; r++) if (v.res[r] < amounts[r]) return 'Not enough ' + RES_NAME[r];
  var need = Math.ceil(total / merchantCap(v)), free = merchantsTotal(v) - merchantsBusy(v);
  if (need > free) return 'Needs ' + need + ' merchants, ' + free + ' free';
  pay(v, amounts);
  var ms = travelMs(v.x, v.y, target.x, target.y, tribe().merchantSpeed);
  var m = { id: nid(), type: 'trade', owner: 'p', from: v.id, to: target.id, fx: v.x, fy: v.y, x: target.x, y: target.y, res: amounts, merchants: need, start: S.now, arrive: S.now + ms };
  S.moves.push(m); addEvent({ t: m.arrive, type: 'arrive', mid: m.id });
  return null;
}
function tradeArrive(m) {
  var tv = vById(m.to);
  if (tv) { var cap = capacity(tv); for (var r = 0; r < 4; r++) tv.res[r] = Math.min(cap[r], tv.res[r] + m.res[r]); }
  var back = { id: nid(), type: 'tradeback', owner: 'p', from: m.from, fx: m.x, fy: m.y, x: m.fx, y: m.fy, merchants: m.merchants, start: S.now, arrive: S.now + (m.arrive - m.start) };
  S.moves.push(back); addEvent({ t: back.arrive, type: 'arrive', mid: back.id });
}
function npcTrade(v, target) {
  var have = v.res.reduce(function (a, b) { return a + b; }, 0), want = target.reduce(function (a, b) { return a + b; }, 0);
  if (Math.abs(have - want) > 2) return 'The totals must match';
  var cap = capacity(v);
  for (var r = 0; r < 4; r++) if (target[r] < 0 || target[r] > cap[r]) return 'Exceeds storage';
  var g = spendGold(GOLD_NPC); if (g) return g;
  v.res = target.slice();
  return null;
}

// NPC merchant for one purchase: rearrange resources so the cost is covered, spreading the rest evenly
function npcCovers(v, cost, mult) {
  mult = mult || 1;
  var need = cost.map(function (c) { return c * mult; }), cap = capacity(v);
  if (canAfford(v, need)) return false;
  for (var r = 0; r < 4; r++) if (need[r] > cap[r]) return false;
  var have = v.res.reduce(function (a, b) { return a + Math.floor(b); }, 0), want = need.reduce(function (a, b) { return a + b; }, 0);
  return have >= want;
}
function npcTargetFor(v, need) {
  var cap = capacity(v), have = Math.floor(v.res.reduce(function (a, b) { return a + b; }, 0));
  var t = need.slice(), left = have - need.reduce(function (a, b) { return a + b; }, 0), open = [0, 1, 2, 3];
  while (left > 0 && open.length) {
    var share = Math.max(1, Math.floor(left / open.length)), next = [];
    open.forEach(function (r) { var add = Math.min(share, cap[r] - t[r], left); t[r] += add; left -= add; if (cap[r] - t[r] > 0) next.push(r); });
    if (next.length === open.length && share === 1 && left > 0 && left < open.length) { t[next[0]] += left; left = 0; }
    open = next;
  }
  // put any rounding difference on the first resource with room so the totals match exactly
  var diff = v.res.reduce(function (a, b) { return a + b; }, 0) - t.reduce(function (a, b) { return a + b; }, 0);
  for (var r = 0; r < 4 && Math.abs(diff) > 0.001; r++) { var room = diff > 0 ? cap[r] - t[r] : t[r] - need[r]; var d = diff > 0 ? Math.min(diff, room) : -Math.min(-diff, room); t[r] += d; diff -= d; }
  return t;
}
function npcFor(v, cost, mult) {
  if (!npcCovers(v, cost, mult)) return 'Not possible: you need more resources in total';
  return npcTrade(v, npcTargetFor(v, cost.map(function (c) { return c * (mult || 1); })));
}

// ---------- empire bonuses (stand-in for alliance bonuses): you fund them yourself ----------
var EBONUS = {
  rec: { name: 'Recruitment', per: 2, d: function (l) { return 'Troops train ' + l * 2 + '% faster'; } },
  phil: { name: 'Philosophy', per: 2, d: function (l) { return 'Culture points +' + l * 2 + '%'; } },
  met: { name: 'Metallurgy', per: 1, d: function (l) { return 'Troop attack and defence +' + l + '%, on top of the Smithy'; } },
  com: { name: 'Commerce', per: 20, d: function (l) { return 'Merchants carry ' + l * 20 + '% more'; } }
};
var EB_COST = [30000, 90000, 240000, 600000, 1400000]; // total donated for levels 1..5
function ebState() { if (!S.eb) S.eb = { rec: 0, phil: 0, met: 0, com: 0 }; return S.eb; }
function ebLevel(k) { var d = ebState()[k] || 0, l = 0; while (l < 5 && d >= EB_COST[l]) l++; return l; }
function ebMul(k) { if (!S) return 1; var l = ebLevel(k); return 1 + l * EBONUS[k].per / 100; }
function ebDonate(v, k, res) {
  if (!EBONUS[k]) return 'Unknown bonus';
  var need = EB_COST[4] - (ebState()[k] || 0); if (need <= 0) return 'Already at level 5';
  updateVillage(v, S.now);
  res = res.map(function (x, r) { return Math.max(0, Math.min(Math.floor(+x || 0), Math.floor(v.res[r]))); });
  var tot = res.reduce(function (a, b) { return a + b; }, 0); if (!tot) return 'Enter what to donate';
  if (tot > need) { var f = need / tot; res = res.map(function (x) { return Math.floor(x * f); }); tot = res.reduce(function (a, b) { return a + b; }, 0); }
  var before = ebLevel(k);
  for (var r = 0; r < 4; r++) v.res[r] -= res[r];
  S.eb[k] += tot;
  var after = ebLevel(k);
  if (after > before) report({ kind: 'info', color: 'g', title: EBONUS[k].name + ' bonus reached level ' + after, notes: [EBONUS[k].d(after) + '.'] });
  return null;
}

// ---------- hero ----------
function heroRevive(v) {
  var h = S.hero;
  if (!v) return 'Choose a village';
  if (h.alive) return 'Your hero is alive';
  if (h.reviveEnd) return 'Your hero is already being revived';
  var cost = reviveCost(v);
  if (!canAfford(v, cost)) return 'Not enough resources';
  pay(v, cost);
  h.vid = v.id; h.reviveEnd = S.now + reviveTime();
  addEvent({ t: h.reviveEnd, type: 'revive' });
  return null;
}
// grows with level but never above 90% of the village's storage, so a revive is always reachable
function reviveCost(v) { var l = S.hero.level + 1, cap = v ? capacity(v) : null; return [130, 115, 180, 75].map(function (c, r) { var x = r5(c * (1 + l * 0.6)); return cap ? Math.min(x, r5(cap[r] * 0.9)) : x; }); }
function reviveTime() { return Math.round(Math.min(24 * HOUR, HOUR + S.hero.level * 0.5 * HOUR) / SPEED); }
function rollItem(hard) {
  var kinds = Object.keys(ITEMS), k = kinds[rint(0, kinds.length - 1)];
  var r = Math.random(), tier = hard ? (r < 0.55 ? 2 : 3) : (r < 0.8 ? 1 : 2);
  var it = { id: nid(), k: k, tier: tier };
  if (k === 'weapon') { var pool = myUnits().filter(function (u) { return u.k === 'inf' || u.k === 'cav'; }); it.uid = pool[rint(0, pool.length - 1)].id; }
  return it;
}
function itemName(it) {
  if (it.k === 'horse') return HORSE_NAMES[it.tier];
  if (it.k === 'weapon') return ITEM_TIER[it.tier] + ' weapon of the ' + (UNIT[it.uid] ? UNIT[it.uid].name : '');
  return ITEM_TIER[it.tier] + ' ' + ITEMS[it.k].name;
}
function itemDesc(it) { return ITEMS[it.k].d(ITEMS[it.k].v[it.tier - 1], it); }
function equip(itemId) {
  var h = S.hero, i = h.bag.findIndex(function (x) { return x.id === itemId; }); if (i < 0) return 'Item not found';
  if (h.status !== 'home' && h.alive) return 'The hero must be at home to change equipment';
  var it = h.bag[i], slot = ITEMS[it.k].slot;
  h.bag.splice(i, 1);
  if (h.eq[slot]) h.bag.push(h.eq[slot]);
  h.eq[slot] = it; return null;
}
function unequip(slot) { var h = S.hero; if (h.status !== 'home' && h.alive) return 'The hero must be at home to change equipment'; if (h.eq[slot]) { h.bag.push(h.eq[slot]); h.eq[slot] = null; } return null; }
function itemGold(it) { return [0, 4, 10, 25][it.tier] || 4; }
function sellItem(itemId) {
  var h = S.hero, i = h.bag.findIndex(function (x) { return x.id === itemId; }); if (i < 0) return 'Item not found';
  var it = h.bag[i], g = itemGold(it);
  earnGold(g);
  h.bag.splice(i, 1); return null;
}
// hero resource stash: quest rewards, chests, sold items and animal bounty land here
function stashAdd(res) { ensureHero(); for (var r = 0; r < 4; r++) S.hero.stash[r] += Math.max(0, Math.floor(res[r] || 0)); }
function stashTotal() { ensureHero(); return S.hero.stash.reduce(function (a, b) { return a + b; }, 0); }
// each animal pays out 40 of every resource per crop it eats (a rat 40 each, an elephant 200 each)
function animalBounty(lost) { var b = 0; for (var k in lost) b += lost[k] * UNIT[k].up * 40; return b; }
function fmt4(n) { return Math.floor(n).toLocaleString('en-US'); }
// move from stash into a village; null amounts = as much as fits
function stashWithdraw(v, amounts) {
  ensureHero();
  var cap = capacity(v), moved = [0, 0, 0, 0];
  for (var r = 0; r < 4; r++) {
    var want = amounts ? Math.max(0, Math.floor(amounts[r] || 0)) : S.hero.stash[r];
    var room = Math.max(0, Math.floor(cap[r] - v.res[r]));
    var n = Math.min(want, S.hero.stash[r], room);
    S.hero.stash[r] -= n; v.res[r] += n; moved[r] = n;
  }
  return moved;
}
function useConsumable(k, n) {
  var h = S.hero; n = Math.max(1, Math.floor(n || 1));
  if (!(h.items[k] >= 1)) return 'You have none';
  if (k === 'ointment') return useOintment(n);
  if (k === 'scroll') { n = Math.min(n, h.items.scroll); if (!h.alive) return 'Your hero is dead'; h.items.scroll -= n; heroXp(n * 10); return null; }
  if (k === 'bucket') { if (h.alive) return 'Your hero is alive'; h.items.bucket--; h.alive = true; h.health = 100; h.status = 'home'; h.reviveEnd = null; removeEvents(function (e) { return e.type === 'revive'; }); return null; }
  if (k === 'book') { if (h.level >= HERO_MAX_LEVEL) return 'Your hero has mastered every attribute'; h.items.book--; var p = h.pts; h.free += p.str + p.off + p.def + p.res; p.str = p.off = p.def = p.res = 0; return null; }
  return 'Cannot be used directly';
}
function useOintment(n) {
  var h = S.hero; n = Math.min(n, h.items.ointment, Math.ceil(100 - h.health));
  if (!h.alive || n <= 0) return 'Nothing to heal';
  h.items.ointment -= n; h.health = Math.min(100, h.health + n);
  return null;
}
function spendPoint(attr) { var h = S.hero; if (h.free <= 0) return h.level >= HERO_MAX_LEVEL ? 'Every attribute is at its maximum' : 'No free points'; if (h.pts[attr] >= 100) return 'Maximum'; h.pts[attr]++; h.free--; return null; }
function startAdventure(adv) {
  var h = S.hero;
  if (!heroAt(h.vid)) return 'Your hero must be at home';
  if (h.health < 10) return 'Your hero is too weak';
  var v = vById(h.vid);
  var why = sendTroops(v, adv.x, adv.y, {}, 'adventure', { hero: true, adv: adv.id });
  if (why) return why;
  S.adventures = S.adventures.filter(function (a) { return a.id !== adv.id; });
  return null;
}
// adventure experience: 8 (normal) or 16 (hard) at level 0, growing with hero level (80 / 160 at level 120)
function advXp(hard) { return Math.round((hard ? 16 : 8) * (1 + 0.075 * ((S.hero && S.hero.level) || 0))); }
var FIXED_ADV = ['horse', 'res', 'units', 'gold', 'ointment', 'book', 'res', 'gold', 'cages', 'xp'];
function adventureArrive(m) {
  var h = S.hero, notes = [], hard = false;
  hard = !!(m.adv && String(m.adv).indexOf('h') >= 0);
  var mit = Math.max(0.35, 1 - heroStrength() / 4000);
  var done = h.fixedAdv || 0, early = done < FIXED_ADV.length;
  // the first ten adventures are gentle, as in Travian (about 1-3 health on the first, rising slowly)
  var dmg = early ? Math.max(1, Math.round(rnd(1 + done * 0.6, 3 + done * 1.3) * (hard ? 1.8 : 1)))
    : Math.max(1, Math.round((hard ? rnd(25, 55) : rnd(6, 22)) * mit) - heq('bodyScale'));
  h.health -= dmg;
  if (h.health <= 0) {
    h.health = 0; h.alive = false; h.status = 'dead';
    report({ kind: 'adventure', color: 'r', title: 'Your hero died on an adventure', notes: ['Revive the hero from the hero page.'] });
    return;
  }
  notes.push('Lost ' + dmg + ' health.');
  var xp = advXp(hard), mul = heroRewardMul(), sc = function (n) { return Math.max(1, Math.round(n * mul)); };
  var roll = Math.random(), loot = null;
  if (early) {
    var fx = FIXED_ADV[done], hv0 = vById(m.from);
    notes.push('Adventure ' + (done + 1) + ' of the first ' + FIXED_ADV.length + ' (fixed reward).');
    if (fx === 'horse') {
      var horse = { id: nid(), k: 'horse', tier: 1 };
      if (!h.eq.horse) { h.eq.horse = horse; notes.push('Found a Gelding. Your hero rides home on it: he now travels at ' + (heroSpeed() * TROOP_SPEED) + ' fields per hour.'); }
      else { h.bag.push(horse); notes.push('Found a Gelding (in the inventory).'); }
    } else if (fx === 'res') {
      loot = [0, 0, 0, 0].map(function () { return sc(rnd(300, 600)); });
    } else if (fx === 'units') {
      var fu = myUnits()[0], fn = sc(rint(4, 8));
      if (hv0) hv0.units[fu.id] = (hv0.units[fu.id] || 0) + fn;
      notes.push(fn + ' scattered ' + fu.name + ' joined your army.');
    } else if (fx === 'gold') { var fg = earnGold(sc(20)); notes.push('Found ' + fg + ' gold.'); }
    else if (fx === 'ointment') { var fo = sc(15); h.items.ointment += fo; notes.push('Found ' + fo + ' ointments.'); }
    else if (fx === 'book') { h.items.book += 1; notes.push('Found a Book of Wisdom.'); }
    else if (fx === 'cages') { var fcg = sc(5); h.items.cage += fcg; notes.push('Found ' + fcg + ' cages.'); }
    else { xp *= 3; notes.push('No loot this time, only a lot of experience.'); }
    h.fixedAdv = done + 1;
  } else if (Math.random() < (hard ? 0.5 : 0.35)) {
    // no auction house in a solo world, so adventures hand out items much more often
    var it = rollItem(hard); h.bag.push(it); notes.push('Found an item: ' + itemName(it) + '.');
  } else if (roll < 0.4) {
    loot = [0, 0, 0, 0].map(function () { return sc(rnd(150, 600) * (hard ? 2.5 : 1)); });
  } else if (roll < 0.55) { var o = sc(rint(5, 15) * (hard ? 2 : 1)); h.items.ointment += o; notes.push('Found ' + o + ' ointments.'); }
  else if (roll < 0.67) { var c = sc(rint(1, 5) * (hard ? 3 : 1)); h.items.cage += c; notes.push('Found ' + c + ' cages.'); }
  else if (roll < 0.8) {
    var u = myUnits()[rint(0, 2)], n = sc(rint(3, 10) * (hard ? 3 : 1));
    var hv = vById(m.from); if (hv) hv.units[u.id] = (hv.units[u.id] || 0) + n;
    notes.push(n + ' ' + u.name + ' joined your army.');
  } else if (roll < 0.86) {
    var ag = earnGold(sc(rint(3, 10) * (hard ? 2 : 1))); notes.push('Found ' + ag + ' gold.');
  } else if (roll < 0.94) {
    var it = rollItem(hard); h.bag.push(it); notes.push('Found an item: ' + itemName(it) + '.');
  } else { var cons = ['scroll', 'scroll', 'bucket', 'book'][rint(0, 3)], cn = cons === 'scroll' ? rint(2, 6) * (hard ? 2 : 1) : 1; h.items[cons] += cn; notes.push('Found ' + cn + ' ' + CONSUMABLES[cons].name + (cn > 1 ? 's' : '') + '.'); }
  // adventure resources go straight into the hero's pouch
  if (loot) { stashAdd(loot); notes.push('Found ' + loot.map(function (x) { return x.toLocaleString('en-US'); }).join(' / ') + ' resources. They are in the hero\'s resources.'); }
  notes.push('+' + xp + ' experience.');
  report({ kind: 'adventure', color: 'g', title: 'Your hero returns from ' + (hard ? 'a hard' : 'an') + ' adventure', notes: notes, xp: xp, loot: loot });
  heroXp(xp);
  stat('adventures', 1);
  sendReturn(m, {}, { hero: true });
}

// ---------- NPCs: Natars, oases, abandoned villages ----------
function mixUnits(total, mix) {
  var u = {};
  for (var id in mix) { var n = Math.round(total * mix[id]); if (n > 0) u[id] = n; }
  return u;
}
function natarSources() { var a = []; for (var k in S.tiles) { var t = S.tiles[k]; if (t.t === 'natar' || t.t === 'ww' || t.t === 'plan') { var p = k.split(','); a.push({ x: +p[0], y: +p[1], t: t }); } } return a; }
function launchNatar(v, units, raid, note) {
  var srcs = natarSources(); if (!srcs.length) return;
  srcs.sort(function (a, b) { return dist(a.x, a.y, v.x, v.y) - dist(b.x, b.y, v.x, v.y); });
  var s = srcs[0];
  var ms = Math.max(HOUR, travelMs(s.x, s.y, v.x, v.y, slowest(units)));
  var m = { id: nid(), type: raid ? 'raid' : 'attack', owner: 'n', target: v.id, fx: s.x, fy: s.y, x: v.x, y: v.y, units: units, start: S.now, arrive: S.now + ms, note: note || '' };
  S.moves.push(m); addEvent({ t: m.arrive, type: 'arrive', mid: m.id });
}
function isProtected() { return S.now < S.protectionEnd; }
function extendProtection() {
  if (!isProtected()) return 'Beginner protection has already ended';
  if (S.protExtended) return 'Protection can only be extended once';
  S.protExtended = true; S.protectionEnd += 3 * DAY; return null;
}
function attackBlocked(t) { return isProtected() && t && /^(inactive|natar|ww|plan|art)$/.test(t.t) ? 'Not during beginner protection: you can only raid oases until it ends' : null; }
function natarArrive(m) {
  var v = vById(m.target); if (!v) return;
  var raid = m.type === 'raid', notes = [];
  var hd = heroAt(v.id) ? heroDefSide() : null;
  var defs = [{ units: v.units, smith: v.smith, hero: hd, name: v.name }];
  for (var sid in v.support) defs.push({ units: v.support[sid], smith: (vById(+sid) || {}).smith, name: 'Support from ' + ((vById(+sid) || {}).name || '?'), dbonus: hd ? hd.bonus : 0 });
  var before = defs.map(function (d) { return copy(d.units); });
  var attBefore = copy(m.units);
  var traps = Math.min(200, bLevel(v, 'trapper') * 10);
  if (traps) {
    var tot = sumUnits(m.units), caught = 0;
    if (tot > 0) { var frac0 = Math.min(1, traps / tot); for (var tid in m.units) { var c0 = Math.floor(m.units[tid] * frac0); m.units[tid] -= c0; caught += c0; } cleanUnits(m.units); }
    if (caught) notes.push('Your traps caught ' + caught + ' attackers before the fight.');
  }
  var wallId = tribe().wall;
  var res = battle({ units: m.units, smith: null, hero: null }, defs, { raid: raid, wall: bLevel(v, wallId), wallBonus: BUILD[wallId].wallBonus, baseDef: 10 + 2 * Math.max(bLevel(v, 'residence'), bLevel(v, 'palace')) });
  var attLost = applyLoss(m.units, res.attLoss);
  var defLost = defs.map(function (d) { return applyLoss(d.units, res.defLoss); });
  for (var sid2 in v.support) if (!sumUnits(v.support[sid2])) delete v.support[sid2];
  if (defs[0].hero) { heroHit(res.defLoss, notes); if (S.hero.alive) heroXp(upkeepOf(attLost)); }
  if (res.win) {
    var surv = m.units, carry = 0, rams = 0, cats = 0;
    for (var id in surv) { carry += 80 * surv[id]; if (UNIT[id].k === 'cat') cats += surv[id]; }
    var hid = crannyCap(v), loot = lootFrom(v.res, [hid, hid, hid, hid], carry);
    for (var r = 0; r < 4; r++) v.res[r] -= loot[r];
    notes.push('The Natars carried off ' + loot.join(' / ') + '.');
    if (!raid && cats) {
      var slots = Object.keys(v.b).filter(function (s) { return v.b[s].lvl > 0 && v.b[s].id !== 'rally'; });
      if (slots.length) {
        var s = slots[rint(0, slots.length - 1)], b = v.b[s];
        if (b.id === 'wonder') { if (cats >= 50) { b.lvl = Math.max(0, b.lvl - 1); notes.push('Ballistae knocked the Wonder down to level ' + b.lvl + '.'); } }
        else { var d = demolish(b.lvl, cats / (1 + bLevel(v, 'stonemason') * 0.1) / artVal('architect', v)); if (d.down) { b.lvl = d.lvl; notes.push('Ballistae damaged ' + BUILD[b.id].name + ' (now level ' + b.lvl + ').'); } if (b.lvl === 0 && !BUILD[b.id].fixed && b.id !== 'main') delete v.b[s]; }
      }
    }
  } else notes.push('Your defenders held the village.');
  report({ kind: 'defense', color: res.win ? 'r' : (defLost.some(function (l) { return sumUnits(l); }) ? 'y' : 'g'),
    title: 'Natars ' + (raid ? 'raided ' : 'attacked ') + v.name + (m.note ? ' — ' + m.note : ''),
    att: { name: 'Natars', units: attBefore, lost: attLost }, def: defs.map(function (d, i) { return { name: d.name, units: before[i], lost: defLost[i] }; }), notes: notes });
}
function natarWave(v, lvl) {
  var size = Math.round(300 + lvl * 140 + totalPop() * 0.25);
  launchNatar(v, mixUnits(size, { n2: 0.3, n5: 0.25, n6: 0.2, n7: 0.15, n8: 0.1 }), false, 'Wonder level ' + lvl + ' wave');
  report({ kind: 'info', color: 'r', title: 'The Natars are sending an army against your Wonder', notes: ['About ' + size + ' troops. Check the rally point for the arrival time.'] });
}
function animalCap(t) {
  var days = (S.now - S.created) / DAY;
  return Math.round(Math.min(220, 18 + days * 6) * (t.ot === 'k50' ? 1.4 : 1));
}
// pick one animal for an oasis: weaker kinds are more common; any oasis can rarely get an elephant
function pickAnimal(ot, rng) {
  rng = rng || Math.random;
  if (rng() < 0.01) return 'a10';
  var tbl = OASIS_TYPES[ot].animals;
  return tbl[Math.min(tbl.length - 1, Math.floor(Math.pow(rng(), 1.7) * tbl.length))];
}
// animals come back one by one after beginner protection: fast when the oasis is empty, slow when nearly full
function regenAnimals(t, minutes) {
  if (S.now < S.created + 3 * DAY) return; // killed animals start coming back on day 3 of the game
  var cap = animalCap(t), have = sumUnits(t.an);
  if (have >= cap) return;
  var spawned = 0, left = minutes;
  while (left > 0 && have < cap) {
    var fill = have / cap, every = (8 / SPEED) * (1 + 12 * fill * fill); // minutes between spawns
    var wait = -Math.log(1 - Math.random()) * every;
    if (wait > left) break;
    left -= wait;
    var a = pickAnimal(t.ot);
    t.an[a] = (t.an[a] || 0) + 1; have++; spawned++;
  }
}
function advGap(now) {
  var day = (now - S.created) / DAY, perDay = Math.max(1.3, 6 * Math.exp(-day / 6));
  return Math.round(DAY / perDay * rnd(0.7, 1.3));
}
function spawnAdventure() {
  var home = vById(S.hero.vid) || S.villages[0];
  for (var tries = 0; tries < 40; tries++) {
    var x = home.x + rint(-8, 8), y = home.y + rint(-8, 8);
    if (!inMap(x, y) || tileAt(x, y) || (x === home.x && y === home.y)) continue;
    if (S.adventures.some(function (a) { return a.x === x && a.y === y; })) continue;
    var hard = Math.random() < 0.3;
    S.adventures.push({ id: (hard ? 'h' : 'n') + nid(), x: x, y: y, hard: hard, expires: S.now + 3650 * DAY });
    return;
  }
}
function onTick() {
  var now = S.now;
  ensureDaily();
  S.tickN = (S.tickN || 0) + 1;
  var regen = S.tickN % 4 === 0; // animals are topped up once an hour (keeps catch-up fast on the big map)
  for (var k in S.tiles) {
    var t = S.tiles[k];
    if (regen && t.t === 'oasis' && !t.owner) regenAnimals(t, 4 * TICK / MIN);
    if ((t.t === 'natar' || t.t === 'ww' || t.t === 'plan' || t.t === 'art') && t.units) { for (var id in t.units) t.units[id] = t.units[id] * 1.0003 + 0.1; }
  }
  // adventures: about 6 on day one, tapering to 1-2 a day (3x world); they do not expire
  if (!S.advNext) S.advNext = now + advGap(now);
  if (now >= S.advNext) { if (S.adventures.length < 15) spawnAdventure(); S.advNext = now + advGap(now); }
  var pop = totalPop();
  if (!S.artReleased && (pop >= S.settings.artPop || now - S.created >= S.settings.artDays * DAY)) spawnArtifacts();
  S.artifacts.forEach(function (a) { if (a.type === 'fool' && a.vid && a.nextRoll && now >= a.nextRoll) rollFool(a); });
  if (!S.endgame && (pop >= S.settings.endgamePop || now - S.created >= S.settings.endgameDays * DAY)) startEndgame();
  if (S.endgame && !S.endgame.plans && now >= S.endgame.started + 2 * DAY) spawnPlans();
  var hostile = S.endgame || (S.settings.npcRaids && !isProtected());
  if (hostile && !isProtected()) {
    if (!S.nextNatar) S.nextNatar = now + rint(6, 12) * HOUR;
    if (now >= S.nextNatar) {
      var targets = S.villages.filter(function (v) { return population(v) > 40; });
      if (targets.length) {
        var v = targets[rint(0, targets.length - 1)];
        if (S.endgame) {
          var days = (now - S.endgame.started) / DAY;
          var size = Math.round(Math.max(60, pop * 0.35 * (1 + days / 6)));
          launchNatar(v, mixUnits(size, { n2: 0.35, n5: 0.3, n6: 0.2, n7: 0.1, n8: 0.05 }), false, 'Natar offensive');
        } else {
          launchNatar(v, mixUnits(Math.max(10, Math.round(pop * 0.2)), { n2: 0.6, n5: 0.4 }), true, 'border raid');
        }
      }
      S.nextNatar = now + (S.endgame ? rint(8, 16) : rint(12, 24)) * HOUR;
    }
  }
  addEvent({ t: now + TICK, type: 'tick' });
}
function freeSpot(minD, maxD) {
  var home = S.villages[0];
  for (var i = 0; i < 400; i++) {
    var x = rint(-MAP_R, MAP_R), y = rint(-MAP_R, MAP_R), d = dist(x, y, home.x, home.y);
    if (d >= minD && d <= maxD && !tileAt(x, y)) return { x: x, y: y };
  }
  return null;
}
function startEndgame() {
  var pop = totalPop();
  S.endgame = { started: S.now, plans: false };
  var names = ['Wonder Site North', 'Wonder Site East', 'Wonder Site South'];
  names.forEach(function (n) {
    var p = freeSpot(7, 17); if (!p) return;
    S.tiles[key(p.x, p.y)] = { t: 'ww', name: n, pop: 600, wall: 20, loyalty: 100, units: mixUnits(Math.max(1500, pop * 1.5), { n1: 0.4, n3: 0.25, n2: 0.1, n6: 0.15, n7: 0.1 }),
      res: [20000, 20000, 20000, 20000], last: S.now, prod: 300, cap: 100000, cranny: 0 };
  });
  report({ kind: 'info', color: 'r', title: 'The Natars have awakened', notes: ['Three Wonder of the World sites have appeared on the map. Conquer one with a chief, then build the Wonder to level 100 to win.', 'From now on the Natars will attack your villages. Construction plans appear in two days.'] });
}
function spawnPlans() {
  S.endgame.plans = true;
  var pop = totalPop();
  for (var i = 0; i < 3; i++) {
    var p = freeSpot(6, 16); if (!p) continue;
    S.tiles[key(p.x, p.y)] = { t: 'plan', name: 'Plan Fortress ' + (i + 1), plan: true, pop: 300, wall: 10, units: mixUnits(Math.max(800, pop * 0.7), { n1: 0.5, n3: 0.3, n6: 0.2 }),
      res: [5000, 5000, 5000, 5000], last: S.now, prod: 100, cap: 30000, cranny: 0 };
  }
  report({ kind: 'info', color: 'b', title: 'Construction plans have appeared', notes: ['Three Plan Fortresses are on the map. Win a normal attack with your hero alive to take a plan. One plan allows the Wonder to level 50, two to level 100.'] });
}

// ---------- farm lists ----------
function farmEntryBusy(en) { return S.moves.some(function (m) { return m.fe === en.id && (m.type === 'raid' || m.type === 'attack'); }); }
function sendFarmList(fl) {
  var v = vById(fl.vid); if (!v) return { sent: 0, skipped: 0 };
  updateVillage(v, S.now);
  var sent = 0, skipped = 0;
  fl.entries.forEach(function (en) {
    if (en.off) return;
    var why = sendTroops(v, en.x, en.y, en.u, 'raid', { fe: en.id });
    if (why) skipped++; else sent++;
  });
  fl.lastSent = S.now;
  S.farmStat = S.farmStat || { sent: 0, loot: 0 }; S.farmStat.sent += sent;
  return { sent: sent, skipped: skipped };
}
function farmSecs(fl) { return Math.max(10, fl.secs || (fl.every || 15) * 60); }
function scheduleFarm(fl) {
  removeEvents(function (e) { return e.type === 'farm' && e.fl === fl.id; });
  if (!fl.auto) { fl.next = null; return; }
  fl.next = S.now + farmSecs(fl) * 1000;
  addEvent({ t: fl.next, type: 'farm', fl: fl.id });
}
function onFarm(e) {
  var fl = S.farmLists.find(function (f) { return f.id === e.fl; });
  if (!fl || !fl.auto) return;
  sendFarmList(fl);
  scheduleFarm(fl);
}

// ---------- battle simulator (no side effects) ----------
function simulate(v, x, y, units, opts) {
  opts = opts || {};
  var t = tileAt(x, y), raid = opts.mode !== 'attack';
  var def = opts.defUnits ? copy(opts.defUnits) : (function () { var kd = knownDefenders(x, y); return kd ? copy(kd.units) : {}; })();
  var wall = opts.wall != null ? opts.wall : (t && t.wall) || 0;
  var natarT = t && (t.t === 'natar' || t.t === 'ww' || t.t === 'plan' || t.t === 'art');
  var att = cleanUnits(copy(units)), before = copy(att), defBefore = copy(def);
  var hero = opts.hero ? heroSide() : null;
  var res = battle({ units: att, smith: v.smith, hero: hero }, [{ units: def }],
    { raid: raid, wall: wall, wallBonus: t && t.tribe ? BUILD[TRIBES[t.tribe].wall].wallBonus : 1.025, baseDef: t && t.t === 'oasis' ? 0 : 10, attMul: attackMul() * (natarT && hero ? 1 + heq('leftHorn') / 100 : 1) });
  var attLost = applyLoss(att, res.attLoss), defLost = applyLoss(def, res.defLoss);
  var heroDmg = hero ? (res.attLoss >= 0.9 ? 100 : Math.max(0, Math.round(res.attLoss * 100) - heq('bodyScale'))) : 0;
  return { win: res.win, A: res.A, D: res.D, attLossPct: res.attLoss, defLossPct: res.defLoss, att: before, attLost: attLost, def: defBefore, defLost: defLost,
    survivors: att, carry: carryOf(att), heroDmg: heroDmg, heroDies: hero ? heroDmg >= S.hero.health : false, known: !!(opts.defUnits || knownDefenders(x, y)), raid: raid, wall: wall };
}

// ---------- raid planner ----------
// what a target holds as far as you know: oases are visible, villages need a scout or an earlier battle
function knownDefenders(x, y) {
  var t = tileAt(x, y); if (!t) return null;
  if (t.t === 'oasis') return { units: t.owner ? {} : t.an, wall: 0, sure: true };
  var i = S.intel[key(x, y)];
  if (i) return { units: i.units, wall: i.wall, sure: false, t: i.t };
  return null;
}
function estLoot(v, x, y, sp) {
  var t = tileAt(x, y); if (!t || !t.res || t.owner) return 0;
  updateTile(t, S.now);
  var h = travelMs(v.x, v.y, x, y, sp, bLevel(v, 'tournament')) / HOUR, p = tileProd(t), c = tileCap(t), sum = 0;
  for (var r = 0; r < 4; r++) sum += Math.max(0, Math.min(c, t.res[r] + p[r] * h) - (t.cranny || 0));
  S.moves.forEach(function (m) { if (m.owner === 'p' && m.x === x && m.y === y && (m.type === 'raid' || m.type === 'attack')) sum -= carryOf(m.units); });
  return Math.max(0, Math.floor(sum));
}
// smallest army of one unit type that wins a raid with at most maxLoss losses
function unitsToWin(v, uid, defUnits, wall, baseDef, maxLoss) {
  if (!defUnits || !sumUnits(defUnits)) return 0;
  var test = function (n) { var u = {}; u[uid] = n; var r = battle({ units: u, smith: v.smith }, [{ units: defUnits }], { raid: true, wall: wall, wallBonus: 1.025, baseDef: baseDef, attMul: attackMul() }); return r.win && r.attLoss <= maxLoss; };
  if (UNIT[uid].a <= 0) return Infinity;
  var hi = 1; while (!test(hi)) { hi *= 2; if (hi > 2e6) return Infinity; }
  var lo = Math.floor(hi / 2);
  while (lo + 1 < hi) { var mid = (lo + hi) >> 1; if (test(mid)) hi = mid; else lo = mid; }
  return hi;
}
function raidPlan(v, x, y, uid) {
  var t = tileAt(x, y), u = UNIT[uid];
  var kd = knownDefenders(x, y);
  var win = kd ? unitsToWin(v, uid, kd.units, kd.wall, t && t.t === 'oasis' ? 0 : 10, 0.05) : null;
  var loot = estLoot(v, x, y, u.sp);
  var carry = u.cap > 0 ? Math.ceil(loot / u.cap) : 0;
  return { win: win, carry: carry, loot: loot, known: !!kd, sure: kd ? kd.sure : false, need: win == null ? null : Math.max(win, carry, 1) };
}
function defenseValue(units) { var d = 0; for (var k in units) d += units[k] * (UNIT[k].di + UNIT[k].dc) / 2; return Math.round(d); }

// ---------- main loop ----------
function handle(e) {
  switch (e.type) {
    case 'build': onBuild(e); break;
    case 'arrive': onArrive(e); break;
    case 'research': var v = vById(e.vid); if (v && v.researching) { v.research.push(v.researching.uid); report({ kind: 'info', color: 'b', title: v.name + ': ' + UNIT[v.researching.uid].name + ' researched' }); v.researching = null; } break;
    case 'smith': var v2 = vById(e.vid); if (v2 && v2.smithing) { v2.smith[v2.smithing.uid] = v2.smithing.lvl; v2.smithing = null; } break;
    case 'meadEnd': if (S.mead && S.mead <= S.now) report({ kind: 'info', color: 'b', title: 'The mead festival is over', notes: ['Your attack bonus has ended.'] }); break;
    case 'celebration': var v3 = vById(e.vid); if (v3 && v3.celebration) { S.cp += v3.celebration.cp; report({ kind: 'info', color: 'b', title: v3.name + ': celebration finished, +' + v3.celebration.cp + ' culture points' }); v3.celebration = null; } break;
    case 'revive': if (S.hero.alive) break; S.hero.alive = true; S.hero.health = 100; S.hero.status = 'home'; S.hero.reviveEnd = null; report({ kind: 'info', color: 'g', title: 'Your hero has been revived' }); break;
    case 'tick': onTick(); break;
    case 'farm': onFarm(e); break;
  }
}
function advance(T) {
  var n = 0;
  while (S.events.length && S.events[0].t <= T) {
    var e = S.events.shift();
    S.now = e.t;
    updateAll(e.t);
    handle(e);
    n++;
    if (n > 200000) break;
  }
  S.now = T;
  updateAll(T);
  return n;
}
function startCelebration(v, kind) {
  var c = CELEBRATIONS[kind], th = bLevel(v, 'townhall');
  if (th < c.th) return 'Needs Town Hall level ' + c.th;
  if (v.celebration) return 'A celebration is already running';
  if (!canAfford(v, c.cost)) return 'Not enough resources';
  pay(v, c.cost);
  v.celebration = { kind: kind, cp: c.cp, end: S.now + Math.round(c.hours * HOUR / SPEED * Math.pow(0.964, th - 1)) };
  addEvent({ t: v.celebration.end, type: 'celebration', vid: v.id });
  return null;
}

// ---------- new game ----------
var INACTIVE_NAMES = ['Grey Hollow', 'Old Mill', 'Ashford', 'Dunmere', 'Stonebridge', 'Wychwood', 'Fallow End', 'Briarstead', 'Low Marsh', 'Coldharbour', 'Ravensby', 'Thornwick', 'Elmstead', 'Saltcote', 'Kettle Ford', 'Barrow Hill', 'Mossgate', 'Holloway', 'Fernlea', 'Gorsemoor'];
// fill the map with oases, abandoned villages and Natar strongholds.
// minR: only tiles outside the square of that radius (used to grow an older, smaller map)
function populateWorld(rng, sx, sy, minR, now) {
  var outside = function (x, y) { return Math.max(Math.abs(x), Math.abs(y)) > minR; };
  for (var x = -MAP_R; x <= MAP_R; x++) for (var y = -MAP_R; y <= MAP_R; y++) {
    if (!outside(x, y) || S.tiles[key(x, y)]) continue;
    if (Math.abs(x - sx) <= 1 && Math.abs(y - sy) <= 1) continue;
    if (rng() < 0.12) {
      var types = Object.keys(OASIS_TYPES), ot = types[Math.floor(rng() * types.length)];
      var t = { t: 'oasis', ot: ot, an: {}, res: [0, 0, 0, 0], last: now, owner: null, cleared: false };
      S.tiles[key(x, y)] = t;
      var startN = 6 + Math.floor(rng() * 16);
      for (var i = 0; i < startN; i++) { var an0 = pickAnimal(ot, rng); t.an[an0] = (t.an[an0] || 0) + 1; }
    }
  }
  var side = 2 * MAP_R + 1, area = side * side - (minR >= 0 ? Math.pow(2 * minR + 1, 2) : 0);
  var wantInactive = Math.round(area * 0.027), wantNatar = Math.max(2, Math.round(area / 850));
  var tribes = Object.keys(TRIBES), placed = 0, guard = 0;
  var existing = 0; for (var k in S.tiles) if (S.tiles[k].t === 'inactive') existing++;
  while (placed < wantInactive && guard++ < wantInactive * 200) {
    var ax = Math.floor(rng() * side) - MAP_R, ay = Math.floor(rng() * side) - MAP_R, d = dist(ax, ay, sx, sy);
    if (!outside(ax, ay) || d < 2.5 || S.tiles[key(ax, ay)]) continue;
    var pop = Math.round(20 + Math.pow(rng(), 1.5) * (60 + Math.min(d, 30) * 30));
    var tr = tribes[Math.floor(rng() * 3)], tu = TRIBES[tr].units, n = existing + placed;
    var units = {}; if (rng() < 0.45) { units[tu[0].id] = Math.round(pop * rng() * 0.25); units[tu[1].id] = Math.round(pop * rng() * 0.15); cleanUnits(units); }
    S.tiles[key(ax, ay)] = { t: 'inactive', name: INACTIVE_NAMES[n % INACTIVE_NAMES.length] + (n >= INACTIVE_NAMES.length ? ' ' + (Math.floor(n / INACTIVE_NAMES.length) + 1) : ''),
      tribe: tr, pop: pop, units: units, wall: Math.floor(pop / 110), cranny: CRANNY_CAP[Math.min(10, Math.floor(pop / 70))], prod: Math.round(pop * 0.35 + 5),
      cap: Math.max(800, pop * 25), res: [pop * 4, pop * 4, pop * 4, pop * 4].map(function (x) { return Math.min(x, Math.max(800, pop * 25)); }), last: now, loyalty: 100 };
    placed++;
  }
  var nExisting = 0; for (var k2 in S.tiles) if (S.tiles[k2].t === 'natar') nExisting++;
  var nn = 0; guard = 0;
  while (nn < wantNatar && guard++ < 20000) {
    var nx = Math.floor(rng() * side) - MAP_R, ny = Math.floor(rng() * side) - MAP_R, nd = dist(nx, ny, sx, sy);
    if (!outside(nx, ny) || nd < 10 || S.tiles[key(nx, ny)]) continue;
    var idn = nExisting + nn, far = Math.min(1, nd / 60);
    S.tiles[key(nx, ny)] = { t: 'natar', name: 'Natar Stronghold ' + String.fromCharCode(65 + idn % 26) + (idn >= 26 ? Math.floor(idn / 26) + 1 : ''), pop: 400, wall: 10, cranny: 0, loyalty: 100,
      units: mixUnits(Math.round(250 + 900 * far + rng() * 200), { n1: 0.5, n2: 0.2, n3: 0.2, n4: 0.1 }), prod: 120, cap: 40000, res: [8000, 8000, 8000, 8000], last: now };
    nn++;
  }
}
function expandWorld() {
  var oldR = S.mapR || 20; if (oldR >= MAP_R) return;
  var home = S.villages[0];
  populateWorld(seeded(S.seed + 77), home.x, home.y, oldR, S.now);
  S.mapR = MAP_R;
}
function newGame(tribeId, playerName, villageName, now) {
  now = now || Date.now();
  S = { v: 1, fresh2: true, seed: Math.floor(Math.random() * 1e9), created: now, now: now, tribe: tribeId, player: playerName || 'Player', nextId: 0,
    villages: [], tiles: {}, moves: [], events: [], reports: [], farmLists: [], adventures: [], cp: 0, plans: 0, won: null,
    protectionEnd: now + PROTECTION_HOURS * HOUR, intel: {}, endgame: null, nextNatar: null,
    settings: { npcRaids: false, endgamePop: 2000, endgameDays: 30, artPop: 800, artDays: 10 }, artifacts: [], artReleased: null, stats: {}, quests: {}, gold: 100, bonus: [0, 0, 0, 0] };
  var rng = seeded(S.seed);
  var sx = Math.floor(rng() * 7) - 3, sy = Math.floor(rng() * 7) - 3;
  var vill = makeVillage(sx, sy, villageName || (playerName ? playerName + "'s village" : 'Capital'), fieldTypes([4, 4, 4, 6], sx, sy));
  vill.last = now; vill.founded = now;
  vill.b[39] = { id: 'rally', lvl: 1 };
  S.hero = { vid: vill.id, alive: true, status: 'home', health: 100, xp: 0, level: 0, free: 0, pts: { str: 0, off: 0, def: 0, res: 4, regen: 0 }, resType: 'all', items: { ointment: 5, cage: 0, scroll: 0, bucket: 0, book: 0 }, bag: [], eq: {}, last: now, reviveEnd: null };
  populateWorld(rng, sx, sy, -1, now);
  S.mapR = MAP_R;
  addEvent({ t: now + TICK, type: 'tick' });
  spawnAdventure(); spawnAdventure(); spawnAdventure();
  report({ kind: 'info', color: 'b', title: 'Welcome, ' + S.player, notes: ['Beginner protection lasts ' + PROTECTION_HOURS + ' hours. Build up your fields, explore the map and raid the oases.', 'The game runs in real time at 3x speed and keeps going while the page is closed.'] });
  return S;
}

if (typeof module !== 'undefined') module.exports = { get S() { return S; }, set S(x) { S = x; } };

function migrate() {
  if (!S.oasisV2) { // oases start empty and only produce after their first animals are cleared
    S.oasisV2 = true;
    for (var ok in S.tiles) { var ot = S.tiles[ok]; if (ot.t !== 'oasis' || ot.owner) continue; if (sumUnits(ot.an || {})) { ot.cleared = false; ot.res = [0, 0, 0, 0]; } else ot.cleared = true; ot.last = S.now; }
  }
  if (!S.stats) S.stats = {};
  expandWorld();
  if (S.gold == null) S.gold = 100;
  if (!S.bonus) S.bonus = [0, 0, 0, 0];
  if (!S.settings.goldMode) S.settings.goldMode = 1;
  if (!S.quests) S.quests = {};
  if (!S.qv2) { var v0 = S.villages[0]; Object.keys(VILLAGE_Q).forEach(function (id) { if (S.quests[id] != null) { S.quests[v0.id + ':' + id] = S.quests[id]; delete S.quests[id]; } }); S.qv2 = true; }
  ensureDaily();
  if (!S.intel) S.intel = {};
  if (!S.artifacts) S.artifacts = [];
  if (S.settings.artPop == null) S.settings.artPop = 800;
  if (S.settings.artDays == null) S.settings.artDays = 10;
  ensureHero();
  S.farmLists.forEach(function (fl) { if (!fl.secs) fl.secs = (fl.every || 15) * 60; });
}

// ---------- quests ----------
function stat(k, n) { if (!S.stats) S.stats = {}; S.stats[k] = (S.stats[k] || 0) + (n || 0); }
function st(k) { return (S.stats && S.stats[k]) || 0; }
function maxB(id) { var m = 0; S.villages.forEach(function (v) { m = Math.max(m, bLevel(v, id)); }); return m; }
function wallLvl() { var m = 0; S.villages.forEach(function (v) { m = Math.max(m, bLevel(v, tribe().wall)); }); return m; }
function totalProd() { var t = 0; S.villages.forEach(function (v) { var g = production(v).gross; t += g[0] + g[1] + g[2] + g[3]; }); return Math.round(t); }
function armySize() { var n = 0; S.villages.forEach(function (v) { var o = ownedUnits(v); for (var k in o) if (UNIT[k].tribe === S.tribe) n += o[k]; }); return Math.floor(n); }
function eachTypeAt() { var v = S.villages[0]; return Math.min(fieldMaxLevel(v, 0), fieldMaxLevel(v, 1), fieldMaxLevel(v, 2), fieldMaxLevel(v, 3)); }
function allFieldsMin() { var v = S.villages[0]; return Math.min.apply(null, v.f); }
function R4(a) { return [a, a, a, a]; }
// series: steps are targets; reward(i) for step i
var QUESTS = [
  { id: 'fields', cat: 'Economy', t: function (n) { return 'All fields to level ' + n; }, steps: [1, 2, 3, 5, 7, 10], val: allFieldsMin, rew: function (i) { return { res: R4([150, 300, 600, 1500, 4000, 12000][i]) }; } },
  { id: 'eachtype', cat: 'Economy', t: function (n) { return 'A field of every resource at level ' + n; }, steps: [2, 5, 8, 10], val: eachTypeAt, rew: function (i) { return { res: R4([200, 900, 3000, 6000][i]) }; } },
  { id: 'prod', cat: 'Economy', t: function (n) { return 'Produce ' + n.toLocaleString('en-US') + ' resources per hour in total'; }, steps: [500, 1500, 4000, 10000, 25000, 60000], val: totalProd, rew: function (i) { return { res: R4([300, 900, 2500, 6000, 15000, 40000][i]) }; } },
  { id: 'wh', cat: 'Economy', t: function (n) { return 'Warehouse to level ' + n; }, steps: [1, 3, 7, 12, 20], val: function () { return maxB('warehouse'); }, rew: function (i) { return { res: R4([100, 300, 900, 2500, 9000][i]) }; } },
  { id: 'gr', cat: 'Economy', t: function (n) { return 'Granary to level ' + n; }, steps: [1, 3, 7, 12, 20], val: function () { return maxB('granary'); }, rew: function (i) { return { res: R4([100, 300, 900, 2500, 9000][i]) }; } },
  { id: 'cranny', cat: 'Economy', t: function (n) { return 'Cranny to level ' + n; }, steps: [1, 5, 10], val: function () { return maxB('cranny'); }, rew: function (i) { return { res: R4([80, 400, 1200][i]) }; } },
  { id: 'market', cat: 'Economy', t: function (n) { return 'Marketplace to level ' + n; }, steps: [1, 10, 20], val: function () { return maxB('marketplace'); }, rew: function (i) { return { res: R4([300, 2500, 10000][i]) }; } },
  { id: 'mill', cat: 'Economy', t: function (n) { return 'Grain Mill to level ' + n; }, steps: [1, 5], val: function () { return maxB('grainMill'); }, rew: function (i) { return { res: R4([500, 3000][i]) }; } },
  { id: 'pop', cat: 'Economy', t: function (n) { return 'Reach ' + n.toLocaleString('en-US') + ' population'; }, steps: [50, 150, 400, 1000, 2500, 5000], val: totalPop, rew: function (i) { return { res: R4([200, 600, 2000, 6000, 15000, 40000][i]) }; } },
  { id: 'main', cat: 'Buildings', t: function (n) { return 'Main Building to level ' + n; }, steps: [3, 5, 10, 15, 20], val: function () { return maxB('main'); }, rew: function (i) { return { res: R4([200, 600, 2500, 6000, 15000][i]) }; } },
  { id: 'rally', cat: 'Buildings', t: function (n) { return 'Rally Point to level ' + n; }, steps: [1, 10, 20], val: function () { return maxB('rally'); }, rew: function (i) { return { res: R4([150, 2000, 8000][i]) }; } },
  { id: 'wall', cat: 'Buildings', t: function (n) { return 'Wall to level ' + n; }, steps: [1, 5, 10, 20], val: wallLvl, rew: function (i) { return { res: R4([150, 800, 3000, 10000][i]) }; } },
  { id: 'embassy', cat: 'Buildings', t: function () { return 'Build an Embassy'; }, steps: [1], val: function () { return maxB('embassy'); }, rew: function () { return { res: R4(400) }; } },
  { id: 'resi', cat: 'Buildings', t: function (n) { return 'Residence or Palace to level ' + n; }, steps: [1, 10, 20], val: function () { return Math.max(maxB('residence'), maxB('palace')); }, rew: function (i) { return { res: R4([500, 4000, 15000][i]) }; } },
  { id: 'th', cat: 'Buildings', t: function (n) { return 'Town Hall to level ' + n; }, steps: [1, 10], val: function () { return maxB('townhall'); }, rew: function (i) { return { res: R4([1500, 8000][i]) }; } },
  { id: 'treasury', cat: 'Buildings', t: function (n) { return 'Treasury to level ' + n; }, steps: [1, 10, 20], val: function () { return maxB('treasury'); }, rew: function (i) { return { res: R4([1500, 6000, 20000][i]) }; } },
  { id: 'barracks', cat: 'Military', t: function (n) { return 'Barracks to level ' + n; }, steps: [1, 5, 10, 20], val: function () { return maxB('barracks'); }, rew: function (i) { return { res: R4([250, 1000, 3000, 10000][i]) }; } },
  { id: 'academy', cat: 'Military', t: function (n) { return 'Academy to level ' + n; }, steps: [1, 10, 20], val: function () { return maxB('academy'); }, rew: function (i) { return { res: R4([300, 3000, 10000][i]) }; } },
  { id: 'stable', cat: 'Military', t: function (n) { return 'Stable to level ' + n; }, steps: [1, 10, 20], val: function () { return maxB('stable'); }, rew: function (i) { return { res: R4([600, 4000, 12000][i]) }; } },
  { id: 'workshop', cat: 'Military', t: function (n) { return 'Workshop to level ' + n; }, steps: [1, 10], val: function () { return maxB('workshop'); }, rew: function (i) { return { res: R4([1500, 6000][i]) }; } },
  { id: 'research', cat: 'Military', t: function (n) { return 'Research ' + n + ' troop type' + (n > 1 ? 's' : ''); }, steps: [1, 3, 6, 8], val: function () { var m = 0; S.villages.forEach(function (v) { m = Math.max(m, v.research.length); }); return m; }, rew: function (i) { return { res: R4([300, 1200, 4000, 8000][i]) }; } },
  { id: 'smith', cat: 'Military', t: function (n) { return 'Upgrade a troop type to smithy level ' + n; }, steps: [1, 5, 10, 20], val: function () { var m = 0; S.villages.forEach(function (v) { for (var k in v.smith) m = Math.max(m, v.smith[k]); }); return m; }, rew: function (i) { return { res: R4([300, 1500, 5000, 15000][i]) }; } },
  { id: 'army', cat: 'Military', t: function (n) { return 'Command an army of ' + n.toLocaleString('en-US') + ' troops'; }, steps: [10, 50, 200, 1000, 5000, 20000], val: armySize, rew: function (i) { return { res: R4([200, 500, 1500, 5000, 15000, 40000][i]) }; } },
  { id: 'raids', cat: 'Military', t: function (n) { return 'Send ' + n.toLocaleString('en-US') + (n > 1 ? ' raids or attacks' : ' raid or attack'); }, steps: [1, 10, 100, 500, 2000, 10000], val: function () { return st('raids'); }, rew: function (i) { return { res: R4([150, 500, 2000, 6000, 15000, 40000][i]) }; } },
  { id: 'loot', cat: 'Military', t: function (n) { return 'Bring home ' + n.toLocaleString('en-US') + ' resources from raids'; }, steps: [1000, 10000, 100000, 500000, 2000000], val: function () { return st('loot'); }, rew: function (i) { return { res: R4([300, 1500, 8000, 25000, 60000][i]) }; } },
  { id: 'animals', cat: 'Military', t: function (n) { return 'Defeat ' + n.toLocaleString('en-US') + ' oasis animals'; }, steps: [1, 25, 200, 1000], val: function () { return st('animals'); }, rew: function (i) { return { res: R4([200, 1000, 5000, 15000][i]), items: { cage: [2, 5, 10, 20][i] } }; } },
  { id: 'scout', cat: 'Military', t: function (n) { return 'Send ' + n + ' scouting mission' + (n > 1 ? 's' : ''); }, steps: [1, 10, 50], val: function () { return st('scouts'); }, rew: function (i) { return { res: R4([200, 1000, 4000][i]) }; } },
  { id: 'hmansion', cat: 'Hero', t: function (n) { return "Hero's Mansion to level " + n; }, steps: [1, 10, 15, 20], val: function () { return maxB('heroMansion'); }, rew: function (i) { return { res: R4([300, 3000, 6000, 12000][i]) }; } },
  { id: 'points', cat: 'Hero', t: function () { return 'Spend your hero\'s attribute points'; }, steps: [1], val: function () { var p = S.hero.pts; return p.str + p.off + p.def + p.res > 0 ? 1 : 0; }, rew: function () { return { items: { ointment: 15 }, xp: 20 }; } },
  { id: 'adv', cat: 'Hero', t: function (n) { return 'Complete ' + n + ' adventure' + (n > 1 ? 's' : ''); }, steps: [1, 5, 20, 50, 100], val: function () { return st('adventures'); }, rew: function (i) { return { res: R4([200, 800, 3000, 8000, 20000][i]), items: { ointment: [10, 20, 40, 60, 100][i] }, item: i >= 2 }; } },
  { id: 'hlevel', cat: 'Hero', t: function (n) { return 'Hero reaches level ' + n; }, steps: [3, 10, 20, 40], val: function () { return S.hero.level; }, rew: function (i) { return { items: { scroll: [5, 10, 20, 40][i], bucket: i >= 1 ? 1 : 0 }, item: i >= 1 }; } },
  { id: 'equip', cat: 'Hero', t: function (n) { return 'Equip ' + n + ' item' + (n > 1 ? 's' : ''); }, steps: [1, 3, 6], val: function () { var n = 0; for (var k in S.hero.eq) if (S.hero.eq[k]) n++; return n; }, rew: function (i) { return { res: R4([500, 2000, 8000][i]), items: { book: i === 2 ? 1 : 0 } }; } },
  { id: 'oasis', cat: 'Hero', t: function (n) { return 'Annex ' + n + ' oas' + (n > 1 ? 'es' : 'is'); }, steps: [1, 3, 6], val: function () { var n = 0; S.villages.forEach(function (v) { n += oasesOwned(v); }); return n; }, rew: function (i) { return { res: R4([1000, 5000, 12000][i]) }; } },
  { id: 'cp', cat: 'Expansion', t: function (n) { return 'Collect ' + n.toLocaleString('en-US') + ' culture points'; }, steps: [500, 2600, 12900, 46000], val: function () { return Math.floor(S.cp); }, rew: function (i) { return { res: R4([1000, 4000, 12000, 30000][i]) }; } },
  { id: 'vill', cat: 'Expansion', t: function (n) { return 'Rule ' + n + ' villages'; }, steps: [2, 3, 5, 8, 12], val: function () { return S.villages.length; }, rew: function (i) { return { res: R4([2000, 5000, 12000, 25000, 50000][i]) }; } },
  { id: 'conquer', cat: 'Expansion', t: function (n) { return 'Conquer ' + n + ' village' + (n > 1 ? 's' : ''); }, steps: [1, 3], val: function () { return st('conquered'); }, rew: function (i) { return { res: R4([8000, 25000][i]) }; } },
  { id: 'farmlist', cat: 'Expansion', t: function (n) { return 'A farm list with ' + n + ' targets'; }, steps: [3, 10, 30], val: function () { var m = 0; S.farmLists.forEach(function (f) { m = Math.max(m, f.entries.length); }); return m; }, rew: function (i) { return { res: R4([300, 1500, 5000][i]) }; } },
  { id: 'autofarm', cat: 'Expansion', t: function () { return 'Turn on auto-send for a farm list'; }, steps: [1], val: function () { return S.farmLists.some(function (f) { return f.auto; }) ? 1 : 0; }, rew: function () { return { res: R4(500) }; } },
  { id: 'art', cat: 'Expansion', t: function (n) { return 'Hold ' + n + ' artefact' + (n > 1 ? 's' : ''); }, steps: [1, 3], val: function () { return (S.artifacts || []).filter(function (a) { return a.vid; }).length; }, rew: function (i) { return { res: R4([10000, 30000][i]), item: true }; } },
  { id: 'plans', cat: 'Expansion', t: function (n) { return 'Hold ' + n + ' construction plan' + (n > 1 ? 's' : ''); }, steps: [1, 2], val: function () { return S.plans; }, rew: function (i) { return { res: R4([30000, 60000][i]) }; } },
  { id: 'ww', cat: 'Expansion', t: function (n) { return 'Wonder of the World to level ' + n; }, steps: [1, 25, 50, 75, 100], val: function () { return maxB('wonder'); }, rew: function (i) { return { res: R4([50000, 100000, 150000, 200000, 0][i]) }; } }
];
// village quests count separately in every village; the rest count once for the empire
var VILLAGE_Q = {
  fields: function (v) { return Math.min.apply(null, v.f); },
  eachtype: function (v) { return Math.min(fieldMaxLevel(v, 0), fieldMaxLevel(v, 1), fieldMaxLevel(v, 2), fieldMaxLevel(v, 3)); },
  prod: function (v) { var g = production(v).gross; return Math.round(g[0] + g[1] + g[2] + g[3]); },
  pop: function (v) { return population(v); },
  wh: function (v) { return bLevel(v, 'warehouse'); }, gr: function (v) { return bLevel(v, 'granary'); }, cranny: function (v) { return bLevel(v, 'cranny'); },
  market: function (v) { return bLevel(v, 'marketplace'); }, mill: function (v) { return bLevel(v, 'grainMill'); }, main: function (v) { return bLevel(v, 'main'); },
  rally: function (v) { return bLevel(v, 'rally'); }, wall: function (v) { return bLevel(v, tribe().wall); }, embassy: function (v) { return bLevel(v, 'embassy'); },
  resi: function (v) { return Math.max(bLevel(v, 'residence'), bLevel(v, 'palace')); }, th: function (v) { return bLevel(v, 'townhall'); }, treasury: function (v) { return bLevel(v, 'treasury'); },
  barracks: function (v) { return bLevel(v, 'barracks'); }, academy: function (v) { return bLevel(v, 'academy'); }, stable: function (v) { return bLevel(v, 'stable'); }, workshop: function (v) { return bLevel(v, 'workshop'); },
  research: function (v) { return v.research.length; }, smith: function (v) { var m = 0; for (var k in v.smith) m = Math.max(m, v.smith[k]); return m; },
  hmansion: function (v) { return bLevel(v, 'heroMansion'); }
};
QUESTS.forEach(function (q) { if (VILLAGE_Q[q.id]) q.scope = 'v'; });
QUESTS.forEach(function (q) { if (q.id === 'pop') { q.t = function (n) { return 'Village population ' + n.toLocaleString('en-US'); }; q.steps = [50, 150, 400, 800, 1200]; } if (q.id === 'prod') q.t = function (n) { return 'Village produces ' + n.toLocaleString('en-US') + ' resources per hour'; }; });
function qKey(q, v) { return q.scope === 'v' ? v.id + ':' + q.id : q.id; }
function questXp(i) { return Math.round(15 * Math.pow(1.8, i)); }
function questState(q, v) {
  v = v || S.villages[0];
  var i = S.quests[qKey(q, v)] || 0;
  if (i >= q.steps.length) return { done: true, i: i };
  var target = q.steps[i], val = q.scope === 'v' ? VILLAGE_Q[q.id](v) : q.val();
  var rew = q.rew(i); rew.xp = (rew.xp || 0) + questXp(i);
  var mul = heroRewardMul() * (q.scope === 'v' ? 0.6 : 1);
  if (rew.res) rew.res = rew.res.map(function (x) { return Math.round(x * mul); });
  return { i: i, target: target, val: val, ready: val >= target, rew: rew, title: q.t(target) };
}
function giveReward(v, rew) {
  var notes = [];
  if (rew.res) stashAdd(rew.res);
  if (rew.items) for (var k in rew.items) if (rew.items[k]) S.hero.items[k] = (S.hero.items[k] || 0) + rew.items[k];
  if (rew.xp) heroXp(rew.xp);
  if (rew.item) { var it = rollItem(true); S.hero.bag.push(it); notes.push(itemName(it)); }
  return notes;
}
function claimQuest(v, id) {
  var q = QUESTS.find(function (x) { return x.id === id; }); if (!q) return 'Unknown quest';
  var qs = questState(q, v); if (qs.done || !qs.ready) return 'Not finished yet';
  var notes = giveReward(v, qs.rew);
  S.quests[qKey(q, v)] = qs.i + 1;
  notes.push(qs.rew.xp + ' hero experience');
  var gq = earnGold(Math.min(30, 5 + qs.i * 5)); notes.push(gq + ' gold');
  return { ok: true, notes: notes };
}
function questsReadyIn(v) { var n = 0; QUESTS.forEach(function (q) { if (q.scope === 'v' && questState(q, v).ready) n++; }); return n; }
function questsReady() { var n = 0; QUESTS.forEach(function (q) { if (q.scope !== 'v' && questState(q).ready) n++; }); S.villages.forEach(function (v) { n += questsReadyIn(v); }); return n + dailyReady(); }
// ---------- daily tasks ----------
var DAILY = [
  { k: 'raids', t: 'Send 15 raids or attacks', n: 15, p: 20 },
  { k: 'loot', t: 'Bring home 3,000 resources from raids', n: 3000, p: 20 },
  { k: 'adventures', t: 'Finish 2 adventures', n: 2, p: 15 },
  { k: 'trained', t: 'Train 30 troops', n: 30, p: 15 },
  { k: 'levels', t: 'Finish 6 upgrades', n: 6, p: 15 },
  { k: 'animals', t: 'Defeat 20 oasis animals', n: 20, p: 10 },
  { k: 'scouts', t: 'Send a scouting mission', n: 1, p: 5 }
];
var CHESTS = [25, 50, 75, 100];
function dayIndex(t) { return Math.floor((t - S.created) / DAY); }
function ensureDaily() {
  var d = dayIndex(S.now);
  if (S.daily && S.daily.day !== d) { var dg = earnGold(10); report({ kind: 'info', color: 'b', title: 'Daily bonus: +' + dg + ' gold', notes: ['A new day of tasks has started.'] }); }
  if (!S.daily || S.daily.day !== d) S.daily = { day: d, base: copy(S.stats || {}), chests: [] };
}
function dailyProgress(task) { ensureDaily(); return Math.max(0, st(task.k) - (S.daily.base[task.k] || 0)); }
function dailyPoints() { var p = 0; DAILY.forEach(function (d) { if (dailyProgress(d) >= d.n) p += d.p; }); return p; }
function dailyReady() { if (!S.created) return 0; var p = dailyPoints(); return CHESTS.filter(function (c) { return p >= c && S.daily.chests.indexOf(c) < 0; }).length; }
function chestReward(c) {
  var size = Math.round((300 + totalPop() * 3) * (c / 25) * heroRewardMul());
  var rew = { res: R4(size), xp: c };
  if (c === 50) rew.items = { ointment: 15, cage: 3 };
  if (c === 75) rew.items = { scroll: 8 };
  if (c === 100) { rew.items = { bucket: 1 }; rew.item = true; }
  return rew;
}
function claimChest(v, c) {
  ensureDaily();
  if (dailyPoints() < c) return 'Not enough points yet';
  if (S.daily.chests.indexOf(c) >= 0) return 'Already opened';
  S.daily.chests.push(c);
  var gc = earnGold(c / 25 * 10);
  var cr = chestReward(c), nn = giveReward(v, cr); nn.push(gc + ' gold', cr.xp + ' hero experience');
  return { ok: true, notes: nn };
}

// ---------- gold: free currency earned by playing ----------
var GOLD_NPC = 3, GOLD_BONUS = 5, GOLD_WAKE = 25, GOLD_FOOL = 10, GOLD_FINISH = 2;
function unlimitedGold() { return S.settings && S.settings.goldMode === 'inf'; }
function earnGold(n) { var m = unlimitedGold() ? 1 : +(S.settings && S.settings.goldMode) || 1; n = Math.round(n * m); S.gold = (S.gold || 0) + n; return n; }
function spendGold(n) {
  if (unlimitedGold() || n <= 0) return null;
  if ((S.gold || 0) < n) return 'Needs ' + n + ' gold (you have ' + Math.floor(S.gold || 0) + ')';
  S.gold -= n; return null;
}
function bonusOn(r) { return S && S.bonus && S.bonus[r] > S.now; }
function buyBonus(r) {
  var g = spendGold(GOLD_BONUS); if (g) return g;
  updateAll(S.now);
  S.bonus[r] = Math.max(S.now, S.bonus[r] || 0) + DAY;
  return null;
}
// finish one construction now; later items in the same lane move up
function finishCost(v, qid) { return GOLD_FINISH; }
function finishBuild(v, qid) {
  var q = v.queue.find(function (x) { return x.id === qid; }); if (!q) return 'Not found';
  if (q.start > S.now) return 'Finish the one in front of it first';
  var g = spendGold(GOLD_FINISH); if (g) return g;
  var delta = q.end - S.now;
  removeEvents(function (e) { return e.type === 'build' && e.qid === q.id; });
  onBuild({ vid: v.id, qid: q.id });
  v.queue.forEach(function (x) {
    if (x.lane !== q.lane || x.start < q.end) return;
    x.start -= delta; x.end -= delta;
    removeEvents(function (e) { return e.type === 'build' && e.qid === x.id; });
    addEvent({ t: x.end, type: 'build', vid: v.id, qid: x.id });
  });
  return null;
}
function finishAllCost(v) { return GOLD_FINISH; }
function finishAllBuilds(v) {
  if (!v.queue.length) return 'Nothing to finish';
  var g = spendGold(finishAllCost(v)); if (g) return g;
  var items = v.queue.slice().sort(function (a, b) { return a.end - b.end; });
  items.forEach(function (q) { removeEvents(function (e) { return e.type === 'build' && e.qid === q.id; }); onBuild({ vid: v.id, qid: q.id }); });
  return null;
}
function finishResearch(v) {
  if (!v.researching) return 'Nothing to finish';
  var g = spendGold(GOLD_FINISH); if (g) return g;
  removeEvents(function (e) { return e.type === 'research' && e.vid === v.id; }); handle({ type: 'research', vid: v.id }); return null;
}
function finishSmith(v) {
  if (!v.smithing) return 'Nothing to finish';
  var g = spendGold(GOLD_FINISH); if (g) return g;
  removeEvents(function (e) { return e.type === 'smith' && e.vid === v.id; }); handle({ type: 'smith', vid: v.id }); return null;
}
function wakeArtifact(aid) {
  var a = S.artifacts.find(function (x) { return x.id === aid; }); if (!a || !a.vid) return 'Not yours';
  if (a.active <= S.now) return 'Already awake';
  var g = spendGold(GOLD_WAKE); if (g) return g;
  a.active = S.now; return null;
}
function rerollFool(aid) {
  var a = S.artifacts.find(function (x) { return x.id === aid; }); if (!a || a.type !== 'fool' || !a.vid) return 'Not possible';
  var g = spendGold(GOLD_FOOL); if (g) return g;
  rollFool(a); return null;
}
