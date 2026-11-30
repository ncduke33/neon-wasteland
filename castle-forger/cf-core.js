/* CASTLE FORGER :: core simulation
   Open-source RTS foundation. Economy, pathfinding, combat, ages, AI.
   No rendering here. cf-view.js reads G and draws it. */

(function () {
  "use strict";

  var TILE = 4;
  var GRID = 72;
  var WORLD = TILE * GRID;

  /* ===================== DATA ===================== */
  var UNITS = {
    villager: { name: "Villager", hp: 40, atk: 3, armor: 0, range: 1.6, speed: 7.0, los: 7,
      cost: { food: 50 }, train: 11, pop: 1, cls: "inf",
      desc: "Gathers food, wood, gold and stone. Builds every structure." },
    spearman: { name: "Spearman", hp: 75, atk: 9, armor: 1, range: 1.9, speed: 6.4, los: 9,
      cost: { food: 35, wood: 25 }, train: 13, pop: 1, cls: "inf",
      desc: "Cheap line infantry. Doubles damage against cavalry." },
    archer: { name: "Archer", hp: 50, atk: 8, armor: 0, range: 10, speed: 6.2, los: 12,
      cost: { wood: 30, gold: 40 }, train: 15, pop: 1, cls: "arc",
      desc: "Ranged. Shreds infantry, dies fast to cavalry." },
    knight: { name: "Knight", hp: 120, atk: 12, armor: 2, range: 2.0, speed: 9.2, los: 9,
      cost: { food: 60, gold: 75 }, train: 21, pop: 1, cls: "cav",
      desc: "Fast heavy cavalry. Tramples archers, fears spears." },
    chieftain: { name: "Chieftain", hp: 110, atk: 11, armor: 2, range: 2.0, speed: 7.2, los: 10,
      cost: { food: 70, gold: 20 }, train: 18, pop: 1, cls: "inf", age: 0,
      desc: "Dark Age warlord. Your first real soldier before steel exists." },
    champion: { name: "Champion", hp: 130, atk: 14, armor: 3, range: 2.0, speed: 6.8, los: 10,
      cost: { food: 80, gold: 55 }, train: 22, pop: 1, cls: "inf", age: 1,
      desc: "Feudal Age elite infantry. Holds a line far better than spears." },
    paladin: { name: "Paladin", hp: 165, atk: 17, armor: 4, range: 2.2, speed: 9.6, los: 11,
      cost: { food: 95, gold: 110 }, train: 28, pop: 2, cls: "cav", age: 2,
      desc: "Castle Age heavy cavalry. Best all rounder on the field." },
    griffin: { name: "Griffin", hp: 150, atk: 13, armor: 2, range: 3.0, speed: 11.5, los: 13,
      cost: { food: 120, gold: 90 }, train: 30, pop: 2, cls: "cav", age: 1, myth: true,
      desc: "Mythical flyer. Fast, strikes hard, crosses any ground." },
    minotaur: { name: "Minotaur", hp: 260, atk: 21, armor: 5, range: 2.4, speed: 5.6, los: 9,
      cost: { food: 150, gold: 130 }, train: 36, pop: 3, cls: "inf", age: 2, myth: true,
      desc: "Mythical brute. Slow, but it walks straight through infantry." },
    dragon: { name: "Dragon", hp: 320, atk: 26, armor: 4, range: 12, speed: 8.0, los: 16,
      cost: { food: 220, gold: 260 }, train: 48, pop: 4, cls: "arc", age: 2, myth: true,
      desc: "Mythical titan. Burns whole formations from the sky." }
  };

  var BUILDINGS = {
    towncenter: { name: "Town Center", hp: 1400, w: 5, h: 5, armor: 3, popCap: 5, los: 12,
      cost: { wood: 275, stone: 100 }, build: 55, trains: ["villager"], drop: true,
      desc: "Your heart. Trains villagers, accepts every resource. Lose it and you lose." },
    house: { name: "House", hp: 320, w: 2, h: 2, armor: 1, popCap: 5, los: 5,
      cost: { wood: 30 }, build: 14,
      desc: "Raises population limit by 5." },
    barracks: { name: "Barracks", hp: 650, w: 3, h: 3, armor: 2, los: 7,
      cost: { wood: 175 }, build: 28, trains: ["spearman", "archer", "knight", "chieftain", "champion", "paladin", "griffin", "minotaur", "dragon"],
      desc: "Trains spearmen, archers and knights." },
    lumbercamp: { name: "Lumber Camp", hp: 300, w: 2, h: 2, armor: 1, los: 6,
      cost: { wood: 100 }, build: 18, dropRes: "wood",
      desc: "Wood drop site. Put it in the trees to cut walking time." },
    miningcamp: { name: "Mining Camp", hp: 300, w: 2, h: 2, armor: 1, los: 6,
      cost: { wood: 100 }, build: 18, dropRes: "gold",
      desc: "Gold and stone drop site. Put it on the rocks." },
    tower: { name: "Tower", hp: 600, w: 2, h: 2, armor: 3, atk: 10, range: 15, los: 15,
      cost: { wood: 50, stone: 100 }, build: 24,
      desc: "Defensive tower. Fires on anything that comes close." },
    wall: { name: "Wall", hp: 900, w: 1, h: 1, armor: 6, los: 4,
      cost: { stone: 12 }, build: 6,
      desc: "Stone wall segment. Blocks movement. Lay them in a line." },
    farm: { name: "Farm", hp: 240, w: 2, h: 2, armor: 1, los: 4,
      cost: { wood: 60 }, build: 14, food: 320,
      desc: "Produces food on its own until the field is exhausted. 320 food." },
    blacksmith: { name: "Blacksmith", hp: 500, w: 3, h: 3, armor: 2, los: 6,
      cost: { wood: 150, gold: 50 }, build: 26,
      desc: "Unlocks weapon and armour upgrades in the TECH panel." }
  };

  /* ---------------- tech tree ---------------- */
  var TECHS = {
    loom: { name: "Loom", cost: { food: 120 }, age: 0, effect: "+15 villager HP" },
    wheelbarrow: { name: "Wheelbarrow", cost: { food: 175, wood: 175 }, age: 1, effect: "+25% gather speed" },
    forging: { name: "Forging", cost: { food: 150, gold: 100 }, age: 1, needs: "blacksmith", effect: "+1 attack, all military" },
    scale: { name: "Scale Armour", cost: { food: 150, gold: 100 }, age: 1, needs: "blacksmith", effect: "+1 armour, all military" },
    conscription: { name: "Conscription", cost: { food: 150, gold: 80 }, age: 1, needs: "barracks", effect: "20% faster training" },
    iron: { name: "Iron Casting", cost: { food: 220, gold: 160 }, age: 2, needs: "blacksmith", requires: ["forging"], effect: "+1 attack again" },
    plate: { name: "Plate Armour", cost: { food: 220, gold: 160 }, age: 2, needs: "blacksmith", requires: ["scale"], effect: "+1 armour again" },
    masonry: { name: "Masonry", cost: { wood: 175, stone: 150 }, age: 2, effect: "Buildings +25% HP" }
  };

  var CIVS = {
    britons:    { name: "Britons",    trait: "Longbowmen",
      desc: "Archers get +2 range and cost 15% less.", archRange: 2, archCost: 0.85 },
    franks:     { name: "Franks",     trait: "Cavalry Might",
      desc: "Cavalry get +2 attack and +15% hit points.", cavAtk: 2, cavHp: 0.15 },
    mongols:    { name: "Mongols",    trait: "The Horde",
      desc: "Villagers gather 20% faster. Cheapest army to raise.", gather: 0.20 },
    byzantines: { name: "Byzantines", trait: "Stonework",
      desc: "Every unit gets +1 armour. Built to outlast you.", unitArmor: 1 }
  };
  var CIV_BASE = null;
  function snapCivBase() {
    if (CIV_BASE) return;
    CIV_BASE = {};
    for (var k in UNITS) CIV_BASE[k] = { atk: UNITS[k].atk, armor: UNITS[k].armor,
      hp: UNITS[k].hp, range: UNITS[k].range, cost: JSON.parse(JSON.stringify(UNITS[k].cost)) };
  }
  function setCiv(id) {
    var c = CIVS[id];
    if (!c || !G) return { ok: false, msg: "Unknown civilization" };
    snapCivBase();
    for (var k in UNITS) {
      var b = CIV_BASE[k], u = UNITS[k];
      u.atk = b.atk; u.armor = b.armor; u.hp = b.hp; u.range = b.range;
      u.cost = JSON.parse(JSON.stringify(b.cost));
      if (u.cls === "cav" && c.cavAtk) u.atk = b.atk + c.cavAtk;
      if (u.cls === "cav" && c.cavHp) u.hp = Math.round(b.hp * (1 + c.cavHp));
      if (u.cls === "arc" && c.archRange) u.range = b.range + c.archRange;
      if (u.cls === "arc" && c.archCost) for (var r in u.cost) u.cost[r] = Math.round(u.cost[r] * c.archCost);
      if (c.unitArmor && k !== "villager") u.armor = b.armor + c.unitArmor;
    }
    G.civ = id;
    return { ok: true, msg: c.name + " \u00B7 " + c.trait };
  }
  function civGather(team) {
    if (team !== 0 || !G || !G.civ) return 0;
    var c = CIVS[G.civ];
    return (c && c.gather) || 0;
  }

  var AGES = [
    { name: "DARK AGE", cost: {} },
    { name: "FEUDAL AGE", cost: { food: 500 } },
    { name: "CASTLE AGE", cost: { food: 800, gold: 200 } }
  ];

  /* counter triangle: attacker class -> defender class -> multiplier */
  var COUNTER = {
    inf: { cav: 2.0, inf: 1.0, arc: 1.0, bld: 0.6 },
    arc: { inf: 1.6, arc: 1.0, cav: 0.7, bld: 0.5 },
    cav: { arc: 2.0, inf: 0.8, cav: 1.0, bld: 0.7 }
  };

  var GATHER_RATE = 0.85;
  var CARRY_CAP = 10;

  /* ---------------- fog of war + tech helpers ---------------- */
  function fogIdx(tx, ty) { return ty * GRID + tx; }
  function fogAt(tx, ty) {
    if (!G || !G.fog || tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return 0;
    return G.fog[fogIdx(tx, ty)];
  }
  function isVisible(x, y) {
    if (!G || !G.fog) return true;
    var tx = Math.round(x / TILE), ty = Math.round(y / TILE);
    return fogAt(tx, ty) === 2;
  }
  function updateFog() {
    if (!G || !G.fog) return;
    var i;
    for (i = 0; i < G.fog.length; i++) if (G.fog[i] === 2) G.fog[i] = 1;
    for (i = 0; i < G.ents.length; i++) {
      var e = G.ents[i];
      if (e.dead || e.team !== 0) continue;
      var los = e.kind === "unit" ? (UNITS[e.type].los || 8) : (BUILDINGS[e.type].los || 6);
      var r = Math.ceil(los / TILE);
      var cx = Math.round(e.x / TILE), cy = Math.round(e.y / TILE);
      for (var yy = cy - r; yy <= cy + r; yy++) {
        if (yy < 0 || yy >= GRID) continue;
        for (var xx = cx - r; xx <= cx + r; xx++) {
          if (xx < 0 || xx >= GRID) continue;
          var dx = xx - cx, dy = yy - cy;
          if (dx * dx + dy * dy > r * r) continue;
          G.fog[fogIdx(xx, yy)] = 2;
        }
      }
    }
  }
  function hasTech(id) { return !!(G && G.techs && G.techs[id]); }
  function techAtk(team) { if (team !== 0) return 0; return (hasTech("forging") ? 1 : 0) + (hasTech("iron") ? 1 : 0); }
  function techArmor(team) { if (team !== 0) return 0; return (hasTech("scale") ? 1 : 0) + (hasTech("plate") ? 1 : 0); }
  function techGather(team) { if (team !== 0) return 0; return hasTech("wheelbarrow") ? 0.25 : 0; }
  function techTrain(team) { if (team !== 0) return 1; return hasTech("conscription") ? 0.8 : 1; }
  function research(id) {
    var t = TECHS[id];
    if (!t) return { ok: false, msg: "Unknown tech" };
    if (hasTech(id)) return { ok: false, msg: "Already researched" };
    if (G.age < (t.age || 0)) return { ok: false, msg: "Needs a later age" };
    if (t.requires) {
      for (var k = 0; k < t.requires.length; k++) {
        if (!hasTech(t.requires[k])) return { ok: false, msg: "Needs " + TECHS[t.requires[k]].name };
      }
    }
    if (t.needs) {
      var found = false;
      for (var i = 0; i < G.ents.length; i++) {
        var b = G.ents[i];
        if (!b.dead && b.team === 0 && b.type === t.needs && b.progress >= 1) found = true;
      }
      if (!found) return { ok: false, msg: "Needs a " + BUILDINGS[t.needs].name };
    }
    if (!canAfford(t.cost)) return { ok: false, msg: "Not enough resources" };
    pay(t.cost);
    G.techs[id] = 1;
    return { ok: true, msg: t.name + " researched" };
  }

  /* ===================== STATE ===================== */
  var G = null;

  function freshState() {
    return {
      t: 0, started: false, over: null,
      res: { food: 250, wood: 250, gold: 100, stone: 100 },
      age: 0, ents: [], nextId: 1,
      sel: [], placing: null,
      pop: 0, popCap: 0,
      events: [], blockDirty: true,
      stats: { gathered: 0, trained: 0, killed: 0, built: 0 }
    };
  }

  /* ===================== MAP ===================== */
  var map = { terrain: [], block: [], nodes: [] };

  function rnd(seed) { var s = seed || 12345; return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }

  function genMap(seed) {
    var R = rnd(seed || 7);
    map.terrain = []; map.block = []; map.nodes = [];
    for (var y = 0; y < GRID; y++) {
      var row = [], brow = [];
      for (var x = 0; x < GRID; x++) {
        var edge = (x < 3 || y < 3 || x >= GRID - 3 || y >= GRID - 3);
        row.push(edge ? 1 : 0);
        brow.push(edge ? 1 : 0);
      }
      map.terrain.push(row); map.block.push(brow);
    }
    function putNode(res, tx, ty, amount) {
      map.nodes.push({ res: res, tx: tx, ty: ty, amount: amount });
      map.block[ty][tx] = 1;
    }
    /* forest bands */
    for (var i = 0; i < 260; i++) {
      var fx = 6 + Math.floor(R() * (GRID - 12));
      var fy = 6 + Math.floor(R() * (GRID - 12));
      if (Math.abs(fx - 12) < 8 && Math.abs(fy - GRID / 2) < 8) continue;
      if (Math.abs(fx - (GRID - 12)) < 8 && Math.abs(fy - GRID / 2) < 8) continue;
      putNode("wood", fx, fy, 120);
    }
    /* gold + stone clusters */
    for (var g = 0; g < 7; g++) {
      var gx = 8 + Math.floor(R() * (GRID - 16)), gy = 8 + Math.floor(R() * (GRID - 16));
      for (var k = 0; k < 3; k++) putNode("gold", clampT(gx + k), clampT(gy), 480);
    }
    for (var s2 = 0; s2 < 6; s2++) {
      var sx = 8 + Math.floor(R() * (GRID - 16)), sy = 8 + Math.floor(R() * (GRID - 16));
      for (var k2 = 0; k2 < 3; k2++) putNode("stone", clampT(sx), clampT(sy + k2), 420);
    }
    /* food berries near each base */
    for (var b = 0; b < 6; b++) {
      putNode("food", 16 + b, GRID / 2 - 6, 320);
      putNode("food", GRID - 17 - b, GRID / 2 - 6, 320);
    }
  }
  function clampT(v) { return Math.max(3, Math.min(GRID - 4, v)); }

  function rebuildBlock() {
    for (var y = 0; y < GRID; y++) for (var x = 0; x < GRID; x++) {
      map.block[y][x] = map.terrain[y][x];
    }
    for (var i = 0; i < map.nodes.length; i++) {
      var n = map.nodes[i];
      if (n.amount > 0) map.block[n.ty][n.tx] = 1;
    }
    for (var e = 0; e < G.ents.length; e++) {
      var en = G.ents[e];
      if (en.kind !== "building" || en.dead) continue;
      stampFootprint(en, 1);
    }
    G.blockDirty = false;
  }
  function stampFootprint(b, v) {
    var d = BUILDINGS[b.type], tw = d.w, th = d.h;
    var tx = Math.round(b.x / TILE - tw / 2), ty = Math.round(b.y / TILE - th / 2);
    for (var yy = ty; yy < ty + th; yy++) for (var xx = tx; xx < tx + tw; xx++) {
      if (yy >= 0 && yy < GRID && xx >= 0 && xx < GRID) map.block[yy][xx] = v;
    }
  }

  /* ===================== ENTITIES ===================== */
  function ent(o) {
    o.id = G.nextId++;
    o.dead = false;
    G.ents.push(o);
    return o;
  }

  function spawnUnit(type, team, x, y) {
    var d = UNITS[type];
    var u = ent({
      kind: "unit", type: type, team: team, cls: d.cls,
      x: x, y: y, hp: d.hp, maxHp: d.hp,
      state: "idle", path: null, pi: 0,
      target: null, atkCd: 0, carry: 0, carryRes: null,
      node: null, gatherT: 0, buildT: 0, dead: false
    });
    return u;
  }

  function spawnBuilding(type, team, x, y, complete) {
    var d = BUILDINGS[type];
    var b = ent({
      kind: "building", type: type, team: team,
      x: x, y: y, hp: complete ? d.hp : Math.max(1, d.hp * 0.1), maxHp: d.hp,
      progress: complete ? 1 : 0, queue: [], atkCd: 0, dead: false
    });
    G.blockDirty = true;
    return b;
  }

  function spawnNode(n) {
    var e = ent({
      kind: "node", res: n.res, amount: n.amount, maxAmount: n.amount,
      x: n.tx * TILE + TILE / 2, y: n.ty * TILE + TILE / 2, dead: false
    });
    return e;
  }

  function byId(id) {
    for (var i = 0; i < G.ents.length; i++) if (G.ents[i].id === id) return G.ents[i];
    return null;
  }

  /* ===================== PATHFINDING ===================== */
  function tileOf(x, y) {
    return { tx: Math.max(0, Math.min(GRID - 1, Math.floor(x / TILE))),
             ty: Math.max(0, Math.min(GRID - 1, Math.floor(y / TILE))) };
  }
  function waterAt(tx, ty) {
    if (!G || !G.water || tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return false;
    return G.water[ty * GRID + tx] === 1;
  }
  function walkable(tx, ty, team) {
    if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return false;
    if (map.block[ty][tx]) return false;
    if (waterAt(tx, ty)) return false;
    return true;
  }

  var AOPEN = [];
  function findPath(sx, sy, gx, gy) {
    var s = tileOf(sx, sy), g = tileOf(gx, gy);
    if (s.tx === g.tx && s.ty === g.ty) return [{ x: gx, y: gy }];
    if (!walkable(g.tx, g.ty)) {
      var alt = null;
      for (var r = 1; r <= 4 && !alt; r++) {
        for (var dy = -r; dy <= r && !alt; dy++) for (var dx = -r; dx <= r && !alt; dx++) {
          if (walkable(g.tx + dx, g.ty + dy)) alt = { tx: g.tx + dx, ty: g.ty + dy };
        }
      }
      if (!alt) return null;
      g = alt;
    }
    var W = GRID, N = W * W;
    var open = [], came = {}, gScore = {}, closed = {};
    var startK = s.ty * W + s.tx, goalK = g.ty * W + g.tx;
    gScore[startK] = 0;
    open.push({ k: startK, tx: s.tx, ty: s.ty, f: 0 });
    var guard = 0;
    while (open.length && guard++ < 6000) {
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      var cur = open.splice(bi, 1)[0];
      if (cur.k === goalK) return buildPath(came, cur.k, W, gx, gy);
      if (closed[cur.k]) continue;
      closed[cur.k] = 1;
      for (var d = 0; d < 8; d++) {
        var DX = [1, -1, 0, 0, 1, 1, -1, -1][d], DY = [0, 0, 1, -1, 1, -1, 1, -1][d];
        var nx = cur.tx + DX, ny = cur.ty + DY;
        if (!walkable(nx, ny)) continue;
        if (DX && DY && (!walkable(cur.tx + DX, cur.ty) || !walkable(cur.tx, cur.ty + DY))) continue;
        var nk = ny * W + nx;
        if (closed[nk]) continue;
        var step = (DX && DY) ? 1.414 : 1;
        var ng = gScore[cur.k] + step;
        if (gScore[nk] === undefined || ng < gScore[nk]) {
          gScore[nk] = ng; came[nk] = cur.k;
          var hx = Math.abs(nx - g.tx), hy = Math.abs(ny - g.ty);
          open.push({ k: nk, tx: nx, ty: ny, f: ng + (hx + hy) + (1.414 - 2) * Math.min(hx, hy) });
        }
      }
    }
    return null;
  }
  function buildPath(came, k, W, gx, gy) {
    var out = [], guard = 0;
    while (k !== undefined && guard++ < 5000) {
      var tx = k % W, ty = Math.floor(k / W);
      out.push({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 });
      k = came[k];
    }
    out.reverse();
    if (out.length) { out[out.length - 1] = { x: gx, y: gy }; }
    return out;
  }

  /* ===================== COSTS ===================== */
  function costs(type) {
    if (UNITS[type]) return UNITS[type].cost;
    if (BUILDINGS[type]) return BUILDINGS[type].cost;
    return {};
  }
  function canAfford(c) {
    for (var k in c) if ((G.res[k] || 0) < c[k]) return false;
    return true;
  }
  function pay(c) { for (var k in c) G.res[k] -= c[k]; }

  /* ===================== POP ===================== */
  function recalcPop() {
    var pop = 0, cap = 0;
    for (var i = 0; i < G.ents.length; i++) {
      var e = G.ents[i];
      if (e.dead || e.team !== 0) continue;
      if (e.kind === "unit") pop += UNITS[e.type].pop;
      if (e.kind === "building" && e.progress >= 1) cap += (BUILDINGS[e.type].popCap || 0);
    }
    G.pop = pop;
    G.popCap = Math.min(200, cap);
  }

  /* ===================== COMMANDS ===================== */
  function selected() {
    var out = [];
    for (var i = 0; i < G.sel.length; i++) {
      var e = byId(G.sel[i]);
      if (e && !e.dead) out.push(e);
    }
    return out;
  }

  function command(cmd) {
    var sel = selected();
    if (!sel.length) return false;
    var units = sel.filter(function (e) { return e.kind === "unit"; });
    if (!units.length) return false;
    var i;
    if (cmd.kind === "stop") {
      for (i = 0; i < units.length; i++) {
        units[i].state = "idle"; units[i].path = null; units[i].node = null; units[i].target = null;
      }
      return true;
    }
    if (cmd.kind === "move") {
      var cols = Math.max(1, Math.ceil(Math.sqrt(units.length)));
      var rows = Math.ceil(units.length / cols);
      var gap = 3.2;
      for (i = 0; i < units.length; i++) {
        var u = units[i];
        var col = i % cols, row = Math.floor(i / cols);
        var ox = (col - (cols - 1) / 2) * gap;
        var oy = (row - (rows - 1) / 2) * gap;
        u.state = "move"; u.target = null; u.node = null;
        u.path = findPath(u.x, u.y, cmd.x + ox, cmd.y + oy);
        u.pi = 0;
        if (!u.path) u.path = [{ x: cmd.x + ox, y: cmd.y + oy }];
      }
      return true;
    }
    if (cmd.kind === "gather") {
      var node = byId(cmd.targetId);
      if (!node || node.kind !== "node") return false;
      for (i = 0; i < units.length; i++) {
        if (units[i].type !== "villager") continue;
        units[i].state = "gather"; units[i].node = node.id; units[i].target = null;
        units[i].path = null;
      }
      return true;
    }
    if (cmd.kind === "attack") {
      var t = byId(cmd.targetId);
      if (!t || t.team === 0) return false;
      for (i = 0; i < units.length; i++) {
        units[i].state = "attack"; units[i].target = t.id; units[i].node = null;
      }
      return true;
    }
    if (cmd.kind === "build") {
      var b = byId(cmd.targetId);
      if (!b || b.kind !== "building") return false;
      for (i = 0; i < units.length; i++) {
        if (units[i].type !== "villager") continue;
        units[i].state = "build"; units[i].target = b.id; units[i].node = null;
      }
      return true;
    }
    return false;
  }

  /* ===================== BUILD PLACEMENT ===================== */
  function canPlace(type, x, y) {
    var d = BUILDINGS[type];
    if (!d) return false;
    /* a building placed this frame must block immediately, not on the next tick */
    if (G && G.blockDirty) rebuildBlock();
    var tx = Math.round(x / TILE - d.w / 2), ty = Math.round(y / TILE - d.h / 2);
    for (var yy = ty; yy < ty + d.h; yy++) for (var xx = tx; xx < tx + d.w; xx++) {
      if (xx < 2 || yy < 2 || xx >= GRID - 2 || yy >= GRID - 2) return false;
      if (map.terrain[yy][xx]) return false;
      if (map.block[yy][xx]) return false;
    }
    return true;
  }

  function placeBuilding(type, x, y, team) {
    var d = BUILDINGS[type];
    if (!d) return { ok: false, msg: "Unknown building" };
    team = team === undefined ? 0 : team;
    if (team === 0) {
      if (!canPlace(type, x, y)) return { ok: false, msg: "Can't build there" };
      if (!canAfford(d.cost)) return { ok: false, msg: "Not enough resources" };
      pay(d.cost);
    }
    var b = spawnBuilding(type, team, x, y, team !== 0);
    if (team === 0) {
      /* send the nearest free villager to raise it */
      var best = null, bd = 1e9;
      for (var i = 0; i < G.ents.length; i++) {
        var e = G.ents[i];
        if (e.dead || e.kind !== "unit" || e.team !== 0 || e.type !== "villager") continue;
        var dd = dist(e.x, e.y, x, y);
        if (dd < bd) { bd = dd; best = e; }
      }
      if (best) { best.state = "build"; best.target = b.id; best.node = null; best.path = null; }
    }
    recalcPop();
    return { ok: true, entity: b };
  }

  /* ===================== TRAINING ===================== */
  function train(buildingId, unitType) {
    var b = byId(buildingId);
    if (!b || b.kind !== "building" || b.progress < 1) return { ok: false, msg: "Not ready" };
    var d = BUILDINGS[b.type];
    if (!d.trains || d.trains.indexOf(unitType) < 0) return { ok: false, msg: "Can't train that here" };
    var u = UNITS[unitType];
    if (!u) return { ok: false, msg: "Unknown unit" };
    if (u.age && G.age < u.age) return { ok: false, msg: u.name + " needs " + AGES[u.age].name };
    if (b.queue.length >= 5) return { ok: false, msg: "Queue full" };
    if (b.team === 0) {
      if (G.pop + b.queue.length >= G.popCap) return { ok: false, msg: "Population capped. Build a house." };
      if (!canAfford(u.cost)) return { ok: false, msg: "Not enough resources" };
      pay(u.cost);
    }
    b.queue.push({ unit: unitType, t: 0, total: u.train });
    return { ok: true };
  }

  /* ===================== AGES ===================== */
  function advanceAge() {
    if (G.age >= AGES.length - 1) return { ok: false, msg: "Already in the final age" };
    var next = AGES[G.age + 1];
    if (!canAfford(next.cost)) return { ok: false, msg: "Not enough resources" };
    if (G.age === 0) {
      var hasBarracks = G.ents.some(function (e) { return e.kind === "building" && e.team === 0 && e.type === "barracks" && e.progress >= 1; });
      if (!hasBarracks) return { ok: false, msg: "Build a Barracks first" };
    }
    pay(next.cost);
    G.age++;
    G.events.push({ t: "age", age: G.age });
    return { ok: true, msg: next.name };
  }

  /* ===================== MOVEMENT / COMBAT ===================== */
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

  function stepPath(u, dt) {
    if (!u.path || u.pi >= u.path.length) return true;
    var p = u.path[u.pi];
    var d = dist(u.x, u.y, p.x, p.y);
    var sp = UNITS[u.type].speed * dt;
    if (d <= sp) { u.x = p.x; u.y = p.y; u.pi++; return u.pi >= u.path.length; }
    u.x += (p.x - u.x) / d * sp;
    u.y += (p.y - u.y) / d * sp;
    return false;
  }

  function damage(target, amount, attackerCls) {
    var cls = target.kind === "building" ? "bld" : (target.cls || "inf");
    var mult = (COUNTER[attackerCls] && COUNTER[attackerCls][cls]) || 1;
    var armor = target.kind === "building" ? (BUILDINGS[target.type].armor || 0) : (UNITS[target.type].armor || 0);
    var dmg = Math.max(1, amount * mult - armor - techArmor(target.team));
    target.hp -= dmg;
    if (target.hp <= 0 && !target.dead) killEnt(target);
    return dmg;
  }

  function killEnt(e) {
    e.dead = true; e.hp = 0;
    if (e.kind === "building") { G.blockDirty = true; }
    if (e.kind === "node") { e.amount = 0; G.blockDirty = true; }
    if (e.team === 1) G.stats.killed++;
    G.events.push({ t: "die", x: e.x, y: e.y, kind: e.kind });
  }

  function nearestEnemy(e, range) {
    var best = null, bd = range;
    for (var i = 0; i < G.ents.length; i++) {
      var o = G.ents[i];
      if (o.dead || o.team === e.team || o.kind === "node") continue;
      var d = dist(e.x, e.y, o.x, o.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  function dropSiteFor(u, res) {
    var best = null, bd = 1e9;
    for (var i = 0; i < G.ents.length; i++) {
      var b = G.ents[i];
      if (b.dead || b.kind !== "building" || b.team !== u.team || b.progress < 1) continue;
      var d = BUILDINGS[b.type];
      if (!(d.drop || d.dropRes === res)) continue;
      var dd = dist(u.x, u.y, b.x, b.y);
      if (dd < bd) { bd = dd; best = b; }
    }
    return best;
  }

  function updateUnit(u, dt) {
    var d = UNITS[u.type];

    /* villagers */
    if (u.type === "villager") {
      if (u.state === "gather") {
        var node = u.node ? byId(u.node) : null;
        if (!node || node.dead || node.amount <= 0) { u.state = "idle"; u.node = null; }
        else {
          var dn = dist(u.x, u.y, node.x, node.y);
          if (u.carry >= CARRY_CAP) {
            var drop = dropSiteFor(u, node.res);
            if (drop) {
              var dd = dist(u.x, u.y, drop.x, drop.y);
              if (dd < 5.5) {
                G.res[node.res] = (G.res[node.res] || 0) + u.carry;
                G.stats.gathered += u.carry;
                u.carry = 0;
              } else {
                if (!u.path || u.pi >= (u.path ? u.path.length : 0)) {
                  u.path = findPath(u.x, u.y, drop.x, drop.y); u.pi = 0;
                }
                stepPath(u, dt);
              }
            } else { u.state = "idle"; }
          } else if (dn < 4.5) {
            u.gatherT += dt;
            var got = Math.min(GATHER_RATE * (1 + techGather(u.team) + civGather(u.team)) * dt, CARRY_CAP - u.carry, node.amount);
            u.carry += got; node.amount -= got;
            if (node.amount <= 0) { node.dead = true; G.blockDirty = true; }
            u.path = null;
          } else {
            if (!u.path || u.pi >= (u.path ? u.path.length : 0)) {
              u.path = findPath(u.x, u.y, node.x, node.y); u.pi = 0;
            }
            stepPath(u, dt);
          }
          return;
        }
      }
      if (u.state === "build") {
        var b = u.target ? byId(u.target) : null;
        if (!b || b.dead || b.progress >= 1) { u.state = "idle"; u.target = null; }
        else {
          var db = dist(u.x, u.y, b.x, b.y);
          if (db < 7) {
            b.progress = Math.min(1, b.progress + dt / BUILDINGS[b.type].build);
            b.hp = Math.min(b.maxHp, b.maxHp * (0.1 + 0.9 * b.progress));
            if (b.progress >= 1) { G.stats.built++; G.blockDirty = true; recalcPop(); u.state = "idle"; }
          } else {
            if (!u.path || u.pi >= (u.path ? u.path.length : 0)) {
              u.path = findPath(u.x, u.y, b.x, b.y); u.pi = 0;
            }
            stepPath(u, dt);
          }
          return;
        }
      }
    }

    /* combat units + idle villagers */
    if (u.state === "attack") {
      var t = u.target ? byId(u.target) : null;
      if (!t || t.dead) { u.state = "idle"; u.target = null; }
      else {
        var dt2 = dist(u.x, u.y, t.x, t.y);
        if (dt2 <= d.range + 2.6) {
          u.atkCd -= dt;
          if (u.atkCd <= 0) {
            u.atkCd = 1.1;
            damage(t, d.atk + techAtk(u.team), u.cls);
            G.events.push({ t: "hit", x: t.x, y: t.y });
          }
        } else {
          if (!u.path || u.pi >= (u.path ? u.path.length : 0)) {
            u.path = findPath(u.x, u.y, t.x, t.y); u.pi = 0;
          }
          stepPath(u, dt);
        }
        return;
      }
    }

    if (u.state === "move") {
      if (stepPath(u, dt)) { u.state = "idle"; u.path = null; }
      return;
    }

    /* idle: auto-acquire */
    if (u.type !== "villager") {
      var foe = nearestEnemy(u, d.los);
      if (foe) { u.state = "attack"; u.target = foe.id; }
    }
  }

  function separate() {
    for (var i = 0; i < G.ents.length; i++) {
      var a = G.ents[i];
      if (a.dead || a.kind !== "unit") continue;
      for (var j = i + 1; j < G.ents.length; j++) {
        var b = G.ents[j];
        if (b.dead || b.kind !== "unit") continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        if (d2 > 0.0001 && d2 < 6.25) {
          var d = Math.sqrt(d2), push = (2.5 - d) * 0.5;
          a.x -= dx / d * push; a.y -= dy / d * push;
          b.x += dx / d * push; b.y += dy / d * push;
        }
      }
    }
  }

  function updateBuilding(b, dt) {
    var d = BUILDINGS[b.type];
    if (b.progress < 1) return;
    if (b.type === "farm") {
      if (b.food === undefined) b.food = d.food || 0;
      if (b.food > 0) {
        var take = Math.min(b.food, 0.5 * dt);
        b.food -= take;
        if (b.team === 0) G.res.food += take;
      }
    }
    if (b.queue && b.queue.length) {
      var q = b.queue[0];
      q.t += dt;
      if (q.t >= q.total) {
        b.queue.shift();
        var ang = Math.random() * Math.PI * 2;
        var sx = b.x + Math.cos(ang) * (d.w * TILE * 0.62);
        var sy = b.y + Math.sin(ang) * (d.h * TILE * 0.62);
        spawnUnit(q.unit, b.team, sx, sy);
        G.stats.trained++;
        recalcPop();
      }
    }
    if (d.atk) {
      b.atkCd -= dt;
      if (b.atkCd <= 0) {
        var foe = nearestEnemy(b, d.range);
        if (foe) {
          b.atkCd = 1.4;
          damage(foe, d.atk + techAtk(b.team), "arc");
          G.events.push({ t: "hit", x: foe.x, y: foe.y });
        }
      }
    }
  }

  /* ===================== ENEMY AI ===================== */
  var ai = { nextThink: 6, waveAt: 55, waveNo: 0 };

  function aiThink() {
    var enemy = G.ents.filter(function (e) { return !e.dead && e.team === 1; });
    var vil = enemy.filter(function (e) { return e.kind === "unit" && e.type === "villager"; });
    var army = enemy.filter(function (e) { return e.kind === "unit" && e.type !== "villager"; });
    var bld = enemy.filter(function (e) { return e.kind === "building" && e.progress >= 1; });
    var tc = bld.filter(function (e) { return e.type === "towncenter"; })[0];
    if (!tc) return;

    /* assign idle villagers to gather */
    for (var i = 0; i < vil.length; i++) {
      if (vil[i].state === "idle") {
        var n = pickNodeNear(vil[i]);
        if (n) { vil[i].state = "gather"; vil[i].node = n.id; }
      }
    }
    /* economy: keep villagers coming */
    if (vil.length < 8 && tc.queue.length < 2 && G.t > 8) train(tc.id, "villager");

    /* houses when near cap */
    var eCap = 0;
    bld.forEach(function (b) { eCap += BUILDINGS[b.type].popCap || 0; });
    if (army.length + vil.length >= eCap - 2 && G.res.wood >= 30) {
      var spot = findSpotNear(tc, "house");
      if (spot) placeBuilding("house", spot.x, spot.y, 1);
    }
    /* barracks */
    var bar = bld.filter(function (e) { return e.type === "barracks"; })[0];
    if (!bar && G.res.wood >= 175) {
      var sp2 = findSpotNear(tc, "barracks");
      if (sp2) placeBuilding("barracks", sp2.x, sp2.y, 1);
    }
    /* train army */
    if (bar && bar.queue.length < 2) {
      var pick = ["spearman", "archer", "knight"][Math.floor(Math.random() * 3)];
      train(bar.id, pick);
    }
    /* wave attack */
    if (G.t > ai.waveAt && army.length >= 4) {
      ai.waveAt = G.t + 42; ai.waveNo++;
      var ptc = G.ents.filter(function (e) { return !e.dead && e.team === 0 && e.kind === "building" && e.type === "towncenter"; })[0];
      if (ptc) {
        army.forEach(function (u) { u.state = "attack"; u.target = ptc.id; });
      }
    }
  }
  function pickNodeNear(u) {
    var best = null, bd = 1e9;
    for (var i = 0; i < G.ents.length; i++) {
      var n = G.ents[i];
      if (n.dead || n.kind !== "node" || n.amount <= 0) continue;
      var d = dist(u.x, u.y, n.x, n.y);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function findSpotNear(b, type) {
    var d = BUILDINGS[type];
    for (var r = 2; r < 16; r += 1) {
      for (var a = 0; a < 12; a++) {
        var ang = (a / 12) * Math.PI * 2;
        var x = b.x + Math.cos(ang) * r * TILE;
        var y = b.y + Math.sin(ang) * r * TILE;
        if (canPlace(type, x, y)) return { x: x, y: y };
      }
    }
    return null;
  }

  /* ===================== TICK ===================== */
  function tick(dt) {
    if (!G || G.over) return;
    dt = Math.min(0.1, dt);
    G.t += dt;
    if (G.blockDirty) rebuildBlock();
    G.fogT = (G.fogT || 0) + dt;
    if (G.fogT > 0.2) { G.fogT = 0; updateFog(); }

    var i, e;
    for (i = 0; i < G.ents.length; i++) {
      e = G.ents[i];
      if (e.dead) continue;
      if (e.kind === "unit") updateUnit(e, dt);
      else if (e.kind === "building") updateBuilding(e, dt);
    }
    separate();
    recalcPop();

    ai.nextThink -= dt;
    if (ai.nextThink <= 0) { ai.nextThink = 5; aiThink(); }

    /* sweep */
    var alive = [];
    for (i = 0; i < G.ents.length; i++) if (!G.ents[i].dead) alive.push(G.ents[i]);
    if (alive.length !== G.ents.length) { G.ents = alive; G.blockDirty = true; }

    /* win / lose */
    var myTC = false, enTC = false;
    for (i = 0; i < G.ents.length; i++) {
      e = G.ents[i];
      if (e.kind !== "building" || e.type !== "towncenter") continue;
      if (e.team === 0) myTC = true; else enTC = true;
    }
    if (!myTC) G.over = "lose";
    else if (!enTC) G.over = "win";
  }

  /* ===================== BOOT ===================== */
  function boot() {
    G = freshState();
    G.techs = {};
    G.fog = [];
    for (var fi = 0; fi < GRID * GRID; fi++) G.fog.push(0);
    /* small water pockets kept in the middle band so they never sit on a base */
    G.water = []; G.waterPockets = [];
    for (var wi = 0; wi < GRID * GRID; wi++) G.water.push(0);
    (function makeWater() {
      var R = rnd(4242);
      for (var pI = 0; pI < 7; pI++) {
        var cx = 20 + Math.floor(R() * (GRID - 40));
        var cy = 20 + Math.floor(R() * (GRID - 40));
        var rad = 2 + Math.floor(R() * 3);
        var placed = 0;
        for (var wy = cy - rad; wy <= cy + rad; wy++) {
          for (var wx = cx - rad; wx <= cx + rad; wx++) {
            if (wx < 4 || wy < 4 || wx >= GRID - 4 || wy >= GRID - 4) continue;
            var ddx = wx - cx, ddy = wy - cy;
            if (ddx * ddx + ddy * ddy > rad * rad) continue;
            G.water[wy * GRID + wx] = 1; placed++;
          }
        }
        if (placed > 4) G.waterPockets.push({ x: cx * TILE, y: cy * TILE, r: (rad + 0.4) * TILE });
      }
    })();
    window.CF.G = G;
    window.CF.TECHS = TECHS;
    window.CF.research = research;
    window.CF.hasTech = hasTech;
    window.CF.isVisible = isVisible;
    window.CF.fogAt = fogAt;
    window.CF.GRID = GRID;
    window.CF.select = function (ids) { G.sel = (ids || []).slice(); return G.sel.length; };
    window.CF.CIVS = CIVS;
    window.CF.setCiv = setCiv;
    window.CF.waterAt = waterAt;
    window.CF.waterPockets = function () { return G ? (G.waterPockets || []) : []; };
    genMap(7);
    G.ents = []; G.nextId = 1;
    ai = { nextThink: 6, waveAt: 55, waveNo: 0 };

    /* resource nodes as entities */
    for (var i = 0; i < map.nodes.length; i++) spawnNode(map.nodes[i]);

    var midY = GRID / 2 * TILE;
    var myTC = spawnBuilding("towncenter", 0, 12 * TILE, midY, true);
    var enTC = spawnBuilding("towncenter", 1, (GRID - 12) * TILE, midY, true);

    /* starting villagers */
    for (var v = 0; v < 5; v++) {
      var a = (v / 5) * Math.PI * 2;
      spawnUnit("villager", 0, myTC.x + Math.cos(a) * 14, myTC.y + Math.sin(a) * 14);
      spawnUnit("villager", 1, enTC.x + Math.cos(a) * 14, enTC.y + Math.sin(a) * 14);
    }
    spawnUnit("spearman", 0, myTC.x + 16, myTC.y + 10);

    rebuildBlock();
    recalcPop();
    G.started = true;
    return G;
  }

  /* ===================== EXPORT ===================== */
  window.CF = {
    G: null,
    UNITS: UNITS, BUILDINGS: BUILDINGS, AGES: AGES,
    TILE: TILE, GRID: GRID, WORLD: WORLD,
    boot: boot, tick: tick, reset: boot,
    costs: costs, canAfford: canAfford, canPlace: canPlace,
    placeBuilding: placeBuilding, train: train, advanceAge: advanceAge,
    command: command, selected: selected, byId: byId,
    spawnUnit: spawnUnit, spawnBuilding: spawnBuilding,
    findPath: findPath, recalcPop: recalcPop,
    map: map, ai: function () { return ai; }
  };
})();
