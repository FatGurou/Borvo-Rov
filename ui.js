// ===== Dominion: solo edition — interface and saving =====
{
var UI = { tab: 'fields', vid: null, modal: null, mx: null, my: null, sel: null, rep: 'all', openRep: null, send: { x: '', y: '', type: 'raid', u: {}, hero: false, cages: 0 }, fadd: {}, msg: null, msgOk: false, booting: true, cloud: 'off', savedAt: 0 };
var SAVE_KEY = 'dominion-solo-v1';
var $ = function (id) { return document.getElementById(id); };
var TABS = [['fields', 'Fields'], ['village', 'Village'], ['map', 'Map'], ['rally', 'Rally point'], ['farm', 'Farm lists'], ['quests', 'Quests'], ['hero', 'Hero'], ['culture', 'Culture'], ['arts', 'Artefacts'], ['reports', 'Reports'], ['empire', 'Empire']];

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(n) { return Math.floor(n || 0).toLocaleString('en-US'); }
function dur(ms) {
  ms = Math.max(0, Math.round(ms / 1000)); var d = Math.floor(ms / 86400), h = Math.floor(ms % 86400 / 3600), m = Math.floor(ms % 3600 / 60), s = ms % 60;
  var p = function (x) { return (x < 10 ? '0' : '') + x; };
  return (d ? d + 'd ' : '') + h + ':' + p(m) + ':' + p(s);
}
function clock(t) {
  var d = new Date(t), n = new Date(), p = function (x) { return (x < 10 ? '0' : '') + x; }, hm = p(d.getHours()) + ':' + p(d.getMinutes());
  var day = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), dd = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (dd === day) return 'today, ' + hm;
  if (dd === day - DAY) return 'yesterday, ' + hm;
  return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2) + ', ' + hm;
}
function ago(t) { var s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' d ago'; }
function ic(r) { return '<svg class="ic"><use href="#i-' + RES[r] + '"/></svg>'; }
function sym(id, cls) { return '<svg class="' + (cls || 'ic') + '"><use href="#i-' + id + '"/></svg>'; }
function tm(end) { return '<span class="tm" data-end="' + end + '">' + dur(end - Date.now()) + '</span>'; }
function costHtml(cost, v, mult) {
  mult = mult || 1;
  return '<span class="cost">' + cost.map(function (c, r) { var need = c * mult; return '<span class="' + (v && v.res[r] < need ? 'lack' : '') + '">' + ic(r) + fmt(need) + '</span>'; }).join('') + '</span>';
}
var TRIBE_COL = { romans: '#b0322a', teutons: '#2f5fa0', gauls: '#2f8a4b', natars: '#6b2a30', nature: '#8a6a2a' };
function uIcon(id, cls) {
  var u = UNIT[id]; if (!u) return '';
  var art = ART.unit(id, cls || 'ui'); if (art) return art;
  if (u.tribe === 'nature') return '<svg class="ui" style="color:' + TRIBE_COL.nature + '" aria-hidden="true"><use href="#i-paw"/></svg>';
  var k = { inf: 'inf', cav: 'cav', scout: 'scout', ram: 'ram', cat: 'cat', chief: 'chief', settler: 'settler' }[u.k] || 'inf';
  return '<svg class="ui" viewBox="0 0 24 24" style="color:' + TRIBE_COL[u.tribe] + '" aria-hidden="true"><use href="#u-' + k + '"/></svg>';
}
function unitList(units) {
  var ids = Object.keys(units || {}).filter(function (k) { return units[k] >= 1; });
  if (!ids.length) return '<span class="muted">none</span>';
  return '<span class="ulist">' + ids.map(function (k) { return '<span class="uchip" title="' + esc(UNIT[k].name) + '">' + uIcon(k) + '<b class="num">' + fmt(units[k]) + '</b><span class="un">' + esc(UNIT[k].name) + '</span></span>'; }).join('') + '</span>';
}
function cur() { var v = vById(UI.vid); if (!v) { v = S.villages[0]; UI.vid = v.id; } return v; }
function flash(msg, ok) { UI.msg = msg; UI.msgOk = !!ok; }
function msgHtml() { if (!UI.msg) return ''; var h = '<p class="' + (UI.msgOk ? 'ok' : 'err') + '">' + esc(UI.msg) + '</p>'; return h; }
function shortName(id) { return { main: 'Main Building', warehouse: 'Ware&shy;house', granary: 'Granary', cranny: 'Cranny', rally: 'Rally Point', marketplace: 'Market&shy;place', barracks: 'Barracks', academy: 'Academy', smithy: 'Smithy', stable: 'Stable', workshop: 'Work&shy;shop', residence: 'Resi&shy;dence', palace: 'Palace', townhall: 'Town Hall', heroMansion: "Hero's Mansion", sawmill: 'Sawmill', brickyard: 'Brick&shy;yard', ironFoundry: 'Iron Foundry', grainMill: 'Grain Mill', bakery: 'Bakery', greatWarehouse: 'Great Ware&shy;house', greatGranary: 'Great Granary', wonder: 'Wonder of the World' }[id] || esc(BUILD[id].name); }

// ---------- saving ----------
var cloud = { db: null, uid: null, busy: false, last: 0 };
function saveLocal() { if (!S) return; S.savedAt = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } }
function loadLocal() { try { var t = localStorage.getItem(SAVE_KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
function base() { return 'data/users/' + cloud.uid; }
async function saveCloud() {
  if (!cloud.db || !cloud.uid || cloud.busy || !S) return;
  cloud.busy = true;
  try {
    S.savedAt = Date.now();
    // pieces of at most 100k characters: quotes get escaped when stored, and a stored document may be 256 KiB at most
    var json = JSON.stringify(S), size = 100000, n = Math.ceil(json.length / size);
    // write a full new copy beside the old one, then switch the pointer, so a save cut off halfway never breaks the game
    var slot = cloud.slot === 'a' ? 'b' : 'a';
    for (var i = 0; i < n; i++) await cloud.db.doc(base() + '/' + slot + i).set({ d: json.slice(i * size, (i + 1) * size) });
    await cloud.db.doc(base() + '/meta').set({ n: n, slot: slot, at: S.savedAt, player: S.player });
    cloud.slot = slot; cloud.last = Date.now(); UI.cloud = 'saved'; cloud.err = null;
  } catch (e) { UI.cloud = 'error'; cloud.err = (e && (e.code || e.message)) || 'error'; }
  cloud.busy = false;
  var el = $('savestate'); if (el) el.textContent = saveText();
}
async function loadCloud() {
  var meta = await cloud.db.doc(base() + '/meta').get();
  if (!meta.exists) return null;
  var m = meta.data(), parts = [], pre = m.slot || 'save';
  for (var i = 0; i < m.n; i++) { var d = await cloud.db.doc(base() + '/' + pre + i).get(); if (!d.exists) return null; parts.push(d.data().d); }
  cloud.slot = m.slot || null;
  return JSON.parse(parts.join(''));
}
window.DominionCloud = { save: function () { return saveCloud(); }, load: function () { return loadCloud(); } };
async function wipeCloud() {
  if (!cloud.db || !cloud.uid) return;
  try { await cloud.db.doc(base() + '/meta').delete(); } catch (e) { }
}
function saveText() {
  if (UI.cloud === 'saved') return 'Saved to your account ' + ago(cloud.last) + '.';
  if (UI.cloud === 'error') return 'Account save failed (' + cloud.err + '); kept in this browser.';
  if (UI.cloud === 'checking') return 'Connecting to your account…';
  return 'Saved in this browser only.';
}
async function connectCloud() {
  if (!window.claude || !window.claude.use) { UI.cloud = 'off'; return; }
  UI.cloud = 'checking';
  var timer = new Promise(function (res) { setTimeout(function () { res('timeout'); }, 10000); });
  var work = (async function () {
    var user = await window.claude.use('user');
    cloud.uid = user ? await user.id() : null;
    cloud.db = await window.claude.use('db');
    if (!cloud.db || !cloud.uid) { UI.cloud = 'off'; return; }
    var remote = null;
    try { remote = await loadCloud(); } catch (e) { remote = null; }
    if (remote && !remote.fresh2) { await wipeCloud(); remote = null; }
    if (remote && (!S || (remote.savedAt || 0) > (S.savedAt || 0))) { S = remote; afterLoad(); }
    UI.cloud = 'saved'; cloud.last = Date.now();
    if (S) saveCloud();
  })();
  var r = await Promise.race([timer, work.catch(function () { UI.cloud = 'error'; })]);
  if (r === 'timeout' && UI.cloud === 'checking') UI.cloud = 'off';
  render();
}
function afterLoad() {
  UI.booting = true;
  var before = S.reports.length ? S.reports[0].id : 0, away = Date.now() - (S.now || Date.now());
  migrate();
  var fs0 = S.farmStat ? { sent: S.farmStat.sent, loot: S.farmStat.loot } : { sent: 0, loot: 0 };
  advance(Date.now());
  var fresh = S.reports.filter(function (r) { return r.id > before; });
  UI.booting = false;
  UI.vid = S.villages[0].id;
  var fs1 = S.farmStat || fs0, rs = fs1.sent - fs0.sent, lt = fs1.loot - fs0.loot;
  if (away > 5 * MIN && (rs > 0 || fresh.length > 1)) toast({ color: 'b', kind: 'info', title: 'While you were away (' + dur(away) + '): ' + (rs ? rs + ' farm raids sent, ' + fmt(lt) + ' resources looted' : '') + (rs && fresh.length ? ', ' : '') + (fresh.length ? fresh.length + ' new reports' : '') });
  saveLocal(); if (cloud.db) saveCloud();
}

// ---------- toasts ----------
window.onReport = function (r) { if (!UI.booting && r.kind !== 'farm') toast(r); };
function toast(r) {
  var box = $('toast'), d = document.createElement('div');
  d.className = r.color || 'b'; d.textContent = r.title;
  d.onclick = function () { UI.tab = 'reports'; UI.openRep = r.id || null; d.remove(); render(); };
  box.appendChild(d);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(function () { d.remove(); }, 7000);
}

// ---------- top bar ----------
var NAV = { fields: 'n-fields', village: 'n-village', map: 'n-map', rally: 'n-rally', farm: 'n-farm', quests: 'n-quests', hero: 'n-hero', culture: 'n-culture', arts: 'n-arts', reports: 'n-reports', empire: 'n-empire' };
var BNAV = ['fields', 'village', 'map', 'reports'];
function navBadge(t) {
  var unread = S.reports.filter(function (r) { return !r.read && r.kind !== 'farm'; }).length, q = questsReady();
  if (t === 'reports' && unread) return '<span class="nb red">' + unread + '</span>';
  if (t === 'quests' && q) return '<span class="nb">' + q + '</span>';
  if (t === 'hero' && S.hero.free) return '<span class="nb">' + S.hero.free + '</span>';
  return '';
}
function navIcon(t) { return '<svg class="ni" viewBox="0 0 64 64" aria-hidden="true"><use href="#' + NAV[t] + '"/></svg>'; }
function renderTop() {
  var v = cur();
  var resItem = function (r) { return '<div class="res" title="' + RES_NAME[r] + '">' + ic(r) + '<div class="rv"><b id="r' + r + '" class="num"></b><div class="bar"><i id="b' + r + '"></i></div><small id="p' + r + '" class="num"></small></div></div>'; };
  $('top').innerHTML = '<div class="top-in"><div class="brandrow"><span class="brand">Dominion</span>' +
    '<select class="vsel" id="vsel" aria-label="Village">' + S.villages.map(function (x) { return '<option value="' + x.id + '"' + (x.id === v.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.x + '|' + x.y + ')</option>'; }).join('') + '</select>' +
    '<div class="stats-top"><button class="pill goldpill" id="goldp" data-act="tab" data-tab="empire" title="Gold"></button><span class="pill" id="popp" title="Population"></span><span class="pill" id="cpp" title="Culture points"></span></div><span id="alerts" class="row"></span></div>' +
    '<nav class="mainnav" aria-label="Main">' + TABS.map(function (t) { return '<button class="nbtn' + (UI.tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '" aria-label="' + t[1] + '">' + navIcon(t[0]) + navBadge(t[0]) + '<span>' + t[1] + '</span></button>'; }).join('') + '</nav></div>' +
    '<div class="resbar-wrap"><div class="resbar"><div class="store" title="Warehouse capacity"><svg class="ic" viewBox="0 0 24 24" style="color:#8a5a2b"><use href="#e-crate"/></svg><b id="whc" class="num"></b></div>' + resItem(0) + resItem(1) + resItem(2) +
    '<div class="store" title="Granary capacity"><svg class="ic" viewBox="0 0 24 24" style="color:#b8892a"><use href="#e-wheat"/></svg><b id="grc" class="num"></b></div>' + resItem(3) +
    '<div class="store free" title="Free crop: production minus upkeep"><small>free crop</small><b id="fcrop" class="num"></b></div></div></div>';
  $('bnav').innerHTML = BNAV.map(function (t) { var lab = TABS.find(function (x) { return x[0] === t; })[1]; return '<button class="' + (UI.tab === t ? 'on' : '') + '" data-act="tab" data-tab="' + t + '">' + navIcon(t) + navBadge(t) + '<span>' + lab + '</span></button>'; }).join('') +
    '<button class="' + (BNAV.indexOf(UI.tab) < 0 ? 'on' : '') + '" data-act="more"><svg class="ni" viewBox="0 0 64 64" aria-hidden="true"><circle cx="16" cy="32" r="6" fill="currentColor"/><circle cx="32" cy="32" r="6" fill="currentColor"/><circle cx="48" cy="32" r="6" fill="currentColor"/></svg>' + (questsReady() || S.hero.free ? '<span class="nb">!</span>' : '') + '<span>More</span></button>';
  renderSide();
  updateTop();
}
function renderMore() {
  var box = $('sheet');
  if (!UI.more) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="sheetwrap" data-act="moreclose"><div class="sheet" role="dialog" aria-label="More"><div class="grip"></div><div class="sheetgrid">' + TABS.filter(function (t) { return BNAV.indexOf(t[0]) < 0; }).map(function (t) { return '<button class="sbtn' + (UI.tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '">' + navIcon(t[0]) + navBadge(t[0]) + '<span>' + t[1] + '</span></button>'; }).join('') + '</div></div></div>';
}
function renderSide() {
  var el = $('side'); if (!el) return;
  var h = S.hero, v = cur();
  var xpPct = Math.max(0, Math.min(100, (h.xp - xpFor(h.level)) / (xpFor(h.level + 1) - xpFor(h.level)) * 100));
  var hero = '<div class="card sidehero"><div class="row" style="gap:10px;align-items:center;flex-wrap:nowrap">' + heroSvg().replace('class="hero-pic"', 'class="hero-mini"') +
    '<div style="flex:1"><b>Hero</b> <small class="muted">level ' + h.level + '</small><div class="hpbar sm"><i style="width:' + Math.max(0, h.health) + '%"></i></div><div class="hpbar sm xpbar"><i style="width:' + xpPct + '%"></i></div><small class="muted">' + (!h.alive ? 'Dead' : h.status === 'home' ? 'At home' : 'Away') + ' · ' + Math.floor(h.health) + '% health</small></div></div>' +
    '<div class="row" style="margin-top:8px"><button class="small" data-act="tab" data-tab="hero">Adventures (' + S.adventures.length + ')</button>' + (h.free ? '<button class="small goldb" data-act="tab" data-tab="hero">' + h.free + ' points</button>' : '') + '</div></div>';
  var vl = '<div class="card sidev"><h3 style="margin:0 0 6px">Villages <small class="muted">' + S.villages.length + ' / ' + villagesAllowed() + '</small></h3>' + S.villages.map(function (x) {
    var inc = S.moves.some(function (m) { return m.owner === 'n' && m.target === x.id; });
    return '<button class="vrow' + (x.id === v.id ? ' on' : '') + '" data-act="switch" data-vid="' + x.id + '">' + (inc ? '<svg class="ic" viewBox="0 0 24 24" style="color:var(--red)"><use href="#e-sword"/></svg>' : '<span class="vdot"></span>') + '<span class="vn">' + esc(x.name) + '</span><small class="num muted">(' + x.x + '|' + x.y + ')</small>' + (x.queue.length ? '<small class="vq" title="Constructions">' + x.queue.length + '</small>' : '') + '</button>';
  }).join('') + '</div>';
  el.innerHTML = hero + vl;
}
function updateTop() {
  if (!S || !$('r0')) return;
  var v = cur(), cap = capacity(v), pr = production(v);
  for (var r = 0; r < 4; r++) {
    $('r' + r).textContent = fmt(v.res[r]);
    var pct = Math.min(100, v.res[r] / cap[r] * 100);
    $('b' + r).style.width = pct + '%'; $('b' + r).className = pct >= 99 ? 'full' : pct >= 85 ? 'warn' : '';
    var n = r === 3 ? pr.gross[3] : pr.net[r];
    $('p' + r).textContent = '+' + fmt(n) + '/h' + (bonusOn(r) ? ' ★' : '');
  }
  $('whc').textContent = fmt(cap[0]); $('grc').textContent = fmt(cap[3]);
  $('fcrop').textContent = (pr.net[3] >= 0 ? '' : '−') + fmt(Math.abs(pr.net[3]));
  $('fcrop').style.color = pr.net[3] < 0 ? 'var(--red)' : '';
  $('goldp').innerHTML = coin() + ' ' + (unlimitedGold() ? '∞' : fmt(S.gold));
  $('popp').innerHTML = sym('pop') + ' ' + fmt(pr.pop);
  $('cpp').innerHTML = sym('cp') + ' ' + fmt(S.cp);
  var al = '';
  if (S.won) al += '<span class="pill gold">Victory</span>';
  if (isProtected()) al += '<span class="pill blue" role="button" tabindex="0" data-act="tab" data-tab="empire" style="cursor:pointer" title="Open protection settings">Protection ' + tm(S.protectionEnd) + '</span>';
  var inc = S.moves.filter(function (m) { return m.owner === 'n'; }).sort(function (a, b) { return a.arrive - b.arrive; });
  if (inc.length) al += '<button class="pill red" data-act="incoming" data-vid="' + inc[0].target + '">' + inc.length + ' incoming ' + tm(inc[0].arrive) + '</button>';
  if (S.endgame && !S.won) al += '<span class="pill red">Natars awake</span>';
  var el = $('alerts'); if (el.innerHTML !== al && !el.contains(document.activeElement)) el.innerHTML = al;
}

// ---------- layout positions ----------
function ring(n, rx, ry, off) { var a = []; for (var i = 0; i < n; i++) { var t = (i / n) * Math.PI * 2 - Math.PI / 2 + (off || 0); a.push([50 + rx * Math.cos(t), 50 + ry * Math.sin(t)]); } return a; }
var FIELD_POS = ring(6, 22, 22, Math.PI / 6).concat(ring(12, 40, 40, 0));
var SLOT_POS = ring(8, 19, 21, Math.PI / 8).concat(ring(12, 38, 37, Math.PI / 12));

// ---------- building art ----------
var BART = { main: ['hall', '#2c5d8f', 'hammer'], warehouse: ['barn', '#9a6a2a', 'crate'], granary: ['barn', '#b8892a', 'wheat'], cranny: ['mound', '#6b5228'], rally: ['flag', '#a3322a'],
  marketplace: ['stall', '#c96b2c', 'coin'], barracks: ['house', '#a3322a', 'sword'], academy: ['hall', '#6b4fa0', 'scroll'], smithy: ['house', '#5b5f66', 'anvil'], stable: ['barn', '#a3322a', 'horse'],
  workshop: ['house', '#7a5a3a', 'gear'], residence: ['house', '#2c5d8f', 'home'], palace: ['hall', '#7a2fa0', 'crown'], townhall: ['hall', '#2c5d8f', 'star'], heroMansion: ['hall', '#2f6b3a', 'shield'],
  sawmill: ['house', '#8a5a2b', 'log'], brickyard: ['house', '#c0652a', 'brick'], ironFoundry: ['house', '#6e7c88', 'ingot'], grainMill: ['mill', '#cfa92b'], bakery: ['house', '#cfa92b', 'wheat'],
  greatWarehouse: ['barn', '#7a5520', 'crate'], greatGranary: ['barn', '#9a7420', 'wheat'], embassy: ['hall', '#2c6aa0', 'flag'], tournament: ['arena', '#a3322a'], treasury: ['hall', '#b9801a', 'key'],
  tradeOffice: ['stall', '#9a6a2a', 'coin'], greatBarracks: ['house', '#6e1712', 'sword'], greatStable: ['barn', '#6e1712', 'horse'], stonemason: ['house', '#8a8f96', 'hammer'], brewery: ['house', '#8a5a2b', 'barrel'],
  trapper: ['house', '#3f6a2c', 'trap'], horseTrough: ['trough', '#2c6aa0'], wonder: ['wonder', '#c9971f'], cityWall: ['wall', '#9a8f80'], earthWall: ['wall', '#7a5a3a'], palisade: ['wall', '#8a5a2b'] };
function bldArt(id, cls) {
  return ART.building(id, cls);
  var a = BART[id] || ['house', '#777'], c = a[1], e = a[2], g = '<ellipse cx="32" cy="57" rx="27" ry="5" fill="#0003"/>';
  var emb = function (x, y, s, col) { return e ? '<use href="#e-' + e + '" x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" style="color:' + (col || '#fff') + '"/>' : ''; };
  var wall = '#f1e4c3', st = '#6d5320';
  switch (a[0]) {
    case 'hall': g += '<rect x="8" y="50" width="48" height="5" fill="#cbb98f" stroke="' + st + '"/><rect x="11" y="28" width="42" height="22" fill="' + wall + '" stroke="' + st + '"/>' + [15, 25, 35, 45].map(function (x) { return '<rect x="' + x + '" y="30" width="4" height="20" fill="#fffaf0" stroke="#b9a77a"/>'; }).join('') + '<path d="M6 29L32 11l26 18z" fill="' + c + '" stroke="' + st + '"/>' + emb(26, 16, 12); break;
    case 'barn': g += '<rect x="9" y="28" width="46" height="27" fill="' + wall + '" stroke="' + st + '"/><path d="M5 30l8-14h38l8 14z" fill="' + c + '" stroke="' + st + '"/><path d="M24 55V40a8 8 0 0 1 16 0v15z" fill="#7a5520"/>' + emb(26, 18, 12); break;
    case 'mound': g += '<path d="M6 56c2-20 12-30 26-30s24 10 26 30z" fill="#7d6534" stroke="' + st + '"/><path d="M26 56V46a6 6 0 0 1 12 0v10z" fill="#3a2a10"/><path d="M14 40c6-4 10-4 14-2" stroke="#9c8448" stroke-width="2" fill="none"/>'; break;
    case 'flag': g += '<path d="M8 56l10-16 10 16z" fill="#efe2c0" stroke="' + st + '"/><path d="M36 56l10-16 10 16z" fill="#efe2c0" stroke="' + st + '"/><path d="M32 6v50" stroke="#5a3a1a" stroke-width="3"/><path d="M34 8h20l-5 7 5 7H34z" fill="' + c + '"/>'; break;
    case 'stall': g += '<rect x="12" y="34" width="40" height="21" fill="' + wall + '" stroke="' + st + '"/><path d="M8 34l6-14h36l6 14z" fill="#fff"/>' + [0, 1, 2, 3, 4].map(function (i) { return '<path d="M' + (14 + i * 7.2) + ' 20h3.6l' + (i * 0.4 - 1) + ' 14h-4z" fill="' + c + '"/>'; }).join('') + '<rect x="16" y="42" width="32" height="4" fill="#8c6a2b"/>' + emb(27, 46, 9, c); break;
    case 'mill': g += '<path d="M22 56l4-34h12l4 34z" fill="' + wall + '" stroke="' + st + '"/><path d="M24 22l8-8 8 8z" fill="' + c + '" stroke="' + st + '"/><g stroke="#6b4a24" stroke-width="3"><path d="M32 22L14 6M32 22L50 6M32 22L14 38M32 22L50 38"/></g><circle cx="32" cy="22" r="3" fill="#6b4a24"/>'; break;
    case 'arena': g += '<ellipse cx="32" cy="42" rx="27" ry="14" fill="' + c + '" stroke="' + st + '"/><ellipse cx="32" cy="42" rx="19" ry="8" fill="#e8d6a0"/><path d="M32 22v12" stroke="#5a3a1a" stroke-width="2"/><path d="M33 22h10l-3 3 3 3H33z" fill="#e2a72e"/>'; break;
    case 'trough': g += '<rect x="8" y="40" width="48" height="14" rx="3" fill="#8a5a2b" stroke="' + st + '"/><rect x="11" y="42" width="42" height="6" rx="2" fill="#5fa8d8"/><path d="M12 40V24h40v16" stroke="#6b4a24" stroke-width="3" fill="none"/><path d="M8 26l24-10 24 10z" fill="' + c + '"/>'; break;
    case 'wonder': g += '<rect x="6" y="46" width="52" height="10" fill="#d9b14a" stroke="' + st + '"/><rect x="12" y="36" width="40" height="10" fill="#e2bf5a" stroke="' + st + '"/><rect x="18" y="26" width="28" height="10" fill="#ebcd6c" stroke="' + st + '"/><rect x="24" y="16" width="16" height="10" fill="#f3da80" stroke="' + st + '"/><use href="#e-star" x="26" y="2" width="12" height="12" style="color:#fff3c4"/>'; break;
    case 'wall': g += '<rect x="4" y="30" width="56" height="24" fill="' + c + '" stroke="' + st + '"/>' + [4, 18, 32, 46].map(function (x) { return '<rect x="' + x + '" y="24" width="8" height="8" fill="' + c + '" stroke="' + st + '"/>'; }).join(''); break;
    default: g += '<rect x="13" y="30" width="38" height="25" fill="' + wall + '" stroke="' + st + '"/><path d="M8 32L32 12l24 20z" fill="' + c + '" stroke="' + st + '"/><rect x="28" y="43" width="8" height="12" fill="#6d5320"/><rect x="17" y="36" width="7" height="6" fill="#8fb8d8" stroke="' + st + '"/><rect x="40" y="36" width="7" height="6" fill="#8fb8d8" stroke="' + st + '"/>' + emb(26, 18, 12);
  }
  return '<svg class="' + (cls || 'bart') + '" viewBox="0 0 64 64" aria-hidden="true">' + g + '</svg>';
}

// ---------- views ----------
function badgeCls(v, kind, slot) {
  if (queuedLevels(v, kind, slot)) return 'bq';
  var u = upgradeInfo(v, kind, slot);
  if (!u.cost) return 'bmax';
  return u.ok ? 'bok' : '';
}
function viewFields(v) {
  var plots = v.ft.map(function (t, i) {
    return '<button class="plot t' + t + (queuedLevels(v, 'f', i) ? ' busy' : '') + '" style="left:' + FIELD_POS[i][0] + '%;top:' + FIELD_POS[i][1] + '%" data-act="field" data-i="' + i + '" aria-label="' + FIELD_BASE[t].name + ' level ' + v.f[i] + '" title="' + FIELD_BASE[t].name + ' ' + v.f[i] + '"><svg class="art"><use href="#f-' + RES[t] + '"/></svg><b class="' + badgeCls(v, 'f', i) + '">' + v.f[i] + '</b></button>';
  }).join('');
  return '<div class="grid"><div><div class="board">' + plots + '<button class="center" data-act="tab" data-tab="village"><span><svg viewBox="0 0 64 64"><use href="#m-town"/></svg><span>' + esc(v.name) + '</span></span></button></div>' +
    '<p class="muted boardnote">Click a field to upgrade it. ' + (isCapital(v) ? 'Capital: fields go to level 20.' : 'Fields go to level 10 (20 in a capital with a Palace).') + '</p></div>' +
    '<div>' + questHint() + queueCard(v) + prodCard(v) + troopsCard(v) + movesCard(v, true) + '</div></div>';
}
function goldBtn(act, cost, attrs, label) { return '<button class="small goldb" data-act="' + act + '" ' + (attrs || '') + ' title="Finish right away">' + (label || 'Finish') + ' ' + coin() + (unlimitedGold() ? '' : cost) + '</button>'; }
function coin() { return '<svg class="ic coin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#e2a72e" stroke="#8c6a10" stroke-width="1.5"/><circle cx="12" cy="12" r="5" fill="none" stroke="#8c6a10" stroke-width="1.5"/></svg>'; }
function queueCard(v) {
  var h = '<div class="card"><h2>In progress</h2>';
  var items = [], now = Date.now();
  v.queue.slice().sort(function (a, b) { return a.end - b.end; }).forEach(function (q) {
    var active = q.start <= now;
    items.push('<tr><td>' + esc(q.name) + ' → ' + q.lvl + '</td><td class="n">' + (active ? '' : '<span class="muted">waiting</span> ') + tm(q.end) + '</td><td class="n" style="white-space:nowrap">' + '<button class="small ghost" data-act="cancel" data-q="' + q.id + '">Cancel</button></td></tr>');
  });
  var lanes = {};
  v.train.forEach(function (q) { var end = q.start + q.each * q.n; lanes[q.lane] = 1; items.push('<tr><td>' + (q.n - q.done) + ' ' + esc(UNIT[q.uid].name) + '</td><td class="n">' + tm(end) + '</td><td class="n"></td></tr>'); });
  if (v.researching) items.push('<tr><td>Research: ' + esc(UNIT[v.researching.uid].name) + '</td><td class="n">' + tm(v.researching.end) + '</td><td class="n">' + goldBtn('finr', GOLD_FINISH) + '</td></tr>');
  if (v.smithing) items.push('<tr><td>Smithy: ' + esc(UNIT[v.smithing.uid].name) + ' → ' + v.smithing.lvl + '</td><td class="n">' + tm(v.smithing.end) + '</td><td class="n">' + goldBtn('fins', GOLD_FINISH) + '</td></tr>');
  if (v.celebration) items.push('<tr><td>' + CELEBRATIONS[v.celebration.kind].name + '</td><td class="n">' + tm(v.celebration.end) + '</td><td></td></tr>');
  h += items.length ? '<table>' + items.join('') + '</table>' : '<p class="muted">Nothing is being built. Queue up to ' + maxQueue() + ' constructions' + (S.tribe === 'romans' ? ' (Romans build a field and a building at once)' : '') + '.</p>';
  if (v.queue.length) h += '<div class="row" style="margin-top:8px">' + goldBtn('finall', finishAllCost(v), '', v.queue.length > 1 ? 'Finish all ' + v.queue.length + ' constructions now' : 'Finish construction now') + '</div>';
  return h + msgHtml() + '</div>';
}
function prodCard(v) {
  var pr = production(v), cap = capacity(v);
  var rows = [0, 1, 2, 3].map(function (r) {
    var n = pr.net[r], full = n > 0 ? (cap[r] - v.res[r]) / n * HOUR : null;
    return '<tr><td>' + ic(r) + ' ' + RES_NAME[r] + (bonusOn(r) ? ' <span class="pill gold" style="font-size:11px;padding:0 6px">+25%</span>' : '') + '</td><td class="n num">' + fmt(pr.gross[r]) + '</td><td class="n num">' + (r === 3 ? '−' + fmt(pr.use) : '') + '</td><td class="n num" style="' + (n < 0 ? 'color:var(--red)' : '') + '">' + fmt(n) + '</td><td class="n">' + (full === null ? (n < 0 ? '<span class="err">empty in ' + dur(v.res[r] / -n * HOUR) + '</span>' : '') : full <= 0 ? '<span class="err">full</span>' : 'full in ' + dur(full)) + '</td></tr>';
  }).join('');
  var bon = '<div class="row bonusrow">' + [0, 1, 2, 3].map(function (r) { return '<button class="small' + (bonusOn(r) ? '' : ' ghost') + '"' + (bonusOn(r) ? '' : ' style="color:var(--ink)"') + ' data-act="bonus" data-r="' + r + '" title="+25% ' + RES_NAME[r] + ' production for 24 hours in all villages">' + ic(r) + ' +25% ' + (bonusOn(r) ? tm(S.bonus[r]) + ' · extend ' : '') + coin() + (unlimitedGold() ? '' : GOLD_BONUS) + '</button>'; }).join('') + '</div>';
  return '<div class="card"><h2>Production per hour</h2><div class="scroll"><table><tr><th>Resource</th><th class="n">Output</th><th class="n">Upkeep</th><th class="n">Net</th><th class="n">Storage</th></tr>' + rows + '</table></div>' + bon +
    '<p class="muted" style="margin:8px 0 0">Population ' + fmt(pr.pop) + ', troop upkeep ' + fmt(pr.up) + '. Crannies hide ' + fmt(crannyCap(v)) + ' of each resource.</p></div>';
}
function troopsCard(v) {
  var h = '<div class="card"><h2>Troops here</h2><p>' + unitList(v.units) + '</p>';
  if (heroAt(v.id)) h += '<p>Your hero is here (' + Math.floor(S.hero.health) + '% health).</p>';
  var sup = Object.keys(v.support || {});
  if (sup.length) h += '<p class="muted">Plus reinforcements from ' + sup.map(function (s) { var o = vById(+s); return o ? esc(o.name) : '?'; }).join(', ') + '.</p>';
  return h + '</div>';
}
function moveLabel(m) {
  var t = { attack: 'Attack', raid: 'Raid', scout: 'Scouting', reinforce: 'Reinforcement', settle: 'Settlers', adventure: 'Adventure', 'return': 'Returning', trade: 'Merchants', tradeback: 'Merchants returning' }[m.type] || m.type;
  return t;
}
function movesCard(v, compact) {
  var inc = [], out = [];
  S.moves.forEach(function (m) {
    if (m.owner === 'n' && m.target === v.id) inc.push(m);
    else if (m.owner === 'p' && m.from === v.id) out.push(m);
    else if (m.owner === 'p' && m.type === 'trade' && m.to === v.id) inc.push(m);
    else if (m.owner === 'p' && m.type === 'reinforce' && m.x === v.x && m.y === v.y) inc.push(m);
  });
  inc.sort(function (a, b) { return a.arrive - b.arrive; }); out.sort(function (a, b) { return a.arrive - b.arrive; });
  if (compact && !inc.length && !out.length) return '';
  var row = function (m, dir) {
    var who = m.owner === 'n' ? '<b style="color:var(--red)">Natar ' + (m.type === 'raid' ? 'raid' : 'attack') + '</b>' : moveLabel(m);
    var where = m.type === 'return' || m.type === 'tradeback' ? 'from (' + m.fx + '|' + m.fy + ')' : (dir === 'in' && m.owner === 'n' ? 'from (' + m.fx + '|' + m.fy + ')' : 'to ' + esc(tileLabel(tileAt(m.x, m.y), m.x, m.y)));
    var what = m.units && !(m.owner === 'n') ? unitList(m.units) + (m.hero ? ', hero' : '') : (m.owner === 'n' ? fmt(sumUnits(m.units)) + ' troops' : (m.res ? m.res.map(fmt).join(' / ') : ''));
    if (m.loot) what += ' — carrying ' + fmt(m.loot.reduce(function (a, b) { return a + b; }, 0));
    return '<tr><td>' + who + '<br><small class="muted">' + where + '</small></td><td>' + what + '</td><td class="n">' + tm(m.arrive) + '</td></tr>';
  };
  var h = '<div class="card"><h2>Troop movements</h2>';
  if (inc.length) h += '<h3>Incoming</h3><div class="scroll"><table>' + inc.map(function (m) { return row(m, 'in'); }).join('') + '</table></div>';
  if (out.length) h += '<h3>Outgoing and returning</h3><div class="scroll"><table>' + out.map(function (m) { return row(m, 'out'); }).join('') + '</table></div>';
  if (!inc.length && !out.length) h += '<p class="muted">No troops on the move.</p>';
  return h + '</div>';
}
function viewVillage(v) {
  var slots = '';
  for (var s = 19; s <= 38; s++) {
    var p = SLOT_POS[s - 19], b = v.b[s];
    if (!b) slots += '<button class="slot empty" style="left:' + p[0] + '%;top:' + p[1] + '%" data-act="slot" data-s="' + s + '" aria-label="Empty building site">+</button>';
    else slots += '<button class="slot' + (queuedLevels(v, 'b', s) ? ' busy' : '') + '" style="left:' + p[0] + '%;top:' + p[1] + '%" data-act="slot" data-s="' + s + '" title="' + esc(BUILD[b.id].name) + ' ' + b.lvl + '"><span class="lv ' + badgeCls(v, 'b', s) + '">' + b.lvl + '</span>' + bldArt(b.id) + '<span class="nm">' + shortName(b.id) + '</span></button>';
  }
  var rp = v.ww ? [50, 88] : [50, 50], rb = v.b[39];
  slots += '<button class="slot' + (rb ? '' : ' empty') + (queuedLevels(v, 'b', 39) ? ' busy' : '') + '" style="left:' + rp[0] + '%;top:' + rp[1] + '%" data-act="slot" data-s="39" title="Rally Point">' + (rb ? '<span class="lv">' + rb.lvl + '</span>' + bldArt('rally') + '<span class="nm">Rally Point</span>' : 'Rally Point') + '</button>';
  if (v.ww) { var w = v.b[41]; slots += '<button class="slot big' + (queuedLevels(v, 'b', 41) ? ' busy' : '') + '" style="left:50%;top:50%" data-act="slot" data-s="41"><span class="lv">' + w.lvl + '</span>' + bldArt('wonder') + '<span class="nm">Wonder</span></button>'; }
  var wl = v.b[40];
  slots += '<button class="wallbtn" data-act="slot" data-s="40">' + (wl ? esc(BUILD[wl.id].name) + ' ' + wl.lvl : 'Build a wall') + '</button>';
  var list = Object.keys(v.b).map(function (s) { return v.b[s]; }).filter(function (b) { return b.lvl > 0; }).sort(function (a, b) { return b.lvl - a.lvl; });
  return '<div class="grid"><div><div class="plaza">' + slots + '</div></div><div>' + queueCard(v) +
    '<div class="card"><h2>' + esc(v.name) + '</h2><div class="row"><input id="vname" value="' + esc(v.name) + '" aria-label="Village name" maxlength="30"><button class="small" data-act="rename">Rename</button></div>' +
    '<p class="muted">Coordinates (' + v.x + '|' + v.y + ') · Population ' + fmt(population(v)) + ' · Culture ' + fmt(cpRate(v)) + '/day' + (isCapital(v) ? ' · Capital' : '') + (v.ww ? ' · Wonder village' : '') + '</p>' +
    '<p>' + list.map(function (b) { return esc(BUILD[b.id].name) + ' ' + b.lvl; }).join(' · ') + '</p></div>' + movesCard(v, true) + '</div></div>';
}

// ---------- modals ----------
function npcBtn(v, cost, act, attrs, label) {
  if (!npcCovers(v, cost)) return '';
  return '<button class="small goldb" data-act="' + act + '" ' + attrs + ' title="Swap your resources with the NPC merchant so this is covered, then go ahead">' + coin() + (unlimitedGold() ? '' : GOLD_NPC + ' ') + (label || 'Exchange and build') + '</button>';
}
function upgradeBox(v, kind, slot) {
  var info = upgradeInfo(v, kind, slot);
  if (!info.cost) return '<div class="box"><b>' + esc(info.why) + '</b></div>';
  return '<div class="box"><h3 style="margin-top:0">Upgrade to level ' + info.lvl + '</h3><p>' + costHtml(info.cost, v) + ' &nbsp; <span class="num">' + dur(info.time) + '</span></p>' +
    '<div class="row"><button data-act="up" data-k="' + kind + '" data-s="' + slot + '"' + (info.ok ? '' : ' disabled') + '>Upgrade to level ' + info.lvl + '</button>' + (!info.ok && info.why === 'Not enough resources' ? npcBtn(v, info.cost, 'npcup', 'data-k="' + kind + '" data-s="' + slot + '"') : '') + (info.ok ? '' : '<span class="err">' + esc(info.why) + '</span>') + '</div></div>';
}
function modalField(v, i) {
  var t = v.ft[i], l = v.f[i];
  var mult = production(v).gross[t] / Math.max(1, (function () { var s = 0; for (var k = 0; k < 18; k++) if (v.ft[k] === t) s += FIELD_PROD[v.f[k]]; return s; })());
  return '<h2>' + FIELD_BASE[t].name + ' <span class="muted">level ' + l + '</span></h2><p>Produces ' + ic(t) + ' <b>' + fmt(FIELD_PROD[l] * SPEED) + '/h</b> base' + (l < 20 ? ', ' + fmt(FIELD_PROD[l + 1] * SPEED) + '/h at level ' + (l + 1) : '') + ' (before bonuses).</p>' + upgradeBox(v, 'f', i) + msgHtml();
}
function modalNew(v, slot) {
  var ids;
  if (slot === 39) ids = ['rally']; else if (slot === 40) ids = [tribe().wall];
  else ids = Object.keys(BUILD).filter(function (id) { return !BUILD[id].fixed; });
  var ready = [], later = [];
  ids.forEach(function (id) {
    var d = BUILD[id], miss = reqMet(v, id);
    if (d.tribe && d.tribe !== S.tribe) return;
    if (miss.indexOf('already built') >= 0) return;
    var c = buildCost('b', id, 1), ok = !miss.length && canAfford(v, c) && v.queue.length < maxQueue();
    var card = '<div class="bcard' + (miss.length ? ' locked' : '') + '">' + bldArt(id) + '<div><h3>' + esc(d.name) + '</h3><p class="muted">' + esc(d.desc) + '</p>' +
      (miss.length ? '<p class="req">Needs ' + esc(miss.join(', ')) + '</p>' : '<div class="row">' + costHtml(c, v) + '<span class="num">' + dur(buildTime(v, 'b', id, 1)) + '</span><button class="small" data-act="newb" data-s="' + slot + '" data-id="' + id + '"' + (ok ? '' : ' disabled') + '>Build</button>' + (v.queue.length < maxQueue() ? npcBtn(v, c, 'npcnewb', 'data-s="' + slot + '" data-id="' + id + '"') : '') + '</div>') + '</div></div>';
    (miss.length ? later : ready).push(card);
  });
  return '<h2>Construct a building</h2>' + msgHtml() + (ready.length ? '<h3>Ready to build</h3>' + ready.join('') : '<p class="muted">Nothing new can be built yet. The locked buildings below show what they need.</p>') +
    (later.length ? '<h3>Locked (' + later.length + ')</h3>' + later.join('') : '');
}
function modalBuilding(v, slot) {
  var b = v.b[slot]; if (!b) return modalNew(v, slot);
  var d = BUILD[b.id], h = '<h2>' + esc(d.name) + ' <span class="muted">level ' + b.lvl + '</span></h2><p>' + esc(d.desc) + '</p>' + msgHtml() + upgradeBox(v, 'b', slot);
  switch (b.id) {
    case 'main': h += '<p>Construction time is ' + Math.round(Math.pow(0.964, Math.max(0, b.lvl - 1)) * 100) + '% of normal.</p>'; break;
    case 'warehouse': case 'granary': case 'greatWarehouse': case 'greatGranary': h += '<p>Stores ' + fmt(STORE_CAP[b.lvl] * (b.id.indexOf('great') === 0 ? 3 : 1)) + ' per resource at this level.</p>'; break;
    case 'cranny': h += '<p>Hides ' + fmt(CRANNY_CAP[b.lvl] * (S.tribe === 'gauls' ? 1.5 : 1)) + ' of each resource from raiders.</p>'; break;
    case 'cityWall': case 'earthWall': case 'palisade': h += '<p>Defence bonus: +' + Math.round((Math.pow(d.wallBonus, b.lvl) - 1) * 100) + '%.</p>'; break;
    case 'barracks': case 'stable': case 'workshop': case 'greatBarracks': case 'greatStable': h += trainPanel(v, b.id); break;
    case 'tournament': h += '<p>Trips longer than 20 fields: the part beyond 20 fields is ' + (b.lvl * 10) + '% faster.</p>'; break;
    case 'tradeOffice': h += '<p>Merchants here carry ' + fmt(merchantCap(v)) + ' each.</p>'; break;
    case 'treasury': var ha = heldArtifact(v); h += '<p>' + (b.lvl >= 10 ? 'Your construction plans count.' : 'Reach level 10 so your construction plans count.') + ' Plans held: ' + S.plans + '.</p><div class="box">' + (ha ? '<b>Holds the ' + esc(artName(ha)) + '</b><br>' + esc(artEffectText(ha)) + ' (' + ART_SIZE[ha.size].scope + ')' + (ha.active > Date.now() ? '<br>Wakes in ' + tm(ha.active) : '') : 'Empty. Level 10 can take a small artefact; level 20 a large or unique one. <button class="small" data-act="tab" data-tab="arts">See artefacts</button>') + '</div>'; break;
    case 'stonemason': h += '<p>Catapults and ballistae need ' + (b.lvl * 10) + '% more hits to damage buildings here.</p>'; break;
    case 'brewery': h += '<div class="box"><h3 style="margin-top:0">Mead festival</h3>' + (meadOn() ? '<p class="ok">Running: +' + maxBrewery() + '% attack for all your attacks, ends in ' + tm(S.mead) + '.</p>' : '<p>For ' + Math.round(MEAD.hours / SPEED) + ' hours every attack you launch gets <b>+' + b.lvl + '%</b> attack, counted when the battle happens. While it runs, chiefs lower loyalty only half as much, and catapults can only hit at random.</p><div class="row">' + costHtml(MEAD.cost, v) + '<button class="small" data-act="mead">Hold a mead festival</button></div>') + '</div>'; break;
    case 'trapper': h += '<p>' + Math.min(200, b.lvl * 10) + ' traps catch attackers before each battle.</p>'; break;
    case 'horseTrough': h += '<p>Stable training ' + b.lvl + '% faster.' + (b.lvl >= 10 ? ' Equites Legati eat 1 less crop.' : '') + (b.lvl >= 15 ? ' Equites Imperatoris eat 1 less.' : '') + (b.lvl >= 20 ? ' Equites Caesaris eat 1 less.' : '') + '</p>'; break;
    case 'embassy': h += '<p>Needed for a Palace.</p>'; break;
    case 'residence': case 'palace': h += expansionPanel(v) + trainPanel(v, 'residence'); break;
    case 'academy': h += researchPanel(v); break;
    case 'smithy': h += smithPanel(v); break;
    case 'marketplace': h += marketPanel(v); break;
    case 'townhall': h += celebrationPanel(v); break;
    case 'heroMansion': h += oasisPanel(v); break;
    case 'rally': h += '<p><button data-act="tab" data-tab="rally">Open the rally point</button> <button class="ghost" data-act="tab" data-tab="farm" style="color:var(--ink)">Farm lists</button></p>'; break;
    case 'wonder': h += '<div class="box">Construction plans held: <b>' + S.plans + '</b>. Level cap: <b>' + wwMax() + '</b>. Every 5 levels the Natars send an army against this village; keep it heavily defended.</div>'; break;
  }
  return h;
}
function unitStats(u) { return '<small class="muted">' + sym('sword') + u.a + ' ' + sym('shield') + u.di + '/' + u.dc + ' · speed ' + u.sp * TROOP_SPEED + ' · carry ' + u.cap + '</small>'; }
function trainPanel(v, bid) {
  var great = bid === 'greatBarracks' || bid === 'greatStable', src = bid === 'greatBarracks' ? 'barracks' : bid === 'greatStable' ? 'stable' : bid;
  var units = myUnits().filter(function (u) { return u.b === src; }), suf = great ? '-g' : '';
  var h = '<h3>Train troops' + (great ? ' (3x cost)' : '') + '</h3><div class="scroll"><table>';
  units.forEach(function (u) {
    var why = canTrain(v, u.id, great), max = why ? 0 : maxTrainable(v, u.id, great);
    h += '<tr><td><span class="uport">' + uIcon(u.id, 'ubig') + '</span><b>' + esc(u.name) + '</b> <small>(' + fmt(v.units[u.id] || 0) + ' here)</small><br>' + unitStats(u) + '<br>' + costHtml(u.cost.map(function (c) { return c * (great ? 3 : 1); }), v) + ' <span class="num">' + dur(trainTime(v, u, great)) + '</span></td><td class="n">' +
      (why ? '<small class="muted">' + esc(why) + '</small>' : '<div class="row" style="justify-content:flex-end"><input type="number" min="0" id="tr-' + u.id + suf + '" aria-label="Amount of ' + esc(u.name) + '" placeholder="0"><button class="small ghost" style="color:var(--ink)" data-act="trmax" data-u="' + u.id + '"' + (great ? ' data-g="1"' : '') + ' data-max="' + max + '">max ' + max + '</button><button class="small" data-act="train" data-u="' + u.id + '"' + (great ? ' data-g="1"' : '') + '>Train</button></div>') + '</td></tr>';
  });
  h += '</table></div>';
  var q = v.train.filter(function (x) { return x.lane === bid; });
  if (q.length) h += '<h3>Training</h3><table>' + q.map(function (x) { return '<tr><td>' + (x.n - x.done) + ' ' + esc(UNIT[x.uid].name) + '</td><td class="n">next ' + tm(x.start + (x.done + 1) * x.each) + '</td><td class="n">all ' + tm(x.start + x.each * x.n) + '</td></tr>'; }).join('') + '</table>';
  return h;
}
function expansionPanel(v) {
  var next = CP_NEEDED[S.villages.length + 1];
  return '<div class="box">Expansion slots: <b>' + (slotsTotal(v) - v.slotsUsed) + '</b> free of ' + slotsTotal(v) + ' (used ' + v.slotsUsed + '). Each slot takes 3 settlers or 1 chief.<br>Culture points: <b>' + fmt(S.cp) + '</b>' + (next ? ' — your next village needs <b>' + fmt(next) + '</b>' : '') + ' (' + fmt(totalCpRate()) + ' per day).</div>';
}
function researchPanel(v) {
  var h = '<h3>Research</h3>';
  if (v.researching) h += '<p>Researching <b>' + esc(UNIT[v.researching.uid].name) + '</b>: ' + tm(v.researching.end) + ' ' + goldBtn('finr', GOLD_FINISH) + '</p>';
  h += '<div class="scroll"><table>';
  myUnits().forEach(function (u) {
    if (!u.req) return;
    var st;
    if (researched(v, u.id)) st = '<span class="ok">Researched</span>';
    else if (v.researching && v.researching.uid === u.id) st = tm(v.researching.end);
    else { var miss = reqMissing(v, u.id); st = miss.length ? '<small class="muted">Needs ' + esc(miss.join(', ')) + '</small>' : costHtml(researchCost(u.id), v) + ' <span class="num">' + dur(researchTime(v, u.id)) + '</span> <button class="small" data-act="research" data-u="' + u.id + '"' + (v.researching ? ' disabled' : '') + '>Research</button>' + (v.researching ? '' : ' ' + npcBtn(v, researchCost(u.id), 'npcres', 'data-u="' + u.id + '"', 'Exchange and research')); }
    h += '<tr><td><span class="uport">' + uIcon(u.id, 'ubig') + '</span><b>' + esc(u.name) + '</b><br>' + unitStats(u) + '</td><td>' + st + '</td></tr>';
  });
  return h + '</table></div>';
}
function smithPanel(v) {
  var h = '<h3>Upgrade weapons and armour</h3>';
  if (v.smithing) h += '<p>Upgrading <b>' + esc(UNIT[v.smithing.uid].name) + '</b> to ' + v.smithing.lvl + ': ' + tm(v.smithing.end) + ' ' + goldBtn('fins', GOLD_FINISH) + '</p>';
  h += '<div class="scroll"><table>';
  myUnits().forEach(function (u) {
    if (u.k === 'settler' || u.k === 'chief' || !researched(v, u.id)) return;
    var l = v.smith[u.id] || 0, c = smithCost(u.id, l);
    h += '<tr><td><b>' + esc(u.name) + '</b> level ' + l + ' <small class="muted">(+' + Math.round((Math.pow(1.015, l) - 1) * 100) + '%)</small></td><td>' + (l >= bLevel(v, 'smithy') ? '<small class="muted">Raise the smithy to go higher</small>' : costHtml(c, v) + ' <span class="num">' + dur(smithTime(v, u.id, l)) + '</span> <button class="small" data-act="smith" data-u="' + u.id + '"' + (v.smithing ? ' disabled' : '') + '>Upgrade</button>' + (v.smithing ? '' : ' ' + npcBtn(v, c, 'npcsmith', 'data-u="' + u.id + '"', 'Exchange and upgrade'))) + '</td></tr>';
  });
  return h + '</table></div>';
}
function marketPanel(v) {
  var others = S.villages.filter(function (o) { return o !== v; });
  var free = merchantsTotal(v) - merchantsBusy(v);
  var h = '<h3>Send resources</h3><p>Merchants: <b>' + free + '</b> free of ' + merchantsTotal(v) + ', each carries ' + fmt(merchantCap(v)) + '.</p>';
  if (others.length) {
    h += '<div class="row"><select id="mk-to" aria-label="Target village">' + others.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name) + ' (' + o.x + '|' + o.y + ')</option>'; }).join('') + '</select></div><div class="row" style="margin-top:6px">' +
      [0, 1, 2, 3].map(function (r) { return '<label class="row" style="gap:4px">' + ic(r) + '<input type="number" min="0" id="mk-' + r + '" aria-label="' + RES_NAME[r] + '"></label>'; }).join('') + '<button data-act="market">Send</button></div>';
  } else h += '<p class="muted">Found or conquer a second village to trade between villages.</p>';
  var total = v.res.reduce(function (a, b) { return a + Math.floor(b); }, 0);
  h += '<h3>NPC trader</h3><p class="muted">Redistribute everything in this village at a 1:1 rate. Total: <b class="num">' + fmt(total) + '</b>. Remaining to place: <b id="npc-left" class="num">0</b></p><div class="row">' +
    [0, 1, 2, 3].map(function (r) { return '<label class="row" style="gap:4px">' + ic(r) + '<input type="number" min="0" class="npc" id="npc-' + r + '" value="' + Math.floor(v.res[r]) + '" aria-label="' + RES_NAME[r] + '"></label>'; }).join('') +
    '</div><div class="row" style="margin-top:6px"><button class="ghost" style="color:var(--ink)" data-act="npceven">Split evenly</button><button data-act="npc">Trade ' + coin() + (unlimitedGold() ? '' : GOLD_NPC) + '</button></div>';
  return h;
}
function celebrationPanel(v) {
  var h = '<h3>Celebrations</h3>';
  if (v.celebration) h += '<p>' + CELEBRATIONS[v.celebration.kind].name + ' running: ' + tm(v.celebration.end) + '</p>';
  for (var k in CELEBRATIONS) {
    var c = CELEBRATIONS[k];
    h += '<div class="box"><b>' + c.name + '</b> — +' + fmt(c.cp) + ' culture points (needs Town Hall ' + c.th + ')<br>' + costHtml(c.cost, v) + ' <span class="num">' + dur(c.hours * HOUR / SPEED * Math.pow(0.964, bLevel(v, 'townhall') - 1)) + '</span> <button class="small" data-act="celebrate" data-k="' + k + '"' + (v.celebration || bLevel(v, 'townhall') < c.th ? ' disabled' : '') + '>Hold</button></div>';
  }
  return h;
}
function oasisPanel(v) {
  var own = [], near = [];
  for (var k in S.tiles) {
    var t = S.tiles[k]; if (t.t !== 'oasis') continue;
    var p = k.split(','), x = +p[0], y = +p[1];
    if (t.owner === v.id) own.push('<tr><td>(' + x + '|' + y + ')</td><td>' + OASIS_TYPES[t.ot].name + '</td><td class="n"><button class="small ghost" style="color:var(--ink)" data-act="release" data-x="' + x + '" data-y="' + y + '">Release</button></td></tr>');
    else if (!t.owner && Math.abs(x - v.x) <= 3 && Math.abs(y - v.y) <= 3) near.push('<tr><td>(' + x + '|' + y + ')</td><td>' + OASIS_TYPES[t.ot].name + '</td><td>' + fmt(sumUnits(t.an)) + ' animals</td><td class="n"><button class="small" data-act="goto" data-x="' + x + '" data-y="' + y + '">Map</button></td></tr>');
  }
  return '<h3>Oases</h3><p>Slots: <b>' + oasesOwned(v) + '</b> used of ' + oasisSlots(v) + ' (levels 10, 15, 20). To annex, clear the animals, then win a normal attack that includes your hero.</p>' +
    (own.length ? '<table>' + own.join('') + '</table>' : '') + (near.length ? '<h3>Within reach (3 fields)</h3><div class="scroll"><table>' + near.join('') + '</table></div>' : '<p class="muted">No free oases within 3 fields.</p>');
}
function renderModal() {
  var box = $('modal');
  if (!UI.modal) { box.innerHTML = ''; return; }
  var v = cur(), m = UI.modal, body;
  if (m.kind === 'field') body = modalField(v, m.i);
  else if (m.kind === 'slot') body = v.b[m.s] ? modalBuilding(v, m.s) : modalNew(v, m.s);
  else if (m.kind === 'sim') body = modalSim();
  else if (m.kind === 'confirm') body = '<h2>' + esc(m.title) + '</h2><p>' + esc(m.text) + '</p><div class="row"><button class="red" data-act="' + m.act + '">' + esc(m.yes) + '</button><button class="ghost" style="color:var(--ink)" data-act="close">Cancel</button></div>';
  var scroll = box.querySelector('.modalwrap') ? box.querySelector('.modalwrap').scrollTop : 0;
  box.innerHTML = '<div class="modalwrap" data-act="backdrop"><div class="modal" role="dialog" aria-modal="true"><button class="x" data-act="close" aria-label="Close">×</button>' + body + '</div></div>';
  box.querySelector('.modalwrap').scrollTop = scroll;
}

// ---------- map ----------
function farmTargets() { var s = {}; S.farmLists.forEach(function (f) { f.entries.forEach(function (e) { s[key(e.x, e.y)] = 1; }); }); return s; }
function tileKind(t, x, y) {
  if (!t) { var d = valleyDist(x, y); return d[3] === 15 ? 'c15' : d[3] === 9 ? 'c9' : 'valley'; }
  return t.t;
}
var MAP_COLORS = { valley: '#7d9f52', c15: '#d8b84a', c9: '#c4ac5c', oasis: '#2f7a3d', village: '#3f8fe0', inactive: '#8a8676', natar: '#8b2a35', ww: '#e2a72e', plan: '#9a5ad0', art: '#5a48b0' };
function tileTitle(t, x, y, v) {
  var d = dist(v.x, v.y, x, y).toFixed(1) + ' fields', k = tileKind(t, x, y);
  if (k === 'valley' || k === 'c15' || k === 'c9') return 'Valley (' + x + '|' + y + ') ' + valleyDist(x, y).join('-') + ' · ' + d;
  if (k === 'oasis') return tileLabel(t, x, y) + ' · ' + OASIS_TYPES[t.ot].name + (t.owner ? '' : ' · ' + sumUnits(t.an) + ' animals') + ' · ' + d;
  if (k === 'inactive') return tileLabel(t, x, y) + ' · pop ' + t.pop + ' · ' + d;
  return tileLabel(t, x, y) + ' · ' + d;
}
function decoFor(x, y) {
  var r = hash2(S.seed + 5, x, y);
  if (r < 0.16) return '<i class="dc tr"></i><i class="dc tr b"></i>';
  if (r < 0.24) return '<i class="dc rk"></i>';
  if (r < 0.30) return '<i class="dc fl"></i>';
  if (r < 0.33) return '<i class="dc pd"></i>';
  return '';
}
function viewMap(v) {
  if (UI.mx === null) { UI.mx = v.x; UI.my = v.y; }
  var N = UI.mz || 11, half = Math.floor(N / 2), ft = farmTargets(), adv = {}, filt = UI.mf || 'all';
  S.adventures.forEach(function (a) { adv[key(a.x, a.y)] = a; });
  var x0 = UI.mx - half, y1 = UI.my + half;
  var cells = '', small = N >= 15;
  for (var y = y1; y > y1 - N; y--) for (var x = x0; x < x0 + N; x++) {
    if (!inMap(x, y)) { cells += '<div class="tile edge"></div>'; continue; }
    var t = tileAt(x, y), k = tileKind(t, x, y), cls = 'tile k-' + k, g = '';
    if (k === 'valley' || k === 'c15' || k === 'c9') { if ((x * 7 + y * 13) % 3 === 0) cls += ' g2'; if (!small) g = decoFor(x, y); if (k !== 'valley') g += '<span class="cl">' + (k === 'c15' ? '15' : '9') + '</span>'; }
    else if (k === 'oasis') { cls += t.owner ? ' mine' : ''; g = ART.oasis(t.ot, sumUnits(t.an), !!t.owner) + (!t.owner && sumUnits(t.an) ? '<svg class="paw"><use href="#i-paw"/></svg>' : '') + (N <= 11 ? ART.oasisBadge(t.ot) : ''); }
    else if (k === 'village') { cls += t.vid === v.id ? ' cur' : ''; var tv = vById(t.vid); g = ART.village(tv ? population(tv) : 50, 'mine') + (!small && tv ? '<span class="tag">' + esc(tv.name) + '</span>' : ''); }
    else if (k === 'inactive') { g = ART.village(t.pop, 'ruin') + (!small ? '<span class="pop">' + t.pop + '</span>' : ''); }
    else if (k === 'natar') g = '<svg class="full" viewBox="0 0 64 64"><use href="#m-fort"/></svg>';
    else if (k === 'ww') g = '<svg class="full" viewBox="0 0 64 64"><use href="#m-wonder"/></svg>';
    else if (k === 'plan') g = '<svg class="full" viewBox="0 0 64 64"><use href="#m-fort"/></svg><svg class="paw" style="color:#efe1ff"><use href="#i-scroll"/></svg>';
    else if (k === 'art') { cls += t.aid ? '' : ' looted'; g = '<svg class="full" viewBox="0 0 64 64"><use href="#m-gem"/></svg>'; }
    if (filt !== 'all') {
      var keep = filt === 'oasis' ? k === 'oasis' && !t.owner : filt === 'farm' ? k === 'inactive' || (k === 'oasis' && !t.owner) : filt === 'crop' ? k === 'c15' || k === 'c9' : filt === 'natar' ? ['natar', 'ww', 'plan', 'art'].indexOf(k) >= 0 : filt === 'mine' ? k === 'village' || (k === 'oasis' && t.owner) : true;
      if (!keep && k !== 'village') cls += ' dim';
    }
    if (UI.sel && UI.sel.x === x && UI.sel.y === y) cls += ' sel';
    var a = adv[key(x, y)];
    cells += '<button class="' + cls + '" data-act="tile" data-x="' + x + '" data-y="' + y + '" title="' + esc(tileTitle(t, x, y, v)) + '">' + g + (a ? '<i class="adv' + (a.hard ? ' hard' : '') + '"></i>' : '') + (ft[key(x, y)] ? '<i class="tgt"></i>' : '') + '</button>';
  }
  // troop movement lines
  var lines = '', cw = 100 / N;
  var pos = function (x, y) { return [(x - x0 + 0.5) * cw, (y1 - y + 0.5) * cw]; };
  S.moves.forEach(function (m) {
    if (m.type === 'tradeback') return;
    var a = pos(m.fx, m.fy), b = pos(m.x, m.y), f = Math.max(0, Math.min(1, (Date.now() - m.start) / Math.max(1, m.arrive - m.start)));
    var col = m.owner === 'n' ? '#ff5a4a' : m.type === 'return' ? '#7fe07f' : m.type === 'trade' ? '#7fc8ff' : m.type === 'adventure' ? '#ffd36b' : m.type === 'reinforce' ? '#7fc8ff' : '#ffb020';
    var px = a[0] + (b[0] - a[0]) * f, py = a[1] + (b[1] - a[1]) * f;
    lines += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + col + '" stroke-width="0.5" stroke-dasharray="1.4 1" vector-effect="none" opacity=".9"/><circle cx="' + px + '" cy="' + py + '" r="' + Math.max(0.8, cw * 0.12) + '" fill="' + col + '" stroke="#000" stroke-width=".25"/>';
  });
  var colsLbl = '', rowsLbl = '';
  for (var cx = x0; cx < x0 + N; cx++) colsLbl += '<span>' + (inMap(cx, 0) ? cx : '') + '</span>';
  for (var ry = y1; ry > y1 - N; ry--) rowsLbl += '<span>' + (inMap(0, ry) ? ry : '') + '</span>';
  var zoomBtns = [7, 11, 15, 21, 31, 51].map(function (z) { return '<button class="small' + (N === z ? '' : ' ghost') + '" data-act="zoom" data-z="' + z + '">' + z + '×' + z + '</button>'; }).join('');
  var filters = [['all', 'Everything'], ['farm', 'Farm targets'], ['oasis', 'Wild oases'], ['crop', 'Croppers'], ['natar', 'Natars'], ['mine', 'My villages']].map(function (f) { return '<button class="small' + (filt === f[0] ? '' : ' ghost') + '" data-act="mfilt" data-f="' + f[0] + '">' + f[1] + '</button>'; }).join('');
  var nav = '<div class="mapbar"><div class="row">' + zoomBtns + '</div><div class="row"><button class="small" data-act="pan" data-dx="-' + half + '" data-dy="0" aria-label="West">◀</button><button class="small" data-act="pan" data-dx="0" data-dy="' + half + '" aria-label="North">▲</button><button class="small" data-act="pan" data-dx="0" data-dy="-' + half + '" aria-label="South">▼</button><button class="small" data-act="pan" data-dx="' + half + '" data-dy="0" aria-label="East">▶</button>' +
    '<input type="number" id="gx" value="' + UI.mx + '" aria-label="x" style="width:4.5em"><input type="number" id="gy" value="' + UI.my + '" aria-label="y" style="width:4.5em"><button class="small" data-act="jump">Go</button><button class="small ghost" data-act="home">Home</button></div><div class="row">' + filters + '</div></div>';
  var legend = '<div class="legend"><span><i style="background:#3f8fe0"></i>Your villages</span><span><i style="background:#2f7a3d"></i>Oasis (paw = animals)</span><span><i style="background:#8a8676"></i>Abandoned (number = pop)</span><span><i style="background:#8b2a35"></i>Natars</span><span><i style="background:#d8b84a"></i>15-crop</span><span><i style="background:#c4ac5c"></i>9-crop</span><span><i style="background:var(--gold);border-radius:50%"></i>Adventure</span><span><i style="background:var(--red)"></i>In a farm list</span>' + (S.artReleased ? '<span><i style="background:#5a48b0"></i>Artefact</span>' : '') + (S.endgame ? '<span><i style="background:#e2a72e"></i>Wonder site</span><span><i style="background:#9a5ad0"></i>Plan fortress</span>' : '') + '<span><i style="background:#ffb020;height:3px"></i>Troops out</span><span><i style="background:#7fe07f;height:3px"></i>Returning</span><span><i style="background:#ff5a4a;height:3px"></i>Natar attack</span></div>';
  var board = '<div class="mapwrap"><div class="rul top" style="grid-template-columns:repeat(' + N + ',minmax(0,1fr))">' + colsLbl + '</div><div class="rul left" style="grid-template-rows:repeat(' + N + ',minmax(0,1fr))">' + rowsLbl + '</div>' +
    '<div class="map z' + N + '" id="mapgrid" style="grid-template-columns:repeat(' + N + ',minmax(0,1fr))">' + cells + '<svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none">' + lines + '</svg></div></div>';
  return '<div class="grid mapgridL"><div class="card mapcard">' + nav + board + '<p class="muted maphelp"><small>Drag the map or use the arrow keys to move. Hover a tile for details, click it for actions.</small></p>' + legend + '</div><div>' + tileCard(v) + miniMap(v, x0, y1, N) + '</div></div>';
}
function miniMap(v, x0, y1, N) {
  return '<div class="card mini"><div class="row" style="justify-content:space-between"><h3 style="margin:0">World</h3><small class="muted">click to jump</small></div><canvas id="minimap" width="246" height="246" data-x0="' + x0 + '" data-y1="' + y1 + '" data-n="' + N + '" aria-label="Minimap of the whole world"></canvas></div>';
}
function drawMini() {
  var c = $('minimap'); if (!c || !S) return;
  var g = c.getContext('2d'), size = 2 * MAP_R + 1, px = c.width / size, v = cur();
  g.fillStyle = '#5f7f40'; g.fillRect(0, 0, c.width, c.height);
  for (var x = -MAP_R; x <= MAP_R; x++) for (var y = -MAP_R; y <= MAP_R; y++) {
    var t = tileAt(x, y), k = tileKind(t, x, y);
    if (k === 'valley') continue;
    g.fillStyle = k === 'oasis' && t.owner ? '#3f8fe0' : MAP_COLORS[k];
    var big = k === 'village' || k === 'natar' || k === 'ww' || k === 'art' || k === 'plan';
    g.fillRect((x + MAP_R) * px - (big ? 1 : 0), (MAP_R - y) * px - (big ? 1 : 0), px + (big ? 2 : 0), px + (big ? 2 : 0));
  }
  S.adventures.forEach(function (a) { g.fillStyle = '#ffd36b'; g.beginPath(); g.arc((a.x + MAP_R + 0.5) * px, (MAP_R - a.y + 0.5) * px, px * 0.5, 0, 7); g.fill(); });
  var x0 = +c.dataset.x0, y1 = +c.dataset.y1, n = +c.dataset.n;
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect((x0 + MAP_R) * px, (MAP_R - y1) * px, n * px, n * px);
  g.strokeStyle = '#ffd36b'; g.lineWidth = 1.5; g.beginPath(); g.arc((v.x + MAP_R + 0.5) * px, (MAP_R - v.y + 0.5) * px, px * 2.2, 0, 7); g.stroke();
}
function nearestCroppers(v, type) {
  var list = [];
  for (var x = -MAP_R; x <= MAP_R; x++) for (var y = -MAP_R; y <= MAP_R; y++) {
    if (tileAt(x, y)) continue;
    var d = valleyDist(x, y), t = d.join('-');
    if (type ? t !== type : d[3] < 9) continue;
    // free crop oases inside the 7x7 square (3 fields each way) that a hero mansion can annex: best 3 count
    var oas = [];
    for (var ox = -3; ox <= 3; ox++) for (var oy = -3; oy <= 3; oy++) {
      var tt = tileAt(x + ox, y + oy);
      if (tt && tt.t === 'oasis' && !tt.owner) OASIS_TYPES[tt.ot].bonus.forEach(function (b) { if (b[0] === 3) oas.push(b[1]); });
    }
    oas.sort(function (a, b) { return b - a; }); oas = oas.slice(0, 3);
    var tot = oas.reduce(function (a, b) { return a + b; }, 0);
    if (tot < (UI.vmin || 0)) continue;
    list.push({ x: x, y: y, c: d[3], t: t, d: dist(v.x, v.y, x, y), oas: oas, tot: tot });
  }
  var byBest = UI.vsort !== 'near', cmp = function (a, b) { return byBest ? (b.tot - a.tot || b.c - a.c || a.d - b.d) : a.d - b.d; };
  if (type) return list.sort(cmp).slice(0, 15);
  if (byBest) return list.sort(cmp).slice(0, 15);
  var c15 = list.filter(function (a) { return a.c === 15; }).sort(cmp).slice(0, 8), c9 = list.filter(function (a) { return a.c === 9; }).sort(cmp).slice(0, 7);
  return c15.concat(c9);
}
function oasCell(c) {
  if (!c.oas.length) return '<small class="muted">no crop oasis</small>';
  var cnt = {}; c.oas.forEach(function (p) { cnt[p] = (cnt[p] || 0) + 1; });
  var parts = Object.keys(cnt).sort(function (a, b) { return b - a; }).map(function (p) { return (cnt[p] > 1 ? cnt[p] + '×' : '') + p + '%'; });
  var cls = c.tot >= 150 ? 'ok' : c.tot >= 100 ? 'warnc' : '';
  return '<b class="num ' + cls + '">+' + c.tot + '%</b> <small class="muted">' + parts.join(' + ') + '</small>';
}
function cropOases(x, y) {
  // free crop oases a Hero's Mansion could annex from (x|y): within 3 fields, best 3 count
  var oas = [];
  for (var ox = -3; ox <= 3; ox++) for (var oy = -3; oy <= 3; oy++) {
    var tt = tileAt(x + ox, y + oy);
    if (tt && tt.t === 'oasis' && !tt.owner) OASIS_TYPES[tt.ot].bonus.forEach(function (b) { if (b[0] === 3) oas.push(b[1]); });
  }
  oas.sort(function (a, b) { return b - a; }); oas = oas.slice(0, 3);
  return { oas: oas, tot: oas.reduce(function (a, b) { return a + b; }, 0) };
}
function findCroppers(o) {
  var out = [];
  for (var x = -MAP_R; x <= MAP_R; x++) for (var y = -MAP_R; y <= MAP_R; y++) {
    if (o.quad === 'nw' && !(x < 0 && y > 0) || o.quad === 'ne' && !(x > 0 && y > 0) || o.quad === 'sw' && !(x < 0 && y < 0) || o.quad === 'se' && !(x > 0 && y < 0)) continue;
    var t = tileAt(x, y);
    if (t && (o.unocc || !/^(inactive|natar)$/.test(t.t))) continue;
    var c = valleyDist(x, y)[3];
    if (!(c === 15 && o.type !== '9' || c === 9 && o.type !== '15')) continue;
    var co = cropOases(x, y);
    if (co.tot < o.min) continue;
    out.push({ x: x, y: y, c: c, t: valleyDist(x, y).join('-'), d: dist(o.x, o.y, x, y), oas: co.oas, tot: co.tot, occ: t ? (t.t === 'natar' ? 'Natars' : 'abandoned village') : '' });
  }
  return out.sort(function (a, b) { return a.d - b.d; }).slice(0, 60);
}
function tileCard(v) {
  if (!UI.sel) {
    var o = UI.cf || (UI.cf = { x: v.x, y: v.y, type: 'both', quad: 'all', min: 0, unocc: true });
    var radio = function (name, val, label, cur) { return '<label class="row" style="gap:4px"><input type="radio" name="' + name + '" value="' + val + '" data-chg="cf" data-f="' + name + '"' + (cur === val ? ' checked' : '') + ' style="min-height:0;width:18px;height:18px">' + label + '</label>'; };
    var h = '<div class="card cfcard"><h2>9/15 cropper finder</h2><div class="box cfbox">' +
      '<div class="row"><span class="cfl">Start position:</span><label>X: <input type="number" id="cfx" value="' + o.x + '" style="width:5.5em"></label><label>Y: <input type="number" id="cfy" value="' + o.y + '" style="width:5.5em"></label></div>' +
      '<div class="row"><span class="cfl">Type:</span>' + radio('type', '15', '15 cropper', o.type) + radio('type', '9', '9 cropper', o.type) + radio('type', 'both', 'both', o.type) + '</div>' +
      '<div class="row" style="align-items:flex-start"><span class="cfl">Quadrant:</span><div class="cfq">' + radio('quad', 'nw', 'North West', o.quad) + radio('quad', 'ne', 'North East', o.quad) + radio('quad', 'sw', 'South West', o.quad) + radio('quad', 'se', 'South East', o.quad) + radio('quad', 'all', 'all', o.quad) + '</div></div>' +
      '<div class="row"><span class="cfl">Oasis crop bonus (at least):</span><select data-chg="cf" data-f="min">' + [0, 25, 50, 75, 100, 125, 150].map(function (m) { return '<option value="' + m + '"' + (o.min === m ? ' selected' : '') + '>' + (m ? '+' + m + '%' : 'any') + '</option>'; }).join('') + '</select></div>' +
      '<label class="row" style="gap:6px"><input type="checkbox" data-chg="cf" data-f="unocc"' + (o.unocc ? ' checked' : '') + ' style="min-height:0;width:18px;height:18px"> only show unoccupied</label></div>' +
      '<button data-act="cfsearch">Search</button> <small class="muted">The oasis bonus counts only free crop oases within 3 fields, the ones a Hero\'s Mansion can annex (best 3, the level-20 limit).</small>';
    if (UI.cfres) {
      h += UI.cfres.length ? '<div class="scroll" style="margin-top:10px"><table><tr><th class="n">Dist.</th><th>Valley</th><th>Oasis crop bonus</th><th></th></tr>' + UI.cfres.map(function (c) {
        return '<tr><td class="n num">' + c.d.toFixed(1) + '</td><td><b class="num">(' + c.x + '|' + c.y + ')</b><br><small class="muted">' + c.c + 'c · ' + c.t + (c.occ ? ' · ' + c.occ : '') + '</small></td><td>' + oasCell(c) + '</td><td class="n"><button class="small ghost" style="color:var(--ink)" data-act="goto" data-x="' + c.x + '" data-y="' + c.y + '">Show</button></td></tr>';
      }).join('') + '</table></div>' + (UI.cfres.length >= 60 ? '<p class="muted"><small>Showing the nearest 60.</small></p>' : '') : '<p class="muted" style="margin-top:10px">No croppers match. Try a lower oasis bonus or another quadrant.</p>';
    }
    return h + '</div>';
  }
  var x = UI.sel.x, y = UI.sel.y, t = tileAt(x, y), d = dist(v.x, v.y, x, y);
  var h = '<div class="card"><h2>' + esc(tileLabel(t, x, y)) + '</h2><p class="muted">' + d.toFixed(1) + ' fields from ' + esc(v.name) + '</p>';
  if (d > 0) {
    var tus = myUnits().filter(function (u) { return u.k === 'inf' || u.k === 'cav' || u.k === 'scout'; }), sp = {};
    tus.forEach(function (u) { sp[u.sp] = sp[u.sp] || u.name; });
    var ts = Object.keys(sp).map(Number).sort(function (a, b) { return b - a; }).slice(0, 3);
    h += '<p class="trav">' + ts.map(function (q) { return '<span><small class="muted">' + esc(sp[q]) + '</small><b class="num">' + dur(travelMs(v.x, v.y, x, y, q * artVal('boots', v), bLevel(v, 'tournament'))) + '</b></span>'; }).join('') + (S.hero.alive ? '<span><small class="muted">Hero</small><b class="num">' + dur(travelMs(v.x, v.y, x, y, heroSpeed(), bLevel(v, 'tournament'))) + '</b></span>' : '') + '</p>';
  }
  if (t && (t.t === 'oasis' && !t.owner || t.t === 'inactive' || t.t === 'natar' || t.t === 'art' || t.t === 'plan' || t.t === 'ww')) {
    var puu = plannerUnit(v, UI.opu);
    h += '<div class="box"><small class="muted">To raid with ' + esc(UNIT[puu].name) + '</small><br>' + planCell(v, x, y, puu) + (t.lastRaid ? '<br><small class="muted">Last raided ' + ago(t.lastRaid) + '</small>' : '') + '</div>';
  }
  var acts = function (list) { return '<div class="row">' + list.map(function (a) { return '<button class="small" data-act="prep" data-type="' + a[0] + '" data-x="' + x + '" data-y="' + y + '">' + a[1] + '</button>'; }).join('') + '</div>'; };
  var farmBtn = '<div class="row" style="margin-top:8px"><button class="small ghost" style="color:var(--ink)" data-act="addfarm" data-x="' + x + '" data-y="' + y + '">Add to farm list</button></div>';
  var adv = S.adventures.find(function (a) { return a.x === x && a.y === y; });
  if (adv) h += '<div class="box">An ' + (adv.hard ? '<b>hard</b> ' : '') + 'adventure awaits here. ' + tm(adv.expires) + ' left. <button class="small" data-act="adv" data-id="' + adv.id + '">Send hero</button></div>';
  if (!t) {
    var dd = valleyDist(x, y);
    h += '<p>Empty valley: ' + dd.map(function (n, r) { return ic(r) + n; }).join(' ') + '</p>' + acts([['settle', 'Settle here']]);
  } else if (t.t === 'oasis') {
    h += '<div class="oasishead"><div class="oart">' + ART.oasis(t.ot, sumUnits(t.an), !!t.owner) + '</div><div><b>' + OASIS_TYPES[t.ot].name + '</b><br>' + ART.oasisBadge(t.ot) + '<br><small class="muted">Annexed with your hero, this bonus applies to the village that owns it.</small>' + (t.owner ? '<br>Annexed by ' + esc((vById(t.owner) || {}).name) : '') + '</div></div>';
    if (!t.owner) h += '<h3>Animals</h3>' + animalPower(t.an) + acts([['raid', 'Raid'], ['attack', 'Attack'], ['scout', 'Scout']]) + '<div class="row" style="margin-top:8px"><button class="small goldb" data-act="simopen" data-x="' + x + '" data-y="' + y + '">Simulate the fight</button></div>' + farmBtn;
  } else if (t.t === 'village') {
    var tv = vById(t.vid);
    h += '<p>Your village, population ' + fmt(population(tv)) + '.</p><div class="row"><button class="small" data-act="switch" data-vid="' + tv.id + '">Open village</button>' + (tv !== v ? '<button class="small" data-act="prep" data-type="reinforce" data-x="' + x + '" data-y="' + y + '">Reinforce</button>' : '') + '</div>';
  } else {
    var desc = { inactive: 'Abandoned ' + (TRIBES[t.tribe] ? TRIBES[t.tribe].name + ' ' : '') + 'village, population ' + fmt(t.pop) + '. Its fields still produce, so its stores refill. Scout it to see defenders.', natar: 'A Natar stronghold. Well defended and rich. The Natars stay quiet until the endgame.', ww: 'A Natar Wonder of the World site. Conquer it with a chief to build the Wonder.', plan: t.plan ? 'This fortress guards a construction plan. Win a normal attack with your hero alive to take it.' : 'The plan here has been taken.', art: '' }[t.t];
    if (t.t === 'art') { var ar = S.artifacts.find(function (a) { return a.id === t.aid; }); desc = ar ? 'This Natar treasury holds the ' + artName(ar) + ': ' + artEffectText(ar) + ' (' + ART_SIZE[ar.size].scope + '). Win a normal attack with your hero alive, sent from a village with an empty Treasury at level ' + ART_SIZE[ar.size].treasury + '.' + (function () { var b = artCaptureBlock(v, ar); return b ? ' Right now ' + b + '.' : ' ' + v.name + ' can take it.'; })() : 'The artefact here has been taken. Its defenders and stores remain.'; }
    h += '<p>' + esc(desc) + '</p>' + (t.loyalty != null && t.loyalty < 100 ? '<p>Loyalty ' + Math.round(t.loyalty) + '</p>' : '') + acts([['raid', 'Raid'], ['attack', 'Attack'], ['scout', 'Scout']]) + '<div class="row" style="margin-top:8px"><button class="small goldb" data-act="simopen" data-x="' + x + '" data-y="' + y + '">Simulate the fight</button></div>' + (t.t === 'inactive' || t.t === 'natar' ? farmBtn : '');
  }
  return h + msgHtml() + '</div>';
}

// ---------- rally point ----------
function viewRally(v) {
  var f = UI.send;
  var hasRally = bLevel(v, 'rally') > 0;
  var units = myUnits();
  var types = [['raid', 'Raid'], ['attack', 'Normal attack'], ['scout', 'Scout'], ['reinforce', 'Reinforce'], ['settle', 'Settle']];
  var form = '<div class="card"><h2>Send troops</h2>' + (hasRally ? '' : '<p class="err">Build a Rally Point in the village first.</p>') +
    '<div class="row"><label>x <input type="number" id="sx" class="sf" value="' + esc(f.x) + '" style="width:5em"></label><label>y <input type="number" id="sy" class="sf" value="' + esc(f.y) + '" style="width:5em"></label>' +
    '<select id="stype" class="sf" aria-label="Mission">' + types.map(function (t) { return '<option value="' + t[0] + '"' + (f.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></div>' +
    '<div class="scroll" style="margin-top:8px"><table>' + units.filter(function (u) { return researched(v, u.id) || v.units[u.id] >= 1 || u.k === 'settler'; }).map(function (u) {
      var have = Math.floor(v.units[u.id] || 0);
      return '<tr><td>' + uIcon(u.id) + ' ' + esc(u.name) + '</td><td class="n"><button class="small ghost" style="color:var(--ink)" data-act="sall" data-u="' + u.id + '">' + fmt(have) + '</button></td><td class="n"><input type="number" min="0" class="sf su" data-u="' + u.id + '" value="' + (f.u[u.id] || '') + '" aria-label="' + esc(u.name) + ' to send"></td></tr>';
    }).join('') + '</table></div>';
  if (heroAt(v.id)) form += '<label class="row" style="margin-top:8px"><input type="checkbox" id="shero" class="sf"' + (f.hero ? ' checked' : '') + ' style="min-height:0;width:20px;height:20px"> Send the hero (' + Math.floor(S.hero.health) + '% health)</label>' + (S.hero.items.cage ? '<label class="row">Cages to use (catch oasis animals instead of fighting) <input type="number" min="0" max="' + S.hero.items.cage + '" id="scages" class="sf" value="' + (f.cages || '') + '"></label>' : '');
  form += '<p id="spreview" class="muted">' + sendPreview(v) + '</p><div class="row"><button data-act="send"' + (hasRally ? '' : ' disabled') + '>Send</button><button class="small goldb" data-act="simrally">Simulate first</button>' + msgHtml() + '</div></div>';
  var sup = '';
  var mine = Object.keys(v.support || {});
  if (mine.length) sup += '<h3>Reinforcements in this village</h3><table>' + mine.map(function (s) { var o = vById(+s); return '<tr><td>From ' + esc(o ? o.name : '?') + '</td><td>' + unitList(v.support[s]) + '</td><td class="n"><button class="small ghost" style="color:var(--ink)" data-act="recall" data-host="' + v.id + '" data-from="' + s + '">Send back</button></td></tr>'; }).join('') + '</table>';
  var away = S.villages.filter(function (o) { return o.support && o.support[v.id]; });
  if (away.length) sup += '<h3>This village\'s troops elsewhere</h3><table>' + away.map(function (o) { return '<tr><td>In ' + esc(o.name) + '</td><td>' + unitList(o.support[v.id]) + '</td><td class="n"><button class="small ghost" style="color:var(--ink)" data-act="recall" data-host="' + o.id + '" data-from="' + v.id + '">Recall</button></td></tr>'; }).join('') + '</table>';
  return '<div class="grid"><div>' + form + '</div><div>' + movesCard(v, false) + troopsCard(v) + (sup ? '<div class="card">' + sup + '</div>' : '') + '</div></div>';
}
function sendPreview(v) {
  var f = UI.send, x = parseInt(f.x, 10), y = parseInt(f.y, 10);
  if (isNaN(x) || isNaN(y)) return 'Enter coordinates or pick a target on the map.';
  var u = {}; for (var k in f.u) if (f.u[k] > 0) u[k] = +f.u[k];
  var t = tileAt(x, y);
  var label = tileLabel(t, x, y);
  if (!sumUnits(u) && !f.hero) return esc(label) + ' — ' + dist(v.x, v.y, x, y).toFixed(1) + ' fields.';
  var ms = travelMs(v.x, v.y, x, y, slowest(u, f.hero));
  return esc(label) + ' — ' + dist(v.x, v.y, x, y).toFixed(1) + ' fields, arrives in ' + dur(ms) + ' (' + clock(Date.now() + ms) + '). Carry ' + fmt(carryOf(u)) + '.';
}

// ---------- farm lists ----------
function raidUnits() { return myUnits().filter(function (u) { return u.k === 'inf' || u.k === 'cav' || u.k === 'scout'; }); }
function plannerUnits() { return myUnits().filter(function (u) { return (u.k === 'inf' || u.k === 'cav') && u.a > 0 && u.cap > 0; }); }
function plannerUnit(v, pref) {
  var pu = plannerUnits();
  if (pref && pu.some(function (u) { return u.id === pref; })) return pref;
  var own = ownedUnits(v), r = pu.filter(function (u) { return researched(v, u.id); }).sort(function (a, b) { return (own[b.id] || 0) - (own[a.id] || 0); });
  return (r[0] || pu[0]).id;
}
function unitSelect(sel, attrs) { return '<select ' + attrs + '>' + plannerUnits().map(function (u) { return '<option value="' + u.id + '"' + (u.id === sel ? ' selected' : '') + '>' + esc(u.name) + '</option>'; }).join('') + '</select>'; }
function planCell(v, x, y, uid, flId, eId) {
  var p = raidPlan(v, x, y, uid), u = UNIT[uid];
  if (p.need == null) return '<small><b>Scout first</b> to see defenders</small><br><small class="muted">To carry everything: ' + fmt(p.carry) + ' ' + esc(u.name) + '</small>';
  if (p.win === Infinity) return '<small class="err">Too strong for ' + esc(u.name) + '</small>';
  var kd = knownDefenders(x, y);
  return '<b class="num">' + fmt(p.need) + '</b> <small>' + esc(u.name) + '</small>' + (eId ? ' <button class="small ghost" style="color:var(--ink)" data-act="feuse" data-fl="' + flId + '" data-e="' + eId + '" data-u="' + uid + '" data-n="' + p.need + '">Use</button>' : '') +
    '<br><small class="muted">' + (p.win ? 'beat defenders: ' + fmt(p.win) + ' · ' : 'no defenders · ') + (p.loot ? 'carry all ' + fmt(p.loot) + ': ' + fmt(p.carry) : 'stores empty right now') + (kd && !kd.sure ? ' · intel ' + ago(kd.t) : '') + '</small>';
}
function secsText(s) { return s < 60 ? s + ' s' : s % 60 ? Math.floor(s / 60) + ' min ' + (s % 60) + ' s' : (s / 60) + ' min'; }
function viewFarm(v) {
  var lists = S.farmLists.filter(function (f) { return f.vid === v.id; });
  var h = '<div class="card"><h2>Farm lists — ' + esc(v.name) + '</h2><p class="muted">A list raids every target at once, either when you press Send all or by itself on a timer you set, down to 10 seconds. It keeps running while this page is closed. Targets whose last raid is still on the road are skipped. The <b>Needed</b> column works out how many troops win with at most 5% losses and carry home everything there.</p>' +
    '<div class="row"><input id="flname" placeholder="List name" aria-label="New list name" maxlength="30"><button data-act="newlist">Create list</button></div>' + msgHtml() + '</div>';
  var ru = raidUnits();
  lists.forEach(function (fl) {
    var pu = plannerUnit(v, fl.pu);
    var rows = fl.entries.map(function (en) {
      var t = tileAt(en.x, en.y), busy = farmEntryBusy(en), last = en.last;
      var goN = 0, backN = 0; S.moves.forEach(function (m) { if (m.fe === en.id) { if (m.type === 'return') backN++; else goN++; } });
      return '<tr' + (en.off ? ' style="opacity:.5"' : '') + '><td>' + esc(tileLabel(t, en.x, en.y)) + (goN || backN ? '<br><small class="muted">' + goN + ' going · ' + backN + ' returning</small>' : '') + '</td><td class="n num">' + dist(v.x, v.y, en.x, en.y).toFixed(1) + '</td><td>' + unitList(en.u) + '</td><td>' + planCell(v, en.x, en.y, pu, fl.id, en.id) + '</td><td>' + (last ? '<span class="dot ' + last.c + '"></span> ' + fmt(last.loot) + (last.full ? ' <span class="pill gold" style="font-size:11px;padding:0 6px">full</span>' : '') + '<br><small class="muted">' + ago(last.t) + '</small>' : '<small class="muted">never</small>') + (en.n ? '<br><small>Total <b class="num">' + fmt(en.tot) + '</b> · ' + en.n + ' raid' + (en.n === 1 ? '' : 's') + '</small>' : '') + (busy ? '<br><small>on the road</small>' : '') + '</td>' + (en.off && en.lost ? '<td><small class="err">Paused: last raid wiped out ' + ago(en.lost) + '</small></td>' : '<td></td>') + '<td class="n" style="white-space:nowrap"><button class="small ghost" data-act="simfarm" data-fl="' + fl.id + '" data-e="' + en.id + '" title="Simulate this raid">Sim</button> <button class="small ghost" style="color:var(--ink)" data-act="fetoggle" data-fl="' + fl.id + '" data-e="' + en.id + '">' + (en.off ? 'Enable' : 'Pause') + '</button> <button class="small ghost" style="color:var(--ink)" data-act="fedel" data-fl="' + fl.id + '" data-e="' + en.id + '" aria-label="Remove">✕</button></td></tr>';
    }).join('');
    var fa = UI.fadd[fl.id] || {}, secs = farmSecs(fl);
    h += '<div class="card"><div class="row" style="justify-content:space-between"><h2>' + esc(fl.name) + ' <small class="muted">(' + fl.entries.length + ')</small>' + (fl.tot ? ' <small class="pill gold" style="font-size:13px">' + ic(0) + ' ' + fmt(fl.tot) + ' looted</small>' : '') + '</h2><div class="row"><button data-act="fsend" data-fl="' + fl.id + '">Send all</button><button class="small ghost" style="color:var(--ink)" data-act="fdel" data-fl="' + fl.id + '">Delete list</button></div></div>' +
      '<div class="box"><label class="row" style="margin-bottom:6px"><input type="checkbox" data-act="fstop" data-fl="' + fl.id + '"' + (fl.stopOnLoss !== false ? ' checked' : '') + ' style="min-height:0;width:20px;height:20px"> Pause a target automatically when a raid on it is wiped out</label><div class="row"><label class="row"><input type="checkbox" data-act="fauto" data-fl="' + fl.id + '"' + (fl.auto ? ' checked' : '') + ' style="min-height:0;width:20px;height:20px"> Auto-send every</label><input type="number" min="10" step="5" data-chg="fsecs" data-fl="' + fl.id + '" value="' + secs + '" aria-label="Seconds between sends" style="width:6.5em"> seconds <small class="muted">(' + secsText(secs) + ')</small>' + (fl.auto && fl.next ? '<span class="pill gold">next send ' + tm(fl.next) + '</span>' : '') + '</div>' +
      '<div class="row" style="margin-top:6px">' + [[30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min'], [600, '10 min'], [900, '15 min'], [1800, '30 min']].map(function (o) { return '<button class="small ghost' + (secs === o[0] ? ' on' : '') + '" style="color:var(--ink)" data-act="fpreset" data-fl="' + fl.id + '" data-s="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="row" style="margin:6px 0">Work out <b>Needed</b> using ' + unitSelect(pu, 'data-chg="fpu" data-fl="' + fl.id + '" aria-label="Unit for the calculation"') + (fl.entries.length ? '<button class="small ghost" style="color:var(--ink)" data-act="feuseall" data-fl="' + fl.id + '" data-u="' + pu + '">Use Needed for every target</button>' : '') + '</div>' +
      (rows ? '<div class="scroll"><table><tr><th>Target</th><th class="n">Dist.</th><th>Troops sent</th><th>Needed</th><th>Last raid</th><th></th><th></th></tr>' + rows + '</table></div>' : '<p class="muted">No targets yet. Use the oasis finder below, add coordinates, or add from the map.</p>') +
      '<h3>Add target</h3><div class="row"><label>x <input type="number" class="fa" data-fl="' + fl.id + '" data-f="x" value="' + esc(fa.x == null ? '' : fa.x) + '" style="width:5em"></label><label>y <input type="number" class="fa" data-fl="' + fl.id + '" data-f="y" value="' + esc(fa.y == null ? '' : fa.y) + '" style="width:5em"></label></div>' +
      '<div class="row" style="margin-top:6px">' + ru.map(function (u) { return '<label class="row" style="gap:4px" title="' + esc(u.name) + '">' + uIcon(u.id) + '<small>' + esc(u.name) + '</small><input type="number" min="0" class="fa" data-fl="' + fl.id + '" data-f="' + u.id + '" value="' + esc(fa[u.id] || '') + '" style="width:5em"></label>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:8px"><button class="small" data-act="feadd" data-fl="' + fl.id + '">Add target</button><button class="small ghost" style="color:var(--ink)" data-act="fquick" data-fl="' + fl.id + '" data-what="inactive">Add 10 nearest abandoned villages</button></div><p class="muted" style="margin:4px 0 0"><small>Quick-add uses the troop numbers typed above for every target.</small></p></div>';
  });
  h += oasisFinder(v, lists);
  return '<div style="max-width:1080px;margin:0 auto">' + h + '</div>';
}
function oasisFinder(v, lists) {
  var r = UI.ofr || 10, pu = plannerUnit(v, UI.opu), inList = farmTargets(), rows = [];
  for (var k in S.tiles) {
    var t = S.tiles[k]; if (t.t !== 'oasis' || t.owner) continue;
    var p = k.split(','), x = +p[0], y = +p[1], d = dist(v.x, v.y, x, y);
    if (d > r) continue;
    if (UI.ohide !== false && inList[k]) continue;
    if (UI.oempty && sumUnits(t.an)) continue;
    if (UI.onever && t.lastRaid) continue;
    rows.push({ x: x, y: y, d: d, t: t });
  }
  rows.sort(function (a, b) { return a.d - b.d; });
  var shown = rows.slice(0, 40);
  UI.oshown = shown.map(function (o) { return [o.x, o.y]; });
  var chk = function (act, on, label) { return '<label class="row"><input type="checkbox" data-act="' + act + '"' + (on ? ' checked' : '') + ' style="min-height:0;width:20px;height:20px"> ' + label + '</label>'; };
  var listSel = lists.length ? '<select id="olist" aria-label="Add to list">' + lists.map(function (f) { return '<option value="' + f.id + '"' + (UI.olist === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('') + '</select>' : '<small class="muted">(a list called Oases will be created)</small>';
  var h = '<div class="card"><h2>Oasis finder</h2><p class="muted">Wild oases near ' + esc(v.name) + '. Their stores fill up over time and the animals come back, so the troops needed change. Empty oases can be raided with a handful of troops.</p>' +
    '<div class="row">Within <select data-chg="ofr" aria-label="Radius">' + [5, 8, 10, 15, 20, 30].map(function (n) { return '<option' + (n === r ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select> fields, using ' + unitSelect(pu, 'data-chg="opu" aria-label="Unit"') + '</div>' +
    '<div class="row" style="margin-top:6px">' + chk('ohide', UI.ohide !== false, 'Hide oases already in a list') + chk('onever', UI.onever, 'Only never raided') + chk('oempty', UI.oempty, 'Only without animals') + '</div>' +
    '<div class="row" style="margin:8px 0">Add to ' + listSel + '<button class="small" data-act="oaddall" data-u="' + pu + '"' + (shown.length ? '' : ' disabled') + '>Add all ' + shown.length + ' shown</button></div>';
  if (!shown.length) return h + '<p class="muted">No oases match.</p></div>';
  h += '<div class="scroll"><table><tr><th>Oasis</th><th class="n">Dist.</th><th>Bonus</th><th>Animals</th><th>Last raided</th><th>Needed</th><th></th></tr>' + shown.map(function (o) {
    var an = sumUnits(o.t.an), plan = raidPlan(v, o.x, o.y, pu);
    return '<tr><td><button class="small ghost" style="color:var(--ink)" data-act="goto" data-x="' + o.x + '" data-y="' + o.y + '">(' + o.x + '|' + o.y + ')</button></td><td class="n num">' + o.d.toFixed(1) + '</td><td><small>' + OASIS_TYPES[o.t.ot].name + '</small></td><td>' + (an ? '<small>' + unitList(o.t.an) + '</small><br><small class="muted">defence ' + fmt(defenseValue(o.t.an)) + '</small>' : '<span class="ok">Empty</span>') + '</td><td>' + (o.t.lastRaid ? '<small>' + ago(o.t.lastRaid) + '</small>' : '<b>Never</b>') + '</td><td>' + planCell(v, o.x, o.y, pu) + '</td><td class="n"><button class="small" data-act="oadd" data-x="' + o.x + '" data-y="' + o.y + '" data-u="' + pu + '"' + (plan.need === Infinity || plan.need == null ? ' disabled' : '') + '>Add</button></td></tr>';
  }).join('') + '</table></div>' + (rows.length > 40 ? '<p class="muted">Showing the nearest 40 of ' + rows.length + '.</p>' : '') + '</div>';
  return h;
}

// ---------- hero ----------
function heroSvg() {
  var c = { romans: '#b0322a', teutons: '#3f6fa8', gauls: '#3a8a4c' }[S.tribe];
  return '<svg class="hero-pic" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="58" fill="#e8dcb3"/><path d="M22 118c2-26 18-40 38-40s36 14 38 40z" fill="' + c + '"/><circle cx="60" cy="54" r="20" fill="#e9b98d"/><path d="M38 52c0-16 10-26 22-26s22 10 22 26h-8l-2-10H48l-2 10z" fill="#8a8f96"/><path d="M58 14h4l6 14H52z" fill="' + c + '"/><path d="M60 40v18" stroke="#6b7076" stroke-width="4"/><circle cx="53" cy="56" r="2" fill="#2a1a10"/><circle cx="67" cy="56" r="2" fill="#2a1a10"/></svg>';
}
function itemIcon(it) {
  var slot = ITEMS[it.k].slot, g = { helmet: 'shield', body: 'shield', right: 'sword', left: 'shield', shoes: 'star', horse: 'star' }[slot];
  return '<span class="itm t' + it.tier + '">' + sym(g) + '</span>';
}
function viewHero() {
  var h = S.hero, hv = vById(h.vid) || S.villages[0];
  var nextXp = xpFor(h.level + 1), prevXp = xpFor(h.level);
  var status = !h.alive ? (h.reviveEnd ? 'Reviving in ' + tm(h.reviveEnd) : 'Dead') : h.status === 'home' ? 'At home in ' + esc(hv.name) : 'On the move';
  var pend = UI.pend || (UI.pend = { str: 0, off: 0, def: 0, res: 0 }), pendSum = pend.str + pend.off + pend.def + pend.res, left = h.free - pendSum;
  var attr = function (k, label, note) { var p = pend[k] || 0, val = h.pts[k] + p; return '<tr><td><b>' + label + '</b><br><small class="muted">' + note + '</small></td><td class="n"><button class="small ghost" style="color:var(--ink);min-width:34px" data-act="ptm" data-k="' + k + '"' + (p > 0 ? '' : ' disabled') + ' aria-label="Take a point back from ' + label + '">−</button></td><td class="n num" style="min-width:64px"><div class="attrbar"><i style="width:' + Math.min(100, val) + '%"></i><b>' + val + (p ? ' <small class="ok">+' + p + '</small>' : '') + '</b></div></td><td class="n"><button class="small" style="min-width:34px" data-act="ptp" data-k="' + k + '"' + (left > 0 && val < 100 ? '' : ' disabled') + ' aria-label="Add a point to ' + label + '">+</button></td></tr>'; };
  var resNote = h.resType === 'all' ? '+' + fmt(h.pts.res * 3 * SPEED) + ' of each per hour' : '+' + fmt(h.pts.res * 10 * SPEED) + ' ' + RES_NAME[h.resType] + ' per hour';
  var stat = function (l, v) { return '<div class="stat"><small>' + l + '</small><b class="num">' + v + '</b></div>'; };
  var top = '<div class="card herohead"><div class="row" style="align-items:flex-start;gap:18px">' + heroSvg() + '<div style="flex:1;min-width:220px"><h2>Your hero <small class="muted">level ' + h.level + '</small></h2><p style="margin:2px 0">' + status + '</p>' +
    '<p style="margin:6px 0 2px">Health ' + Math.floor(h.health) + '%</p><div class="hpbar"><i style="width:' + h.health + '%"></i></div>' +
    '<p style="margin:6px 0 2px">Experience ' + fmt(h.xp) + ' / ' + fmt(nextXp) + '</p><div class="hpbar xpbar"><i style="width:' + Math.max(0, Math.min(100, (h.xp - prevXp) / (nextXp - prevXp) * 100)) + '%"></i></div></div>' +
    '<div class="stats">' + stat('Fighting strength', fmt(heroStrength())) + stat('Speed', heroSpeed() * TROOP_SPEED + ' f/h') + stat('Regeneration', Math.round(heroRegen() * SPEED) + '%/day') + stat('Experience bonus', '+' + heq('helmXp') + '%') + stat('Reward bonus', '+' + Math.round((heroRewardMul() - 1) * 100) + '%') + '</div></div>';
  if (!h.alive && !h.reviveEnd) { var rvv = vById(UI.rvid) || cur(), rc = reviveCost(rvv); top += '<div class="box"><b>Revive your hero</b> in <select data-chg="rvid">' + S.villages.map(function (x) { return '<option value="' + x.id + '"' + (x.id === rvv.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select> ' + costHtml(rc, rvv) + ' <span class="num">' + dur(reviveTime()) + '</span> <button class="small" data-act="revive">Revive</button>' + (canAfford(rvv, rc) ? '' : npcBtn(rvv, rc, 'reviveNpc', '', 'Exchange and revive')) + '<br><small class="muted">He comes back in the village you pick. Experience is not gained while he is dead.</small>' + (h.items.bucket ? ' <button class="small" data-act="cons" data-k="bucket">Use a Bucket of Water</button>' : '') + '</div>'; }
  top += msgHtml() + '</div>';
  var attrs = '<div class="card"><h2>Attributes <small class="muted">' + (h.level >= HERO_MAX_LEVEL ? 'all at maximum' : h.free + ' free points') + '</small></h2><p class="muted" style="margin:0 0 6px"><small>Each level gives 4 points and full health. At level ' + HERO_MAX_LEVEL + ' every attribute becomes 100; after that the hero keeps levelling for health and bigger rewards.</small></p><table>' +
    attr('str', 'Fighting strength', fmt(heroStrength()) + ' attack and defence (items included)') +
    attr('off', 'Offence bonus', '+' + (h.pts.off * 0.2).toFixed(1) + '% for the army he leads') +
    attr('def', 'Defence bonus', '+' + (h.pts.def * 0.2).toFixed(1) + '% for troops he defends with') +
    attr('res', 'Resources', resNote + ' in his home village') + '</table>' +
    (h.level < HERO_MAX_LEVEL ? '<div class="row" style="margin-top:8px;justify-content:flex-end"><small class="muted" style="margin-right:auto">Points available: <b>' + left + '</b>' + (pendSum ? ' · not saved yet' : '') + '</small><button class="small ghost" style="color:var(--ink)" data-act="ptreset"' + (pendSum ? '' : ' disabled') + '>Undo</button><button class="small" data-act="ptsave"' + (pendSum ? '' : ' disabled') + '>Save changes</button></div>' : '') +
    '<div class="row" style="margin-top:8px"><label>Produce <select data-chg="restype"><option value="all"' + (h.resType === 'all' ? ' selected' : '') + '>all resources</option>' + [0, 1, 2, 3].map(function (r) { return '<option value="' + r + '"' + (h.resType === r ? ' selected' : '') + '>' + RES_NAME[r] + ' only</option>'; }).join('') + '</select></label></div></div>';
  var stash = stashCard(cur());
  var eq = '<div class="card"><h2>Equipment</h2><div class="eqgrid">' + SLOTS.map(function (sl) {
    var it = h.eq[sl[0]];
    return '<div class="eqslot' + (it ? ' full' : '') + '"><small class="muted">' + sl[1] + '</small>' + (it ? itemIcon(it) + '<b>' + esc(itemName(it)) + '</b><small>' + esc(itemDesc(it)) + '</small><button class="small ghost" style="color:var(--ink)" data-act="uneq" data-s="' + sl[0] + '">Take off</button>' : '<span class="muted" style="font-size:13px">empty</span>') + '</div>';
  }).join('') + '</div><p class="muted"><small>Items come from adventures. Equipment can only be changed while the hero is at home.</small></p></div>';
  var bag = '<div class="card"><h2>Inventory</h2>' + (h.bag.length ? '<table>' + h.bag.map(function (it) {
    return '<tr><td>' + itemIcon(it) + '</td><td><b>' + esc(itemName(it)) + '</b><br><small class="muted">' + esc(itemDesc(it)) + ' · ' + SLOTS.find(function (x) { return x[0] === ITEMS[it.k].slot; })[1] + '</small></td><td class="n" style="white-space:nowrap"><button class="small" data-act="eq" data-id="' + it.id + '">Equip</button> <button class="small ghost" style="color:var(--ink)" data-act="sell" data-id="' + it.id + '" title="Sell for gold">Sell ' + coin() + itemGold(it) + '</button></td></tr>';
  }).join('') + '</table>' : '<p class="muted">No items yet. Adventures bring helmets, armour, weapons, horses and more.</p>') +
    '<h3>Consumables</h3><table>' + Object.keys(CONSUMABLES).map(function (k) {
      var c = CONSUMABLES[k], n = h.items[k] || 0, usable = k !== 'cage';
      return '<tr><td><b>' + c.name + '</b> <span class="num">×' + n + '</span><br><small class="muted">' + c.d + '</small></td><td class="n" style="white-space:nowrap">' + (usable && n ? ((k === 'ointment' || k === 'scroll') ? '<input type="number" min="1" id="cn-' + k + '" value="' + (k === 'ointment' ? Math.max(1, Math.min(n, Math.ceil(100 - h.health))) : n) + '" style="width:5em"> ' : '') + '<button class="small" data-act="cons" data-k="' + k + '">Use</button>' : '') + '</td></tr>';
    }).join('') + '</table></div>';
  var advs = S.adventures.slice().sort(function (a, b) { return dist(hv.x, hv.y, a.x, a.y) - dist(hv.x, hv.y, b.x, b.y); });
  var adv = '<div class="card"><h2>Adventures</h2><p class="muted">The hero travels alone, takes some damage and brings back experience and loot. Hard adventures hurt more and drop better items.</p>' +
    (advs.length ? '<div class="scroll"><table><tr><th>Where</th><th>Kind</th><th class="n">Trip</th><th></th></tr>' + advs.map(function (a) {
      return '<tr><td>(' + a.x + '|' + a.y + ')</td><td>' + (a.hard ? '<b style="color:var(--red)">Hard</b>' : 'Normal') + '</td><td class="n num">' + dur(travelMs(hv.x, hv.y, a.x, a.y, heroSpeed())) + '</td><td class="n"><button class="small" data-act="adv" data-id="' + a.id + '"' + (heroAt(h.vid) ? '' : ' disabled') + '>Go</button></td></tr>';
    }).join('') + '</table></div>' : '<p>No adventures right now; new ones appear every few hours.</p>') + '</div>';
  return top + stash + '<div class="grid"><div>' + eq + attrs + '</div><div>' + bag + adv + '</div></div>';
}

// ---------- quests ----------
function rewText(rew) {
  var parts = [];
  if (rew.res && rew.res[0]) parts.push('<span class="cost">' + rew.res.map(function (x, r) { return '<span>' + ic(r) + fmt(x) + '</span>'; }).join('') + '</span>');
  if (rew.items) for (var k in rew.items) if (rew.items[k]) parts.push(rew.items[k] + ' ' + CONSUMABLES[k].name + (rew.items[k] > 1 ? 's' : ''));
  if (rew.xp) parts.push(rew.xp + ' hero experience');
  if (rew.item) parts.push('a random hero item');
  return parts.join(' · ') || '<span class="muted">Glory</span>';
}
function stashCard(v) {
  var st = S.hero.stash || [0, 0, 0, 0], tot = st[0] + st[1] + st[2] + st[3], cap = capacity(v);
  var room = [0, 1, 2, 3].map(function (r) { return Math.max(0, Math.floor(cap[r] - v.res[r])); });
  return '<div class="card stash"><div class="row" style="justify-content:space-between"><h2>Hero\'s resources</h2><small class="muted">From quests, chests, sold items and animals your hero defeats</small></div>' +
    '<div class="stashrow">' + st.map(function (x, r) { return '<label><span>' + ic(r) + ' <b class="num">' + fmt(x) + '</b></span><input type="number" min="0" id="sw-' + r + '" placeholder="0" aria-label="' + RES_NAME[r] + ' to move"><small class="muted">room ' + fmt(room[r]) + '</small></label>'; }).join('') + '</div>' +
    '<div class="row" style="margin-top:8px"><button class="small" data-act="swfill"' + (tot ? '' : ' disabled') + '>Fill ' + esc(v.name) + ' as much as fits</button><button class="small ghost" style="color:var(--ink)" data-act="swmove"' + (tot ? '' : ' disabled') + '>Move the amounts typed</button><small class="muted">Switch village at the top to send them elsewhere.</small></div></div>';
}
function questHint() {
  var st = S.hero.stash || [0, 0, 0, 0], tot = st[0] + st[1] + st[2] + st[3];
  var sh = tot >= 100 ? '<div class="card qhint" style="border-left-color:var(--gold)"><span><b>' + fmt(tot) + '</b> resources waiting with your hero</span><button class="small" data-act="swfill">Move into ' + esc(cur().name) + '</button></div>' : '';
  return sh + questHint2();
}
function questHint2() {
  var n = questsReady();
  if (n) return '<div class="card qhint"><b>' + n + ' quest reward' + (n > 1 ? 's' : '') + ' waiting</b><button class="small" data-act="tab" data-tab="quests">Collect</button></div>';
  var best = null;
  QUESTS.forEach(function (q) { var st = questState(q, cur()); if (st.done) return; var f = Math.min(1, st.val / st.target); if (!best || f > best.f) best = { f: f, st: st }; });
  return best ? '<div class="card qhint"><span><small class="muted">Next quest</small><br>' + esc(best.st.title) + '</span><div class="hpbar xpbar" style="flex:1;min-width:80px"><i style="width:' + Math.round(best.f * 100) + '%"></i></div></div>' : '';
}
function viewQuests(v) {
  ensureDaily();
  var pts = dailyPoints(), reset = S.created + (S.daily.day + 1) * DAY;
  var tasks = DAILY.map(function (d) {
    var pr = Math.min(d.n, dailyProgress(d)), ok = pr >= d.n;
    return '<tr><td>' + (ok ? '<span class="ok">✓</span> ' : '') + esc(d.t) + '</td><td class="n num">' + fmt(pr) + ' / ' + fmt(d.n) + '</td><td class="n"><span class="pill' + (ok ? ' gold' : '') + '" style="' + (ok ? '' : 'background:#0001') + '">' + d.p + ' pts</span></td></tr>';
  }).join('');
  var chests = CHESTS.map(function (c) {
    var open = S.daily.chests.indexOf(c) >= 0, can = pts >= c && !open, rew = chestReward(c);
    return '<div class="chest' + (open ? ' open' : can ? ' can' : '') + '"><svg viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="26" width="48" height="30" rx="4" fill="' + (open ? '#b8ad88' : '#8a5a2b') + '"/><path d="M8 30c0-14 48-14 48 0z" fill="' + (open ? '#cfc6a6' : '#a87440') + '"/><rect x="8" y="34" width="48" height="5" fill="#e2a72e"/><rect x="28" y="32" width="8" height="10" rx="2" fill="#e2a72e"/></svg><b>' + c + ' pts</b><small>' + rewText(rew) + '</small>' +
      (open ? '<small class="muted">Opened</small>' : '<button class="small" data-act="chest" data-c="' + c + '"' + (can ? '' : ' disabled') + '>Open</button>') + '</div>';
  }).join('');
  var daily = '<div class="card"><div class="row" style="justify-content:space-between"><h2>Daily tasks</h2><span class="muted">New tasks in ' + tm(reset) + '</span></div>' +
    '<div class="dbar"><div class="hpbar xpbar" style="height:14px"><i style="width:' + pts + '%"></i></div><b class="num">' + pts + ' / 100 points</b></div>' +
    '<div class="scroll"><table>' + tasks + '</table></div><div class="chests">' + chests + '</div></div>';
  var cats = ['All', 'Economy', 'Buildings', 'Military', 'Hero', 'Expansion'], cat = UI.qcat || 'All';
  var list = QUESTS.filter(function (q) { return cat === 'All' || q.cat === cat; }).map(function (q) { return { q: q, s: questState(q, v) }; });
  var open = list.filter(function (x) { return !x.s.done; }), done = list.filter(function (x) { return x.s.done; });
  open.sort(function (a, b) { if (a.s.ready !== b.s.ready) return a.s.ready ? -1 : 1; return Math.min(1, b.s.val / b.s.target) - Math.min(1, a.s.val / a.s.target); });
  var cards = open.map(function (x) {
    var q = x.q, st = x.s, f = Math.min(1, st.val / st.target);
    return '<div class="qcard' + (st.ready ? ' ready' : '') + '"><small class="muted">' + (q.scope === 'v' ? '<span class="qscope">' + esc(v.name) + '</span> ' : '<span class="qscope emp">Empire</span> ') + q.cat + ' · step ' + (st.i + 1) + ' of ' + q.steps.length + '</small><b>' + esc(st.title) + '</b>' +
      '<div class="hpbar xpbar"><i style="width:' + Math.round(f * 100) + '%"></i></div><small class="num">' + fmt(Math.min(st.val, st.target)) + ' / ' + fmt(st.target) + '</small>' +
      '<div class="qrew"><small class="muted">Reward</small> ' + rewText(st.rew) + '</div>' + (st.ready ? '<button class="small" data-act="claimq" data-id="' + q.id + '">Claim reward</button>' : '') + '</div>';
  }).join('');
  var book = '<div class="card"><div class="row" style="justify-content:space-between"><h2>Quest book</h2><div class="row">' + cats.map(function (c) { return '<button class="small' + (cat === c ? '' : ' ghost') + '"' + (cat === c ? '' : ' style="color:var(--ink)"') + ' data-act="qcat" data-c="' + c + '">' + c + '</button>'; }).join('') + '</div></div>' +
    (function () { var others = S.villages.filter(function (o) { return o !== v && questsReadyIn(o); }); return others.length ? '<div class="box">Rewards also waiting in: ' + others.map(function (o) { return '<button class="small ghost" data-act="switch" data-vid="' + o.id + '">' + esc(o.name) + ' (' + questsReadyIn(o) + ')</button>'; }).join(' ') + '</div>' : ''; })() +
    '<p class="muted">Quests marked with a village name count separately in <b>every village</b>: switch village at the top to see each one. <b>Empire</b> quests count once. Every reward also gives hero experience. Each quest has several steps. Resource rewards go into your <b>hero\'s resources</b>, so nothing is lost to full storage; move them into any village from here or the Hero tab. Items and consumables go to the hero\'s inventory.</p>' + stashCard(v) + '' + msgHtml() +
    '<div class="qgrid">' + (cards || '<p class="muted">All done here.</p>') + '</div>' +
    (done.length ? '<details style="margin-top:10px"><summary>Completed (' + done.length + ')</summary><p>' + done.map(function (x) { return esc(x.q.t(x.q.steps[x.q.steps.length - 1])); }).join(' · ') + '</p></details>' : '') + '</div>';
  return '<div style="max-width:1080px;margin:0 auto">' + daily + book + '</div>';
}

// ---------- artefacts ----------
function artGem(a) { var c = { small: '#7d8a96', large: '#2c6aa0', unique: '#b9801a' }[a.size]; return '<svg class="gem" viewBox="0 0 64 64" style="color:' + c + '"><use href="#m-gem"/></svg>'; }
function viewArts(v) {
  if (!S.artReleased) {
    var day = Math.floor((Date.now() - S.created) / DAY) + 1;
    return '<div style="max-width:1080px;margin:0 auto"><div class="card"><h2>Artefacts</h2><p>The Natars have not revealed their artefacts yet. They appear when your empire reaches <b>' + fmt(S.settings.artPop) + '</b> population (now ' + fmt(totalPop()) + ') or on day <b>' + S.settings.artDays + '</b> (now day ' + day + '), whichever comes first. You can change this in Empire → Settings.</p>' +
      '<p>To capture one you will need a <b>Treasury</b> (Main Building 10): level 10 for small artefacts, level 20 for large and unique ones. Each Treasury holds one.</p><button class="small red" data-act="askart">Release them now</button></div>' + artGuide() + '</div>';
  }
  var mine = S.artifacts.filter(function (a) { return a.vid; }), wild = S.artifacts.filter(function (a) { return !a.vid && a.x != null; });
  wild.sort(function (a, b) { return dist(v.x, v.y, a.x, a.y) - dist(v.x, v.y, b.x, b.y); });
  var h = '<div class="card"><h2>Your artefacts</h2>' + (mine.length ? '<div class="arts">' + mine.map(function (a) {
    var hv = vById(a.vid);
    return '<div class="artc mine">' + artGem(a) + '<div><b>' + esc(artName(a)) + '</b><br><small>' + esc(artEffectText(a)) + '</small><br><small class="muted">In ' + esc(hv ? hv.name : '?') + ' · works in ' + ART_SIZE[a.size].scope + '</small>' + (a.active > Date.now() ? '<br><span class="pill gold">wakes in ' + tm(a.active) + '</span> ' + goldBtn('wake', GOLD_WAKE, 'data-id="' + a.id + '"', 'Wake now') : '<br><span class="ok">Active</span>') + (a.type === 'fool' && a.active <= Date.now() ? ' ' + goldBtn('reroll', GOLD_FOOL, 'data-id="' + a.id + '"', 'Reroll') : '') + (a.type === 'fool' && a.nextRoll ? ' <small class="muted">changes in ' + tm(a.nextRoll) + '</small>' : '') + '</div></div>';
  }).join('') + '</div>' : '<p class="muted">None yet.</p>') + '</div>';
  var tr = S.villages.map(function (x) { var l = bLevel(x, 'treasury'), held = heldArtifact(x); return esc(x.name) + ': ' + (l ? 'Treasury ' + l + (held ? ' (full)' : l >= 20 ? ' (any artefact)' : l >= 10 ? ' (small only)' : ' (too low)') : 'no Treasury'); }).join(' · ');
  h += '<div class="card"><h2>Held by the Natars <small class="muted">(' + wild.length + ')</small></h2><p class="muted">Sorted by distance from ' + esc(v.name) + '. Your treasuries: ' + tr + '</p><div class="scroll"><table class="stack"><thead><tr><th></th><th>Artefact</th><th>Effect</th><th class="n">Dist.</th><th>Defenders</th><th>Needs</th><th></th></tr></thead><tbody>' + wild.map(function (a) {
    var t = tileAt(a.x, a.y), kd = knownDefenders(a.x, a.y), blk = artCaptureBlock(v, a);
    return '<tr><td>' + artGem(a) + '</td><td><b>' + esc(artName(a)) + '</b><br><small class="muted">(' + a.x + '|' + a.y + ')</small></td><td><small>' + esc(artEffectText(a)) + ' · ' + ART_SIZE[a.size].scope + '</small></td><td class="n num">' + dist(v.x, v.y, a.x, a.y).toFixed(1) + '</td><td><small>' + (kd ? fmt(sumUnits(kd.units)) + ' troops, defence ' + fmt(defenseValue(kd.units)) + ' · wall ' + kd.wall + ' · ' + ago(kd.t) : 'Unknown — scout it') + '</small></td><td><small>Treasury ' + ART_SIZE[a.size].treasury + (blk ? '' : ' <span class="ok">✓</span>') + '</small></td><td class="n" style="white-space:nowrap"><button class="small ghost" style="color:var(--ink)" data-act="prep" data-type="scout" data-x="' + a.x + '" data-y="' + a.y + '">Scout</button> <button class="small" data-act="prepart" data-x="' + a.x + '" data-y="' + a.y + '">Attack</button> <button class="small ghost" style="color:var(--ink)" data-act="goto" data-x="' + a.x + '" data-y="' + a.y + '">Map</button></td></tr>';
  }).join('') + '</tbody></table></div></div>';
  return '<div style="max-width:1080px;margin:0 auto">' + h + artGuide() + '</div>';
}
function artGuide() {
  return '<div class="card"><h2>The eight artefacts</h2><div class="scroll"><table><tr><th>Artefact</th><th>Small (this village)</th><th>Large (all villages)</th><th>Unique (all villages)</th></tr>' + Object.keys(ART_TYPES).map(function (k) {
    var t = ART_TYPES[k], cell = function (sz) { return t.v[sz] == null ? '<span class="muted">—</span>' : '<small>' + esc(k === 'fool' || k === 'storage' ? t.d() : t.d(t.v[sz])) + '</small>'; };
    return '<tr><td><b>' + esc(t.name) + '</b></td><td>' + cell('small') + '</td><td>' + cell('large') + '</td><td>' + cell('unique') + '</td></tr>';
  }).join('') + '</table></div><p class="muted"><small>A captured artefact wakes up ' + Math.round(24 / SPEED) + ' hours after it reaches your Treasury. Effects of several artefacts stack.</small></p></div>';
}

// ---------- culture ----------
function viewCulture() {
  var rate = totalCpRate(), n = S.villages.length, allowed = villagesAllowed();
  var next = CP_NEEDED[n + 1], eta = next && rate > 0 ? Date.now() + Math.max(0, next - S.cp) / rate * DAY : null;
  var big = '<div class="card cphead"><div><small class="muted">Culture points</small><div class="cpbig num">' + fmt(S.cp) + '</div><small>+' + fmt(rate) + ' per day across ' + n + ' village' + (n > 1 ? 's' : '') + '</small></div>' +
    '<div><small class="muted">Villages</small><div class="cpbig num">' + n + ' / ' + allowed + '</div><small>' + (allowed > n ? '<span class="ok">You can found or conquer ' + (allowed - n) + ' more now</span>' : next ? 'Next at ' + fmt(next) + ' CP' : '') + '</small></div>' +
    (next ? '<div style="flex:1;min-width:220px"><small class="muted">Progress to village ' + (n + 1) + '</small><div class="hpbar xpbar" style="height:16px;margin:8px 0"><i style="width:' + Math.min(100, S.cp / next * 100) + '%"></i></div><small>' + (S.cp >= next ? 'Reached' : fmt(next - S.cp) + ' to go' + (eta ? ', about ' + clock(eta) + ' at the current rate' : '')) + '</small></div>' : '') + '</div>';
  var steps = '<div class="card"><h2>Culture needed per village</h2><div class="scroll"><table><tr><th>Village</th><th class="n">Culture points</th><th>Status</th></tr>' + CP_NEEDED.map(function (c, i) {
    if (i < 2) return '';
    var st = i <= n ? '<span class="ok">Founded</span>' : S.cp >= c ? '<span class="ok">Unlocked</span>' : rate > 0 ? 'about ' + clock(Date.now() + (c - S.cp) / rate * DAY) : '—';
    return '<tr' + (i === n + 1 ? ' style="background:#e2a72e22"' : '') + '><td>Village ' + i + '</td><td class="n num">' + fmt(c) + '</td><td>' + st + '</td></tr>';
  }).join('') + '</table></div></div>';
  var vill = '<div class="card"><h2>By village</h2><div class="scroll"><table><tr><th>Village</th><th class="n">CP/day</th><th class="n">Town Hall</th><th>Celebration</th><th class="n">Expansion slots</th></tr>' + S.villages.map(function (v) {
    var th = bLevel(v, 'townhall'), cel;
    if (v.celebration) cel = CELEBRATIONS[v.celebration.kind].name + ' ' + tm(v.celebration.end);
    else if (!th) cel = '<small class="muted">Build a Town Hall (Main Building 10, Academy 10)</small>';
    else cel = Object.keys(CELEBRATIONS).map(function (k) { var c = CELEBRATIONS[k]; return th >= c.th ? '<button class="small' + (canAfford(v, c.cost) ? '' : ' ghost') + '"' + (canAfford(v, c.cost) ? '' : ' style="color:var(--ink)" disabled') + ' data-act="celebrate" data-k="' + k + '" data-vid="' + v.id + '" title="' + c.cost.map(fmt).join(' / ') + '">' + (k === 'small' ? 'Small' : 'Great') + ' +' + fmt(c.cp) + '</button>' : ''; }).join(' ');
    return '<tr><td>' + esc(v.name) + '</td><td class="n num">' + fmt(cpRate(v)) + '</td><td class="n num">' + (th || '—') + '</td><td>' + cel + '</td><td class="n num">' + (slotsTotal(v) - v.slotsUsed) + ' free of ' + slotsTotal(v) + '</td></tr>';
  }).join('') + '</table></div></div>';
  var v = cur(), list = [];
  for (var sl in v.b) { var b = v.b[sl]; if (b.lvl > 0) list.push([b.id, b.lvl, Math.round(BUILD[b.id].cp * Math.pow(1.2, b.lvl)) * SPEED, Math.round(BUILD[b.id].cp * Math.pow(1.2, b.lvl + 1)) * SPEED]); }
  list.sort(function (a, b) { return b[2] - a[2]; });
  var bl = '<div class="card"><h2>Where ' + esc(v.name) + '\'s culture comes from</h2><p class="muted">Every building produces culture, more at higher levels. Fields produce none. Celebrations add a lump sum.</p><div class="scroll"><table><tr><th>Building</th><th class="n">Level</th><th class="n">CP/day</th><th class="n">At next level</th></tr>' + list.map(function (r) { return '<tr><td>' + esc(BUILD[r[0]].name) + '</td><td class="n">' + r[1] + '</td><td class="n num">' + fmt(r[2]) + '</td><td class="n num">' + (r[1] < BUILD[r[0]].max ? '+' + fmt(r[3] - r[2]) : '—') + '</td></tr>'; }).join('') + '</table></div></div>';
  return '<div style="max-width:1080px;margin:0 auto">' + big + '<div class="grid"><div>' + vill + bl + '</div><div>' + steps + '</div></div></div>';
}

// ---------- reports ----------
function reportSide(role, side, cls) {
  var units = side.units || {}, lost = side.lost || {};
  var ids = Object.keys(units).filter(function (k) { return units[k] >= 1; });
  var rk = /^(Attacker|You)$/.test(role) ? 'r-att' : 'r-def';
  var head = '<div class="rhead ' + cls + ' ' + rk + '"><span class="role">' + role + '</span><b>' + esc(side.name || '') + '</b></div>';
  if (!ids.length && !side.hero) return '<div class="rside">' + head + '<p class="muted" style="margin:8px 10px">No troops.</p></div>';
  var cols = ids.map(function (k) { return '<th title="' + esc(UNIT[k].name) + '">' + uIcon(k, 'ui rt') + '</th>'; }).join('') + (side.hero ? '<th title="Hero">' + '<svg class="ui rt" viewBox="0 0 64 64"><use href="#n-hero"/></svg></th>' : '');
  var row = function (label, f, c) { return '<tr class="' + (c || '') + '"><td>' + label + '</td>' + ids.map(function (k) { var n = f(k); return '<td class="num' + (n ? '' : ' z') + '">' + fmt(n) + '</td>'; }).join('') + (side.hero ? '<td class="num">' + (label === 'Troops' ? 1 : '') + '</td>' : '') + '</tr>'; };
  return '<div class="rside">' + head + '<div class="scroll"><table class="rtab"><tr><th></th>' + cols + '</tr>' +
    row('Troops', function (k) { return units[k]; }) + row('Casualties', function (k) { return lost[k] || 0; }, 'cas') + row('Survivors', function (k) { return Math.max(0, units[k] - (lost[k] || 0)); }, 'sur') + '</table></div></div>';
}
var REP_ICON = { attack: 'e-sword', raid: 'e-sword', farm: 'e-sword', defense: 'e-shield', scout: 'u-scout', adventure: 'e-star', info: 'e-scroll', trade: 'e-coin' };
function repIcon(r) { return '<svg class="repico k-' + r.kind + '" viewBox="0 0 24 24"><use href="#' + (REP_ICON[r.kind] || 'e-scroll') + '"/></svg>'; }
function resultLabel(r) {
  if (['attack', 'raid', 'farm'].indexOf(r.kind) >= 0) return r.color === 'g' ? 'Victory' : r.color === 'y' ? 'Victory with losses' : 'Defeat';
  if (r.kind === 'defense') return r.color === 'g' ? 'Defended, no losses' : r.color === 'y' ? 'Defended with losses' : 'Village was raided';
  if (r.kind === 'scout') return r.color === 'r' ? 'Scouts caught' : 'Scouting successful';
  if (r.kind === 'adventure') return r.color === 'r' ? 'Hero lost' : 'Adventure complete';
  return 'Notice';
}
function reportDetail(r) {
  var h = '<div class="rbody"><div class="rres c-' + r.color + '">' + repIcon(r) + '<b>' + resultLabel(r) + '</b><small class="muted">' + clock(r.t) + '</small></div>';
  if (r.att) h += reportSide(r.kind === 'defense' ? 'Attacker' : 'Attacker', { name: r.att.name, units: r.att.units, lost: r.att.lost, hero: r.att.hero }, r.kind === 'defense' ? 'enemy' : 'mine');
  (r.def || []).forEach(function (d, i) { h += reportSide(i ? 'Reinforcement' : 'Defender', d, r.kind === 'defense' ? 'mine' : 'enemy'); });
  if (r.loot) {
    var tot = r.loot.reduce(function (a, b) { return a + b; }, 0);
    h += '<div class="rloot"><span class="role">' + (r.kind === 'adventure' ? 'Found' : r.kind === 'defense' ? 'Stolen' : 'Bounty') + '</span>' + r.loot.map(function (x, i) { return '<span>' + ic(i) + '<b class="num">' + fmt(x) + '</b></span>'; }).join('') +
      (r.cap ? '<span class="cbar" title="Carry capacity used"><i style="width:' + Math.min(100, tot / r.cap * 100) + '%"></i></span><small class="num">' + fmt(tot) + ' / ' + fmt(r.cap) + '</small>' : '') + '</div>';
  }
  if (r.xp) h += '<div class="rloot"><span class="role">Experience</span><b class="num">+' + fmt(r.xp) + '</b></div>';
  if ((r.notes || []).length) h += '<ul class="rnotes">' + r.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
  return h + '</div>';
}
function viewReports() {
  var f = UI.rep;
  var list = S.reports.filter(function (r) { if (f === 'all') return r.kind !== 'farm'; if (f === 'farm') return r.kind === 'farm'; if (f === 'battle') return ['attack', 'raid', 'defense', 'scout'].indexOf(r.kind) >= 0; return ['info', 'adventure'].indexOf(r.kind) >= 0; });
  var btn = function (k, l) { return '<button class="ttab' + (f === k ? ' on' : '') + '" data-act="rf" data-f="' + k + '">' + l + '</button>'; };
  var h = '<div class="card repcard"><h2>Reports</h2><div class="ttabs">' + btn('all', 'All') + btn('battle', 'Offensive') + btn('farm', 'Farm raids') + btn('other', 'Other') + '</div><div class="row repacts"><button class="small" data-act="readall">Mark all as read</button><button class="small" data-act="clearrep" style="margin-left:auto">Delete these reports</button></div><div class="rlhead"><span>Subject:</span><span>Received</span></div>';
  if (!list.length) h += '<p class="muted">No reports.</p>';
  list.slice(0, 150).forEach(function (r) {
    var open = UI.openRep === r.id, tot = r.loot ? r.loot.reduce(function (a, b) { return a + b; }, 0) : 0;
    h += '<div class="rrow' + (open ? ' open' : '') + '"><button class="rline' + (r.read ? '' : ' unread') + '" data-act="openrep" data-id="' + r.id + '"><span class="rstripe c-' + r.color + '"></span>' + repIcon(r) + '<span class="rt-title">' + esc(r.title) + '</span>' + (tot ? '<span class="rt-loot num">' + ic(0) + fmt(tot) + '</span>' : '') + '<small class="muted num">' + clock(r.t) + '</small></button>';
    if (open) h += reportDetail(r);
    h += '</div>';
  });
  return '<div style="max-width:980px;margin:0 auto">' + h + '</div></div>';
}
function unitTable(side) { return reportSide('', side, 'enemy'); }

// ---------- animal strength and combat simulator ----------
function animalPower(an) {
  var ids = Object.keys(an || {}).filter(function (k) { return an[k] >= 1; });
  if (!ids.length) return '<p class="ok">No animals: safe to raid.</p>';
  var A = 0, DI = 0, DC = 0;
  var rows = ids.map(function (k) { var u = UNIT[k], n = Math.floor(an[k]); A += u.a * n; DI += u.di * n; DC += u.dc * n; return '<tr><td>' + uIcon(k) + ' ' + esc(u.name) + '</td><td class="n num">' + fmt(n) + '</td><td class="n num">' + u.a + '</td><td class="n num">' + u.di + '</td><td class="n num">' + u.dc + '</td></tr>'; }).join('');
  return '<div class="scroll"><table class="ptab"><tr><th>Animal</th><th class="n">Count</th><th class="n" title="Attack">' + sym('sword') + '</th><th class="n" title="Defence against infantry">' + sym('shield') + ' inf</th><th class="n" title="Defence against cavalry">' + sym('shield') + ' cav</th></tr>' + rows +
    '<tr class="tot"><td>Total strength</td><td class="n num">' + fmt(sumUnits(an)) + '</td><td class="n num">' + fmt(A) + '</td><td class="n num">' + fmt(DI) + '</td><td class="n num">' + fmt(DC) + '</td></tr></table></div><p class="muted" style="margin:4px 0 0"><small>Attack with infantry against the infantry defence, cavalry against the cavalry defence. Use the simulator to see your losses.</small></p>';
}
function simUnits() { return myUnits().filter(function (u) { return u.k !== 'settler'; }); }
function openSim(x, y, units, mode, hero) {
  var v = cur(), u = {};
  if (units && sumUnits(units)) u = copy(units);
  else { var pu = plannerUnit(v, UI.opu), p = raidPlan(v, x, y, pu); u[pu] = p.need && p.need !== Infinity ? p.need : Math.max(1, Math.floor(v.units[pu] || 10)); }
  UI.sim = { x: x, y: y, mode: mode || 'raid', u: u, hero: !!hero };
  UI.modal = { kind: 'sim' }; renderModal();
}
function simResultHtml() {
  var v = cur(), st = UI.sim, units = {};
  for (var k in st.u) if (+st.u[k] > 0) units[k] = Math.floor(+st.u[k]);
  if (!sumUnits(units) && !st.hero) return '<p class="muted">Enter some troops.</p>';
  var r = simulate(v, st.x, st.y, units, { mode: st.mode, hero: st.hero, wall: st.wall != null && st.wall !== '' ? +st.wall : null });
  var lostN = sumUnits(r.attLost), sentN = sumUnits(r.att), pct = sentN ? Math.round(lostN / sentN * 100) : 0;
  var verdict = !r.win ? '<div class="simv bad">You lose' + (r.raid ? ': about ' + pct + '% of your troops die' : ': every unit dies') + '</div>' : lostN ? '<div class="simv mid">You win, losing ' + fmt(lostN) + ' of ' + fmt(sentN) + ' (' + pct + '%)</div>' : '<div class="simv good">You win without losses</div>';
  var h = verdict + (r.known ? '' : '<p class="err">Defenders unknown: scout this target first, the result assumes it is empty.</p>');
  if (st.hero) h += '<p>' + (r.heroDies ? '<b class="err">Your hero would die</b> (needs ' + r.heroDmg + ' health, has ' + Math.floor(S.hero.health) + ').' : 'Your hero loses about <b>' + r.heroDmg + '</b> health (has ' + Math.floor(S.hero.health) + ').') + '</p>';
  h += '<div class="simsides">' + reportSide('You', { name: v.name, units: r.att, lost: r.attLost, hero: st.hero }, 'mine') + reportSide('Defender', { name: tileLabel(tileAt(st.x, st.y), st.x, st.y), units: r.def, lost: r.defLost }, 'enemy') + '</div>';
  h += '<p class="muted"><small>Attack strength ' + fmt(r.A) + ' against defence ' + fmt(r.D) + (r.wall ? ' (wall level ' + r.wall + ')' : '') + '. Survivors can carry ' + fmt(r.carry) + '. ' + (r.raid ? 'A raid never wipes out the loser completely; a normal attack is all or nothing for the side that loses.' : 'In a normal attack the losing side loses everything.') + '</small></p>';
  var pu = Object.keys(units)[0];
  if (pu && UNIT[pu].a > 0 && r.known) { var need = unitsToWin(v, pu, r.def, r.wall, tileAt(st.x, st.y) && tileAt(st.x, st.y).t === 'oasis' ? 0 : 10, 0.05); if (need && need !== Infinity) h += '<p><small>To win a raid with at most 5% losses you need about <b>' + fmt(need) + ' ' + esc(UNIT[pu].name) + '</b>.</small></p>'; }
  return h;
}
function modalSim() {
  var v = cur(), st = UI.sim, t = tileAt(st.x, st.y);
  var h = '<h2>Combat simulator</h2><p class="muted">Target: <b>' + esc(tileLabel(t, st.x, st.y)) + '</b> · ' + dist(v.x, v.y, st.x, st.y).toFixed(1) + ' fields from ' + esc(v.name) + '. Nothing is sent; this only predicts the fight.</p>';
  h += '<div class="row" style="margin-bottom:8px"><button class="small' + (st.mode === 'raid' ? '' : ' ghost') + '" data-act="simmode" data-m="raid">Raid</button><button class="small' + (st.mode === 'attack' ? '' : ' ghost') + '" data-act="simmode" data-m="attack">Normal attack</button>' +
    (t && t.t !== 'oasis' ? '<label class="row" style="gap:4px;margin-left:auto">Wall level <input type="number" min="0" max="20" class="simf" data-f="wall" value="' + (st.wall != null ? st.wall : (t.wall || 0)) + '" style="width:4.5em"></label>' : '') + '</div>';
  if (t && t.t === 'oasis' && !t.owner) h += '<details><summary>Animal strength</summary>' + animalPower(t.an) + '</details>';
  h += '<div class="simgrid">' + simUnits().map(function (u) { return '<label class="siminp" title="' + esc(u.name) + '">' + uIcon(u.id, 'ui rt') + '<span>' + esc(u.name) + '<small class="muted"> (' + fmt(Math.floor(v.units[u.id] || 0)) + ' home)</small></span><input type="number" min="0" class="simf" data-u="' + u.id + '" value="' + (st.u[u.id] || '') + '"></label>'; }).join('') + '</div>';
  h += '<label class="row" style="margin:8px 0"><input type="checkbox" class="simf" data-f="hero"' + (st.hero ? ' checked' : '') + ' style="min-height:0;width:20px;height:20px"> Include the hero (strength ' + fmt(heroStrength()) + ', ' + Math.floor(S.hero.health) + '% health)</label>';
  h += '<div id="simout">' + simResultHtml() + '</div><div class="row" style="margin-top:8px"><button data-act="simsend">Use these troops in the rally point</button></div>';
  return h;
}

// ---------- empire ----------
function empireBonusCard() {
  var v = cur(), sel = UI.ebk || 'rec', st = ebState();
  var rows = Object.keys(EBONUS).map(function (k) {
    var b = EBONUS[k], l = ebLevel(k), d = st[k] || 0, lo = l ? EB_COST[l - 1] : 0, hi = EB_COST[Math.min(4, l)], pct = l >= 5 ? 100 : (d - lo) / (hi - lo) * 100;
    return '<tr><td><b>' + b.name + '</b><br><small class="muted">' + (l ? b.d(l) : 'Not unlocked') + (l < 5 ? ' · next: ' + b.d(l + 1).replace(/^[^0-9+]*/, '') : '') + '</small></td><td class="n"><span class="pill' + (l ? ' gold' : '') + '">' + l + ' / 5</span></td><td style="min-width:150px"><div class="cbar" style="width:100%"><i style="width:' + pct + '%"></i></div><small class="muted num">' + fmt(d) + ' / ' + fmt(l >= 5 ? EB_COST[4] : hi) + '</small></td></tr>';
  }).join('');
  var fa = UI.ebres || [0, 0, 0, 0];
  return '<div class="card"><h2>Empire bonuses</h2><p class="muted">Your own version of the alliance bonuses. Donate resources from any village to unlock up to 5 levels of each. Levels need ' + EB_COST.map(function (c) { return fmt(c); }).join(' / ') + ' resources in total.</p><div class="scroll"><table>' + rows + '</table></div>' +
    '<h3>Donate from ' + esc(v.name) + '</h3><div class="row"><label>To <select data-chg="ebk">' + Object.keys(EBONUS).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + EBONUS[k].name + '</option>'; }).join('') + '</select></label></div>' +
    '<div class="row" style="margin-top:6px">' + [0, 1, 2, 3].map(function (r) { return '<label class="row" style="gap:4px">' + ic(r) + '<input type="number" min="0" class="ebin" data-r="' + r + '" value="' + (fa[r] || '') + '" placeholder="' + fmt(v.res[r]) + '" style="width:7em"></label>'; }).join('') + '</div>' +
    '<div class="row" style="margin-top:8px"><button data-act="ebdon">Donate</button><button class="small ghost" style="color:var(--ink)" data-act="ebmax">Fill in everything</button></div></div>';
}
function protCard() {
  if (!isProtected()) return '<div class="card" id="protcard"><h2>Beginner protection</h2><p class="muted">Protection has ended. Villages and Natars can be attacked now.</p></div>';
  return '<div class="card" id="protcard"><h2>Beginner protection</h2><p>Protected for ' + tm(S.protectionEnd) + '. Until then you can raid oases and go on adventures, but not attack villages or Natars.</p>' +
    (S.protExtended ? '<p class="muted">Already extended once.</p>' : '<button data-act="extprot">Extend by 3 days</button> <small class="muted">One time only.</small>') + msgHtml() + '</div>';
}
function viewEmpire() {
  var rows = S.villages.map(function (v) {
    var p = production(v);
    return '<tr><td><button class="small ghost" style="color:var(--ink)" data-act="switch" data-vid="' + v.id + '">' + esc(v.name) + '</button></td><td class="num">(' + v.x + '|' + v.y + ')</td><td class="n num">' + fmt(p.pop) + '</td>' + [0, 1, 2, 3].map(function (r) { return '<td class="n num">' + fmt(v.res[r]) + '<br><small class="muted">' + (p.net[r] >= 0 ? '+' : '') + fmt(p.net[r]) + '</small></td>'; }).join('') + '<td class="n num">' + fmt(sumUnits(v.units)) + '</td></tr>';
  }).join('');
  var next = CP_NEEDED[S.villages.length + 1];
  var ww = S.villages.filter(function (v) { return v.ww; }).map(function (v) { return esc(v.name) + ': level ' + v.b[41].lvl; }).join(', ');
  var st = S.settings;
  var h = '<div class="card"><h2>' + esc(S.player) + ' of the ' + tribe().name + '</h2><div class="scroll"><table><tr><th>Village</th><th></th><th class="n">Pop.</th><th class="n">' + ic(0) + '</th><th class="n">' + ic(1) + '</th><th class="n">' + ic(2) + '</th><th class="n">' + ic(3) + '</th><th class="n">Troops</th></tr>' + rows + '</table></div>' +
    '<p>Total population <b>' + fmt(totalPop()) + '</b>. Culture points <b>' + fmt(S.cp) + '</b> (+' + fmt(totalCpRate()) + ' per day)' + (next ? '; village ' + (S.villages.length + 1) + ' needs <b>' + fmt(next) + '</b>' : '') + '.</p></div>';
  h += protCard() + empireBonusCard();
  h += '<div class="card"><h2>The Natars</h2>' + (S.won ? '<p class="ok">You completed the Wonder of the World on ' + clock(S.won) + '. The realm is yours. You can keep playing.</p>' : '') +
    (S.endgame ? '<p>The Natars woke on ' + clock(S.endgame.started) + '. Construction plans held: <b>' + S.plans + '</b>. ' + (ww ? 'Wonder: ' + ww + '.' : 'Conquer a Wonder site with a chief to start building.') + '</p>' :
      '<p>The Natars sleep until your empire reaches <b>' + fmt(st.endgamePop) + '</b> population or day <b>' + st.endgameDays + '</b> of the game (now day ' + Math.floor((Date.now() - S.created) / DAY + 1) + '). Then Wonder sites appear and they start attacking.</p><button class="small red" data-act="askend">Wake them now</button>') + '</div>';
  var gm = S.settings.goldMode;
  h += '<div class="card"><h2>' + coin() + ' Gold</h2><p class="goldbig num">' + (unlimitedGold() ? 'Unlimited' : fmt(S.gold)) + '</p>' +
    '<p>Gold is earned by playing and can never be bought. <b>Earn it from</b>: every quest step (5 to 30), daily chests (10 to 40), a daily bonus of 10, adventures (sometimes), and 50 for each artefact you capture.</p>' +
    '<p><b>Spend it on</b>: finishing all constructions in a village right away (' + GOLD_FINISH + ', however long they have left), research and smithy upgrades (' + GOLD_FINISH + ' each). Troop training cannot be sped up, the NPC trader (' + GOLD_NPC + '), +25% production of one resource for 24 hours in all villages (' + GOLD_BONUS + '), waking a captured artefact (' + GOLD_WAKE + ') and rerolling the Artefact of the Fool (' + GOLD_FOOL + ').</p>' +
    '<div class="row"><label>Gold income <select data-chg="goldmode">' + [[1, 'Normal'], [2, 'Double'], [5, 'Five times'], ['inf', 'Unlimited (sandbox)']].map(function (o) { return '<option value="' + o[0] + '"' + (String(gm) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div></div>';
  h += '<div class="card"><h2>Settings</h2>' +
    '<label class="row"><input type="checkbox" data-act="setraids"' + (st.npcRaids ? ' checked' : '') + ' style="min-height:0;width:20px;height:20px"> Natar border raids before the endgame (after your protection ends)</label>' +
    '<div class="row" style="margin-top:8px"><label>Wake the Natars at population <input type="number" min="200" step="100" data-chg="endpop" value="' + st.endgamePop + '"></label><label>or on day <input type="number" min="3" data-chg="enddays" value="' + st.endgameDays + '"></label></div>' +
    (S.artReleased ? '' : '<div class="row" style="margin-top:8px"><label>Release artefacts at population <input type="number" min="100" step="100" data-chg="artpop" value="' + st.artPop + '"></label><label>or on day <input type="number" min="1" data-chg="artdays" value="' + st.artDays + '"></label></div>') +
    '<h3>Saving</h3><p id="savestate">' + saveText() + '</p><p class="muted">The game also keeps going while this page is closed; everything that happened is worked out when you come back.</p>' +
    '<details><summary>Back up or restore</summary><p><button class="small" data-act="export">Show save code</button> <button class="small ghost" style="color:var(--ink)" data-act="copy">Copy</button></p><textarea id="savebox" aria-label="Save code" placeholder="Paste a save code here to restore it"></textarea><p><button class="small" data-act="import">Load this save code</button></p></details>' +
    '<h3>Start over</h3><button class="red" data-act="asknew">New game</button>' + msgHtml() + '</div>';
  return '<div style="max-width:980px;margin:0 auto">' + h + '</div>';
}

// ---------- start screen ----------
var pick = { tribe: 'teutons' };
function renderStart() {
  $('top').innerHTML = '<div class="top-in"><div class="brandrow"><span class="brand">Dominion</span><span style="color:#e8f0d8">Solo edition · 3x speed</span></div></div>'; $('bnav').innerHTML = ''; if ($('side')) $('side').innerHTML = '';
  $('main').innerHTML = '<div class="start"><h1 style="font-size:clamp(32px,6vw,52px);color:#3b5d1e;margin:10px 0 6px">Found your village</h1><p style="max-width:62ch">A single-player realm with the classic rules: 18 resource fields, oases full of animals, abandoned villages to farm, a hero to send on adventures and the Natars waiting for the endgame. It runs in real time at 3x speed and keeps going while you are away. ' + (UI.cloud === 'checking' ? '<b>Checking your account for a saved game…</b>' : '') + '</p>' +
    '<div class="tribes">' + Object.keys(TRIBES).map(function (k) { var t = TRIBES[k]; return '<button class="tribe' + (pick.tribe === k ? ' on' : '') + '" data-act="pick" data-t="' + k + '"><h3>' + t.name + '</h3><p style="margin:0 0 8px">' + t.blurb + '</p><small class="muted">' + t.units.slice(0, 6).map(function (u) { return u.name; }).join(', ') + '</small></button>'; }).join('') + '</div>' +
    '<div class="card"><div class="row"><label>Your name <input id="pname" maxlength="24" value="Commander"></label><label>Village name <input id="vname0" maxlength="30" value="Capital"></label><button data-act="begin"' + (UI.cloud === 'checking' ? ' disabled' : '') + '>Start the game</button></div><p class="muted" style="margin:8px 0 0">Beginner protection lasts ' + PROTECTION_HOURS + ' hours.</p></div></div>';
  $('modal').innerHTML = '';
}

// ---------- render ----------
var pending = false;
function render() {
  if (!S) return renderStart();
  var v = cur();
  renderTop();
  var html;
  switch (UI.tab) {
    case 'fields': html = viewFields(v); break;
    case 'village': html = viewVillage(v); break;
    case 'map': html = viewMap(v); break;
    case 'rally': html = viewRally(v); break;
    case 'farm': html = viewFarm(v); break;
    case 'hero': html = viewHero(); break;
    case 'reports': html = viewReports(); break;
    case 'culture': html = viewCulture(); break;
    case 'arts': html = viewArts(v); break;
    case 'quests': html = viewQuests(v); break;
    default: html = viewEmpire();
  }
  $('main').innerHTML = html;
  renderMore();
  if (UI.tab === 'map') drawMini();
  renderModal();
  pending = false;
}
function typing() { var a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') && a.id !== 'vsel'; }
function softRender() { if (typing()) pending = true; else render(); }
document.addEventListener('focusout', function () { setTimeout(function () { if (pending && !typing()) render(); }, 50); });

// ---------- actions ----------
function num(id) { var el = $(id); return el ? Math.max(0, Math.floor(+el.value || 0)) : 0; }
function done(why, okMsg) { if (why) flash(why); else flash(okMsg || null, true); if (!why && !okMsg) UI.msg = null; saveLocal(); render(); soonCloud(); }
var cloudTimer = null;
function soonCloud() { if (!cloud.db) return; clearTimeout(cloudTimer); cloudTimer = setTimeout(function () { saveCloud(); }, 15000); }
var A = {
  tab: function (d) { UI.tab = d.tab; UI.modal = null; UI.msg = null; UI.more = false; render(); window.scrollTo(0, 0); },
  more: function () { UI.more = !UI.more; renderMore(); },
  moreclose: function (d, el, ev) { if (ev.target === el) { UI.more = false; renderMore(); } },
  field: function (d) { UI.msg = null; UI.modal = { kind: 'field', i: +d.i }; renderModal(); },
  slot: function (d) { UI.msg = null; UI.modal = { kind: 'slot', s: +d.s }; renderModal(); },
  close: function () { UI.modal = null; UI.msg = null; renderModal(); },
  backdrop: function (d, el, ev) { if (ev.target === el) A.close(); },
  up: function (d) { var v = cur(); done(enqueue(v, d.k, +d.s)); },
  newb: function (d) { var v = cur(); var why = enqueue(v, 'b', +d.s, d.id); if (!why) UI.modal = { kind: 'slot', s: +d.s }; done(why); },
  cancel: function (d) { done(cancelBuild(cur(), +d.q)); },
  trmax: function (d) { var el = $('tr-' + d.u + (d.g ? '-g' : '')); if (el) el.value = d.max; },
  train: function (d) { var g = !!d.g, n = num('tr-' + d.u + (g ? '-g' : '')); done(train(cur(), d.u, n, g), n ? 'Training ' + n + ' ' + UNIT[d.u].name : null); },
  research: function (d) { done(startResearch(cur(), d.u)); },
  simopen: function (d) { openSim(+d.x, +d.y); },
  simrally: function () { var f = UI.send, x = parseInt(f.x, 10), y = parseInt(f.y, 10); if (isNaN(x) || isNaN(y)) return done('Enter coordinates first'); var u = {}; for (var k in f.u) if (+f.u[k] > 0) u[k] = +f.u[k]; openSim(x, y, u, f.type === 'attack' ? 'attack' : 'raid', f.hero); },
  simfarm: function (d) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }), en = fl.entries.find(function (e) { return e.id === +d.e; }); openSim(en.x, en.y, en.u, 'raid'); },
  simmode: function (d) { UI.sim.mode = d.m; renderModal(); },
  simsend: function () { var st = UI.sim; UI.send = { x: String(st.x), y: String(st.y), type: st.mode === 'attack' ? 'attack' : 'raid', u: copy(st.u), hero: st.hero && heroAt(cur().id), cages: 0 }; UI.modal = null; UI.tab = 'rally'; UI.msg = null; render(); window.scrollTo(0, 0); },
  fstop: function (d, el) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }); fl.stopOnLoss = el.checked; done(); },
  npcup: function (d) { var v = cur(), info = upgradeInfo(v, d.k, +d.s); var e = npcFor(v, info.cost); if (e) return done(e); done(enqueue(v, d.k, +d.s), 'Resources exchanged, construction started'); },
  npcnewb: function (d) { var v = cur(), e = npcFor(v, buildCost('b', d.id, 1)); if (e) return done(e); var why = enqueue(v, 'b', +d.s, d.id); if (!why) UI.modal = { kind: 'slot', s: +d.s }; done(why, 'Resources exchanged, construction started'); },
  npcres: function (d) { var v = cur(), e = npcFor(v, researchCost(d.u)); if (e) return done(e); done(startResearch(v, d.u), 'Resources exchanged, research started'); },
  npcsmith: function (d) { var v = cur(), e = npcFor(v, smithCost(d.u, v.smith[d.u] || 0)); if (e) return done(e); done(startSmith(v, d.u), 'Resources exchanged, upgrade started'); },
  smith: function (d) { done(startSmith(cur(), d.u)); },
  celebrate: function (d) { done(startCelebration(d.vid ? vById(+d.vid) : cur(), d.k), 'Celebration started'); },
  market: function () { var v = cur(), to = vById(+$('mk-to').value); done(sendResources(v, to, [0, 1, 2, 3].map(function (r) { return num('mk-' + r); })), 'Merchants are on their way'); },
  npceven: function () { var v = cur(), tot = Math.floor(v.res.reduce(function (a, b) { return a + b; }, 0)), cap = capacity(v); var each = Math.floor(tot / 4); [0, 1, 2, 3].forEach(function (r) { $('npc-' + r).value = Math.min(cap[r], r === 3 ? tot - each * 3 : each); }); npcLeft(); },
  npc: function () { var v = cur(); var target = [0, 1, 2, 3].map(function (r) { return num('npc-' + r); }); var have = v.res.reduce(function (a, b) { return a + b; }, 0), want = target.reduce(function (a, b) { return a + b; }, 0); if (want < have && want > have - 3) target[3] += have - want; done(npcTrade(v, target), 'Resources redistributed'); },
  rename: function () { var v = cur(), n = $('vname').value.trim(); if (n) v.name = n.slice(0, 30); done(null, 'Renamed'); },
  release: function (d) { var t = tileAt(+d.x, +d.y); if (t && t.owner === cur().id) { t.owner = null; t.an = {}; t.res = [0, 0, 0, 0]; t.last = S.now; } done(null, 'Oasis released'); },
  "switch": function (d) { UI.vid = +d.vid; UI.mx = null; UI.sel = null; UI.tab = UI.tab === 'map' ? 'fields' : UI.tab; render(); },
  incoming: function (d) { UI.vid = +d.vid; UI.tab = 'rally'; render(); },
  tile: function (d) { UI.sel = { x: +d.x, y: +d.y }; UI.msg = null; render(); },
  zoom: function (d) { UI.mz = +d.z; render(); },
  mfilt: function (d) { UI.mf = d.f; render(); },
  pan: function (d) { UI.mx = Math.max(-MAP_R, Math.min(MAP_R, UI.mx + +d.dx)); UI.my = Math.max(-MAP_R, Math.min(MAP_R, UI.my + +d.dy)); render(); },
  jump: function () { UI.mx = Math.max(-MAP_R, Math.min(MAP_R, +$('gx').value || 0)); UI.my = Math.max(-MAP_R, Math.min(MAP_R, +$('gy').value || 0)); UI.sel = { x: UI.mx, y: UI.my }; render(); },
  home: function () { var v = cur(); UI.mx = v.x; UI.my = v.y; render(); },
  "goto": function (d) { UI.tab = 'map'; UI.modal = null; UI.mx = +d.x; UI.my = +d.y; UI.sel = { x: +d.x, y: +d.y }; render(); },
  prep: function (d) {
    var v = cur(); UI.send = { x: d.x, y: d.y, type: d.type, u: {}, hero: false, cages: 0 };
    if (d.type === 'settle') UI.send.u[myUnits()[9].id] = 3;
    if (d.type === 'scout') { var sc = myUnits().find(function (u) { return u.k === 'scout'; }); if (sc) UI.send.u[sc.id] = Math.min(5, Math.floor(v.units[sc.id] || 0)) || ''; }
    UI.tab = 'rally'; UI.msg = null; render(); window.scrollTo(0, 0);
  },
  prepart: function (d) { A.prep({ type: 'attack', x: d.x, y: d.y }); UI.send.hero = heroAt(cur().id); render(); },
  sall: function (d) { var v = cur(); UI.send.u[d.u] = Math.floor(v.units[d.u] || 0); render(); },
  send: function () {
    var v = cur(), f = UI.send, u = {};
    for (var k in f.u) if (+f.u[k] > 0) u[k] = Math.floor(+f.u[k]);
    var why = sendTroops(v, parseInt(f.x, 10), parseInt(f.y, 10), u, f.type, { hero: f.hero, cages: +f.cages || 0 });
    if (!why) { UI.send = { x: f.x, y: f.y, type: f.type, u: {}, hero: false, cages: 0 }; }
    done(why, why ? null : 'Troops sent');
  },
  recall: function (d) { var host = vById(+d.host); if (host) recallSupport(host, +d.from); done(null, 'Troops are heading home'); },
  addfarm: function (d) {
    var v = cur(), fl = S.farmLists.find(function (f) { return f.vid === v.id; });
    if (!fl) { fl = { id: nid(), vid: v.id, name: 'Main list', entries: [], auto: false, secs: 300 }; S.farmLists.push(fl); }
    if (fl.entries.some(function (e) { return e.x === +d.x && e.y === +d.y; })) return done('Already in ' + fl.name);
    var pu = plannerUnit(v, fl.pu), p = raidPlan(v, +d.x, +d.y, pu), u = {};
    u[pu] = p.need && p.need !== Infinity ? p.need : Math.max(10, p.carry || 10);
    fl.entries.push({ id: nid(), x: +d.x, y: +d.y, u: u });
    done(null, 'Added to ' + fl.name + ' with ' + u[pu] + ' ' + UNIT[pu].name + (p.need == null ? ' (scout it to check the defenders)' : ''));
  },
  newlist: function () { var v = cur(), n = $('flname').value.trim() || 'List ' + (S.farmLists.length + 1); S.farmLists.push({ id: nid(), vid: v.id, name: n.slice(0, 30), entries: [], auto: false, secs: 300 }); done(null, 'List created'); },
  fdel: function (d) { var id = +d.fl; S.farmLists = S.farmLists.filter(function (f) { return f.id !== id; }); removeEvents(function (e) { return e.type === 'farm' && e.fl === id; }); done(null, 'List deleted'); },
  fsend: function (d) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }); var r = sendFarmList(fl); done(null, 'Sent ' + r.sent + ' raid' + (r.sent === 1 ? '' : 's') + (r.skipped ? ', skipped ' + r.skipped + ' (troops busy or missing)' : '')); },
  fauto: function (d, el) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }); fl.auto = el.checked; if (fl.auto) sendFarmList(fl); scheduleFarm(fl); done(null, fl.auto ? 'Auto-send on: raids go out now and every ' + secsText(farmSecs(fl)) : 'Auto-send off'); },
  feadd: function (d) {
    var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }), fa = UI.fadd[fl.id] || {};
    var x = parseInt(fa.x, 10), y = parseInt(fa.y, 10), u = {};
    raidUnits().forEach(function (un) { if (+fa[un.id] > 0) u[un.id] = Math.floor(+fa[un.id]); });
    if (isNaN(x) || isNaN(y) || !inMap(x, y)) return done('Enter coordinates on the map');
    if (!sumUnits(u)) return done('Enter troops for this target');
    var t = tileAt(x, y); if (!t || t.t === 'village' || (t.t === 'oasis' && t.owner)) return done('Nothing to raid there');
    fl.entries.push({ id: nid(), x: x, y: y, u: u }); done(null, 'Target added');
  },
  fquick: function (d) {
    var v = cur(), fl = S.farmLists.find(function (f) { return f.id === +d.fl; }), fa = UI.fadd[fl.id] || {}, u = {};
    raidUnits().forEach(function (un) { if (+fa[un.id] > 0) u[un.id] = Math.floor(+fa[un.id]); });
    if (!sumUnits(u)) return done('Type the troops to send per target in the Add target row first');
    var have = {}; fl.entries.forEach(function (e) { have[key(e.x, e.y)] = 1; });
    var c = [];
    for (var k in S.tiles) { var t = S.tiles[k]; if (have[k]) continue; if (d.what === 'inactive' ? t.t === 'inactive' : (t.t === 'oasis' && !t.owner)) { var p = k.split(','); c.push({ x: +p[0], y: +p[1], d: dist(v.x, v.y, +p[0], +p[1]) }); } }
    c.sort(function (a, b) { return a.d - b.d; });
    c.slice(0, 10).forEach(function (t) { fl.entries.push({ id: nid(), x: t.x, y: t.y, u: copy(u) }); });
    done(null, 'Added ' + Math.min(10, c.length) + ' targets');
  },
  fetoggle: function (d) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }), en = fl.entries.find(function (e) { return e.id === +d.e; }); en.off = !en.off; if (!en.off) en.lost = null; done(); },
  fedel: function (d) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }); fl.entries = fl.entries.filter(function (e) { return e.id !== +d.e; }); done(); },
  ptp: function (d) { var p = UI.pend || (UI.pend = { str: 0, off: 0, def: 0, res: 0 }), sum = p.str + p.off + p.def + p.res; if (sum < S.hero.free && S.hero.pts[d.k] + p[d.k] < 100) p[d.k]++; render(); },
  ptm: function (d) { var p = UI.pend; if (p && p[d.k] > 0) p[d.k]--; render(); },
  ptreset: function () { UI.pend = null; render(); },
  ptsave: function () { var p = UI.pend || {}, why = null; ['str', 'off', 'def', 'res'].forEach(function (k) { for (var i = 0; i < (p[k] || 0) && !why; i++) why = spendPoint(k); }); UI.pend = null; done(why, 'Attributes saved'); },
  oint: function () { done(useOintment(num('oint')), 'Healed'); },
  cons: function (d) { done(useConsumable(d.k, num('cn-' + d.k) || 1), 'Used ' + CONSUMABLES[d.k].name); },
  eq: function (d) { done(equip(+d.id), 'Equipped'); },
  uneq: function (d) { done(unequip(d.s)); },
  sell: function (d) { var it = S.hero.bag.find(function (x) { return x.id === +d.id; }), g = it ? itemGold(it) : 0; done(sellItem(+d.id), 'Sold for ' + g + ' gold'); },
  swfill: function () { var m = stashWithdraw(cur(), null), n = m[0] + m[1] + m[2] + m[3]; done(n ? null : 'No room in ' + cur().name, n ? 'Moved ' + fmt(n) + ' into ' + cur().name + (stashTotal() ? '; the rest stays with the hero (storage full)' : '') : null); },
  swmove: function () { var m = stashWithdraw(cur(), [0, 1, 2, 3].map(function (r) { return num('sw-' + r); })), n = m[0] + m[1] + m[2] + m[3]; done(n ? null : 'Nothing moved (enter amounts, or storage is full)', n ? 'Moved ' + fmt(n) + ' into ' + cur().name : null); },
  fpreset: function (d) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }); fl.secs = +d.s; if (fl.auto) scheduleFarm(fl); done(); },
  feuse: function (d) { var fl = S.farmLists.find(function (f) { return f.id === +d.fl; }), en = fl.entries.find(function (e) { return e.id === +d.e; }); en.u = {}; en.u[d.u] = +d.n; done(null, 'Troops updated'); },
  feuseall: function (d) {
    var v = cur(), fl = S.farmLists.find(function (f) { return f.id === +d.fl; }), n = 0;
    fl.entries.forEach(function (en) { var p = raidPlan(v, en.x, en.y, d.u); if (p.need != null && p.need !== Infinity) { en.u = {}; en.u[d.u] = p.need; n++; } });
    done(null, 'Updated ' + n + ' target' + (n === 1 ? '' : 's') + (n < fl.entries.length ? '; scout the others first' : ''));
  },
  ohide: function (d, el) { UI.ohide = el.checked; render(); },
  onever: function (d, el) { UI.onever = el.checked; render(); },
  oempty: function (d, el) { UI.oempty = el.checked; render(); },
  oadd: function (d) { var r = addOases([[+d.x, +d.y]], d.u); done(r.why, r.why ? null : 'Added to ' + r.name); },
  oaddall: function (d) { var r = addOases(UI.oshown || [], d.u); done(r.why, r.why ? null : 'Added ' + r.n + ' oases to ' + r.name); },
  ebdon: function () { var res = [0, 1, 2, 3].map(function (r) { var el = document.querySelector('.ebin[data-r="' + r + '"]'); return el ? +el.value || 0 : 0; }); var why = ebDonate(cur(), UI.ebk || 'rec', res); if (!why) UI.ebres = null; done(why, 'Donated to ' + EBONUS[UI.ebk || 'rec'].name); },
  ebmax: function () { var v = cur(); UI.ebres = v.res.map(function (x) { return Math.floor(x); }); render(); },
  cfsearch: function () { var o = UI.cf; o.x = Math.round(+$('cfx').value || 0); o.y = Math.round(+$('cfy').value || 0); UI.cfres = findCroppers(o); render(); },
  extprot: function () { done(extendProtection(), 'Beginner protection extended by 3 days'); },
  revive: function () { done(heroRevive(vById(UI.rvid) || cur()), 'Your hero is being revived'); },
  reviveNpc: function () { var v = vById(UI.rvid) || cur(), why = npcFor(v, reviveCost(v)); done(why || heroRevive(v), 'Resources exchanged; your hero is being revived'); },
  adv: function (d) { var a = S.adventures.find(function (x) { return x.id === d.id; }); done(a ? startAdventure(a) : 'That adventure has expired', 'Your hero set out'); },
  rf: function (d) { UI.rep = d.f; UI.openRep = null; render(); },
  openrep: function (d) { var id = +d.id, r = S.reports.find(function (x) { return x.id === id; }); if (r) r.read = true; UI.openRep = UI.openRep === id ? null : id; render(); },
  readall: function () { S.reports.forEach(function (r) { r.read = true; }); render(); },
  clearrep: function () { var f = UI.rep; S.reports = S.reports.filter(function (r) { if (f === 'all') return r.kind === 'farm'; if (f === 'farm') return r.kind !== 'farm'; if (f === 'battle') return ['attack', 'raid', 'defense', 'scout'].indexOf(r.kind) < 0; return ['info', 'adventure'].indexOf(r.kind) < 0; }); done(); },
  setraids: function (d, el) { S.settings.npcRaids = el.checked; done(null, 'Saved'); },
  askend: function () { UI.modal = { kind: 'confirm', title: 'Wake the Natars?', text: 'Wonder sites appear right away and the Natars start attacking your villages every 8 to 16 hours. This cannot be undone.', yes: 'Wake them', act: 'doend' }; renderModal(); },
  doend: function () { UI.modal = null; if (!S.endgame) startEndgame(); done(null, 'The Natars are awake'); },
  asknew: function () { UI.modal = { kind: 'confirm', title: 'Start a new game?', text: 'Your current realm will be deleted from this browser and your account. Copy the save code first if you want to keep it.', yes: 'Delete and start over', act: 'donew' }; renderModal(); },
  donew: function () {
    UI.modal = null; S = null; try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
    render();
    // wipe the account save, then reload so the new game always starts on the latest version
    Promise.race([wipeCloud(), new Promise(function (r) { setTimeout(r, 4000); })]).then(function () { try { location.reload(); } catch (e) { } });
  },
  finb: function (d) { done(finishBuild(cur(), +d.q)); },
  finall: function () { done(finishAllBuilds(cur()), 'All constructions finished'); },
  finr: function () { done(finishResearch(cur())); },
  fins: function () { done(finishSmith(cur())); },
  bonus: function (d) { done(buyBonus(+d.r), '+25% ' + RES_NAME[+d.r] + ' for 24 more hours'); },
  wake: function (d) { done(wakeArtifact(+d.id), 'The artefact is awake'); },
  reroll: function (d) { done(rerollFool(+d.id), 'The Fool shows a new face'); },
  mead: function () { done(startMead(cur()), 'The mead is flowing'); },
  claimq: function (d) { var r = claimQuest(cur(), d.id); done(typeof r === 'string' ? r : null, typeof r === 'string' ? null : 'Reward collected' + (r.notes.length ? ': ' + r.notes.join(', ') : '')); },
  chest: function (d) { var r = claimChest(cur(), +d.c); done(typeof r === 'string' ? r : null, typeof r === 'string' ? null : 'Chest opened' + (r.notes.length ? ': ' + r.notes.join(', ') : '')); },
  qcat: function (d) { UI.qcat = d.c; UI.msg = null; render(); },
  askart: function () { UI.modal = { kind: 'confirm', title: 'Release the artefacts now?', text: 'The Natars place their artefact treasuries on the map right away, defended according to your current size.', yes: 'Release them', act: 'doart' }; renderModal(); },
  doart: function () { UI.modal = null; if (!S.artReleased) spawnArtifacts(); done(null, 'Artefacts released'); },
  "export": function () { $('savebox').value = JSON.stringify(S); },
  copy: function () { var t = $('savebox'); if (!t.value) t.value = JSON.stringify(S); try { navigator.clipboard.writeText(t.value).then(function () { flash('Copied', true); render(); }, function () { t.select(); }); } catch (e) { t.select(); } },
  "import": function () {
    try { var o = JSON.parse($('savebox').value); if (!o || !o.villages || !o.tiles) throw 0; S = o; afterLoad(); saveLocal(); saveCloud(); UI.tab = 'fields'; done(null, 'Save loaded'); }
    catch (e) { done('That is not a valid save code'); }
  },
  pick: function (d) { pick.tribe = d.t; renderStart(); },
  begin: function () {
    newGame(pick.tribe, $('pname').value.trim().slice(0, 24) || 'Commander', $('vname0').value.trim().slice(0, 30) || 'Capital');
    migrate(); UI.vid = S.villages[0].id; UI.tab = 'fields'; UI.booting = false; saveLocal(); saveCloud(); render();
  }
};
function addOases(list, uid) {
  var v = cur(), sel = $('olist'), fl = sel ? S.farmLists.find(function (f) { return f.id === +sel.value; }) : null;
  if (!fl) { fl = { id: nid(), vid: v.id, name: 'Oases', entries: [], auto: false, secs: 300 }; S.farmLists.push(fl); }
  UI.olist = fl.id;
  var n = 0;
  list.forEach(function (c) {
    if (fl.entries.some(function (e) { return e.x === c[0] && e.y === c[1]; })) return;
    var p = raidPlan(v, c[0], c[1], uid); if (p.need == null || p.need === Infinity) return;
    var u = {}; u[uid] = Math.max(1, p.need); fl.entries.push({ id: nid(), x: c[0], y: c[1], u: u }); n++;
  });
  return { n: n, name: fl.name, why: n ? null : 'Nothing new to add' };
}
var CHG = {
  fsecs: function (el) { var fl = S.farmLists.find(function (f) { return f.id === +el.dataset.fl; }); fl.secs = Math.max(10, Math.floor(+el.value || 60)); if (fl.auto) scheduleFarm(fl); done(); },
  fpu: function (el) { var fl = S.farmLists.find(function (f) { return f.id === +el.dataset.fl; }); fl.pu = el.value; done(); },
  opu: function (el) { UI.opu = el.value; render(); },
  ofr: function (el) { UI.ofr = +el.value; render(); },
  restype: function (el) { S.hero.resType = el.value === 'all' ? 'all' : +el.value; done(); },
  endpop: function (el) { S.settings.endgamePop = Math.max(200, +el.value || 2000); done(null, 'Saved'); },
  ebk: function (el) { UI.ebk = el.value; render(); },
  cf: function (el) { var o = UI.cf, f = el.dataset.f; if (f === 'min') o.min = +el.value; else if (f === 'unocc') o.unocc = el.checked; else o[f] = el.value; },
  rvid: function (el) { UI.rvid = +el.value; render(); },
  vtype: function (el) { UI.vt = el.value || null; render(); },
  vsort: function (el) { UI.vsort = el.value; render(); },
  vmin: function (el) { UI.vmin = +el.value || 0; render(); },
  goldmode: function (el) { S.settings.goldMode = el.value === 'inf' ? 'inf' : +el.value; done(null, 'Saved'); },
  artpop: function (el) { S.settings.artPop = Math.max(100, +el.value || 800); done(null, 'Saved'); },
  artdays: function (el) { S.settings.artDays = Math.max(1, +el.value || 10); done(null, 'Saved'); },
  enddays: function (el) { S.settings.endgameDays = Math.max(3, +el.value || 30); done(null, 'Saved'); }
};
document.addEventListener('click', function (ev) {
  var el = ev.target.closest('[data-act]'); if (!el) return;
  if (UI.noClick && Date.now() - UI.noClick < 300 && el.dataset.act === 'tile') return;
  var a = A[el.dataset.act]; if (!a) return;
  if (el.tagName === 'INPUT' && el.type === 'checkbox') { a(el.dataset, el, ev); return; }
  if (el.dataset.act !== 'backdrop') ev.preventDefault();
  a(el.dataset, el, ev);
});
document.addEventListener('change', function (ev) {
  var el = ev.target;
  if (el.id === 'vsel') { UI.vid = +el.value; UI.mx = null; UI.modal = null; render(); return; }
  if (el.dataset && el.dataset.chg && CHG[el.dataset.chg]) CHG[el.dataset.chg](el);
});
function npcLeft() {
  var v = cur(), have = Math.floor(v.res.reduce(function (a, b) { return a + b; }, 0)), want = 0;
  for (var r = 0; r < 4; r++) want += num('npc-' + r);
  var el = $('npc-left'); if (el) { el.textContent = fmt(have - want); el.style.color = have - want < 0 ? 'var(--red)' : ''; }
}
document.addEventListener('input', function (ev) {
  var el = ev.target;
  if (el.classList.contains('npc')) return npcLeft();
  if (el.classList.contains('sf')) {
    var f = UI.send;
    if (el.id === 'sx') f.x = el.value; else if (el.id === 'sy') f.y = el.value; else if (el.id === 'stype') f.type = el.value;
    else if (el.id === 'shero') f.hero = el.checked; else if (el.id === 'scages') f.cages = el.value;
    else if (el.dataset.u) f.u[el.dataset.u] = el.value;
    var p = $('spreview'); if (p) p.innerHTML = sendPreview(cur());
  }
  if (el.classList.contains('simf') && UI.sim) {
    if (el.dataset.u) UI.sim.u[el.dataset.u] = el.value; else if (el.dataset.f === 'hero') UI.sim.hero = el.checked; else if (el.dataset.f === 'wall') UI.sim.wall = el.value;
    var so = $('simout'); if (so) so.innerHTML = simResultHtml();
  }
  if (el.classList.contains('fa')) { var fl = el.dataset.fl; UI.fadd[fl] = UI.fadd[fl] || {}; UI.fadd[fl][el.dataset.f] = el.value; }
});
document.addEventListener('change', function (ev) { var el = ev.target; if (el.id === 'shero' || el.id === 'stype') { var e2 = new Event('input', { bubbles: true }); el.dispatchEvent(e2); } });
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape' && UI.modal) return A.close();
  if (UI.tab !== 'map' || UI.modal || typing()) return;
  var m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key];
  if (!m) return;
  ev.preventDefault(); var st = ev.shiftKey ? 5 : 1;
  UI.mx = Math.max(-MAP_R, Math.min(MAP_R, UI.mx + m[0] * st)); UI.my = Math.max(-MAP_R, Math.min(MAP_R, UI.my + m[1] * st)); render();
});
document.addEventListener('click', function (ev) {
  var c = ev.target.closest && ev.target.closest('#minimap'); if (!c) return;
  var r = c.getBoundingClientRect(), size = 2 * MAP_R + 1;
  UI.mx = Math.round((ev.clientX - r.left) / r.width * size - 0.5) - MAP_R; UI.my = MAP_R - Math.round((ev.clientY - r.top) / r.height * size - 0.5);
  UI.mx = Math.max(-MAP_R, Math.min(MAP_R, UI.mx)); UI.my = Math.max(-MAP_R, Math.min(MAP_R, UI.my)); render();
});
var drag = null;
document.addEventListener('pointerdown', function (ev) { var g = ev.target.closest && ev.target.closest('#mapgrid'); if (!g || ev.button > 0) return; drag = { x: ev.clientX, y: ev.clientY, w: g.getBoundingClientRect().width, moved: false, g: g }; });
document.addEventListener('pointermove', function (ev) {
  if (!drag) return;
  var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 8) { drag.moved = true; drag.g.classList.add('dragging'); }
  if (drag.moved) drag.g.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
});
document.addEventListener('pointerup', function (ev) {
  if (!drag) return;
  var d0 = drag; drag = null;
  if (!d0.moved) return;
  var cell = d0.w / (UI.mz || 11), tx = Math.round((ev.clientX - d0.x) / cell), ty = Math.round((ev.clientY - d0.y) / cell);
  UI.mx = Math.max(-MAP_R, Math.min(MAP_R, UI.mx - tx)); UI.my = Math.max(-MAP_R, Math.min(MAP_R, UI.my + ty));
  UI.noClick = Date.now(); render();
});

// ---------- clock ----------
var lastLocal = 0;
setInterval(function () {
  if (!S) return;
  var n = advance(Date.now());
  var now = Date.now();
  document.querySelectorAll('.tm').forEach(function (el) { el.textContent = dur(+el.dataset.end - now); });
  if (n > 0) softRender(); else updateTop();
  if (now - lastLocal > 10000) { lastLocal = now; saveLocal(); }
  if (cloud.db && now - cloud.last > 60000) saveCloud();
}, 1000);
window.addEventListener('pagehide', function () { if (S) { saveLocal(); saveCloud(); } });
document.addEventListener('visibilitychange', function () { if (document.hidden && S) { saveLocal(); saveCloud(); } if (!document.hidden) checkVersion(); });
// ---------- update check: compare the running build with the published one ----------
var BUILD_V = "2026-12-09-1";
function checkVersion() {
  try {
    fetch('build.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.v || j.v === BUILD_V || $('updbar')) return;
      // show the banner at most once per new version: if a reload did not pick it up, or it was closed, stay quiet
      var seen = null; try { seen = localStorage.getItem('dominion-upd-seen'); } catch (e) { }
      if (seen === j.v) return;
      var b = document.createElement('div'); b.id = 'updbar'; b.className = 'updbar';
      b.innerHTML = '<span><b>New version available.</b> Reload to get the latest changes; your game is saved.</span>';
      var mark = function () { try { localStorage.setItem('dominion-upd-seen', j.v); } catch (e) { } };
      var btn = document.createElement('button'); btn.textContent = 'Reload';
      btn.onclick = function () {
        mark(); saveLocal(); btn.disabled = true; btn.textContent = 'Loading…';
        // refresh the cached game files first, so the reload really gets the new code
        var files = ['index.html', 'data.js', 'engine.js', 'art.js', 'ui.js'].map(function (f) { return fetch(f, { cache: 'reload' }).catch(function () { }); });
        var go = function () { try { location.reload(); } catch (e) { } };
        Promise.race([Promise.all(files.concat([saveCloud()])), new Promise(function (r) { setTimeout(r, 4000); })]).then(go);
      };
      var x = document.createElement('button'); x.className = 'ghost'; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.style.cssText = 'color:var(--ink);min-width:40px';
      x.onclick = function () { mark(); b.remove(); };
      b.appendChild(btn); b.appendChild(x); document.body.appendChild(b);
    }).catch(function () { });
  } catch (e) { }
}
setTimeout(checkVersion, 15000); setInterval(checkVersion, 5 * 60000);

// ---------- boot ----------
S = loadLocal();
// one-time reset requested by the player: saves from before this version start over
if (S && !S.fresh2) { S = null; try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
if (S) afterLoad(); else UI.booting = false;
render();
connectCloud();
// when hosted on its own (e.g. GitHub Pages) register the offline worker so it installs as an app
try { if (window.top === window && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { }); } catch (e) { }
}
