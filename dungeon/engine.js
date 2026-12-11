/* DUNGEON HUNTERS rules engine. No DOM, no three.js: pure state in, state out,
   so combat, buffs and drops are testable without a renderer. */
(function (g) {
  "use strict";
  var D = g.DH;

  /* ---- seeded RNG so a run is reproducible in tests ---- */
  var seed = (Date.now() % 2147483647) || 1;
  function rnd() { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }
  function setSeed(s) { seed = s % 2147483647 || 1; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }

  /* ---- save / load ---- */
  var KEY = "dh_save_v1";
  function freshSave() {
    var gear = {};   /* heroId -> { slot: itemId } */
    var heroes = {};
    D.HEROES.forEach(function (h) {
      gear[h.id] = {};
      heroes[h.id] = { level: 1, xp: 0 };
    });
    /* starter kit so the first screen is not empty */
    gear.barb.weapon = "w_hammer";  gear.barb.head = "h_helm";  gear.barb.chest = "c_leather";
    gear.knight.weapon = "w_sword"; gear.knight.offhand = "o_kite"; gear.knight.head = "h_helm";
    gear.mage.weapon = "w_staff";   gear.mage.chest = "c_robe";
    return {
      v: 1, party: ["barb", "knight", "mage"], heroes: heroes, gear: gear,
      bag: ["h_great", "n_charm", "s_mantle", "b_cloak", "t_belt", "l_pants"],
      buff: null, cleared: {}, gold: 0
    };
  }
  function load() {
    try {
      var raw = g.localStorage && g.localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && s.v === 1) return s; }
    } catch (e) {}
    return freshSave();
  }
  function save(s) { try { g.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  /* ---- hero stats from attributes + level + gear ---- */
  function heroDef(id) { for (var i = 0; i < D.HEROES.length; i++) if (D.HEROES[i].id === id) return D.HEROES[i]; return null; }

  function itemPower(it) {
    var r = D.RARITY[it.rarity].mult, p = 0, k;
    for (k in it.stats) p += it.stats[k] * (k === "hp" ? 0.25 : k === "mp" ? 0.3 : 1);
    return Math.round(p * r * (1 + it.level * 0.04));
  }
  function itemStars(it) { return D.RARITY_ORDER.indexOf(it.rarity) + 1; }

  function compute(save, heroId, withBuff) {
    var def = heroDef(heroId), lv = save.heroes[heroId].level;
    var a = def.attrs;
    var st = {
      hp: def.base.hp + a.sta * 9 + lv * 14,
      mp: def.base.mp + a.int * 3 + lv * 4,
      atk: a.str * 2 + a.agi + lv * 3,
      mag: a.int * 3 + a.spi + lv * 2,
      def: a.sta + Math.round(a.str * 0.5) + lv * 2,
      spd: 6 + Math.round(a.agi * 0.7),
      crit: 5 + Math.round(a.agi * 0.6)
    };
    var worn = save.gear[heroId] || {};
    for (var slot in worn) {
      var it = D.GEAR_BY_ID[worn[slot]]; if (!it) continue;
      var m = D.RARITY[it.rarity].mult;
      for (var k in it.stats) st[k] = (st[k] || 0) + Math.round(it.stats[k] * (1 + (m - 1) * 0.35));
    }
    if (withBuff && save.buff) {
      var b = save.buff;
      if (b.flat) st[b.stat] = (st[b.stat] || 0) + b.amt;
      else if (b.stat in st) st[b.stat] = Math.round(st[b.stat] * (1 + b.amt));
    }
    st.score = Math.round(st.hp * 0.25 + st.mp * 0.3 + st.atk * 3 + st.mag * 2 + st.def * 2.5 + st.spd * 2 + st.crit * 2);
    return st;
  }

  /* ---- gear actions ---- */
  function bagHas(save, id) { return save.bag.indexOf(id) >= 0; }
  function equip(save, heroId, itemId) {
    var it = D.GEAR_BY_ID[itemId]; if (!it) return false;
    var bi = save.bag.indexOf(itemId); if (bi < 0) return false;
    var prev = save.gear[heroId][it.slot];
    save.bag.splice(bi, 1);
    if (prev) save.bag.push(prev);
    save.gear[heroId][it.slot] = itemId;
    return true;
  }
  function unequip(save, heroId, slot) {
    var cur = save.gear[heroId][slot]; if (!cur) return false;
    delete save.gear[heroId][slot]; save.bag.push(cur); return true;
  }

  /* ---- battle state ---- */
  function makeFighter(kind, id, name, st, extra) {
    var f = {
      kind: kind, id: id, name: name,
      hp: st.hp, maxHp: st.hp, mp: st.mp || 0, maxMp: st.mp || 0,
      atk: st.atk, mag: st.mag || st.atk, def: st.def, spd: st.spd, crit: st.crit || 5,
      alive: true, mods: [], guard: 0
    };
    for (var k in extra) f[k] = extra[k];
    return f;
  }

  function startBattle(save, dungeonId) {
    var dg = null;
    D.DUNGEONS.forEach(function (d) { if (d.id === dungeonId) dg = d; });
    var party = save.party.map(function (hid) {
      var def = heroDef(hid), st = compute(save, hid, true);
      return makeFighter("hero", hid, def.name, st, { cls: def.cls, skills: def.skills, model: def.model, colour: def.colour, hammer: !!def.hammer });
    });
    var B = {
      dungeon: dg, floor: 0, party: party, foes: [], turn: [], cur: 0,
      log: [], phase: "idle", over: null, round: 1, kills: 0, xpGain: 0
    };
    spawnFloor(B, 0);
    return B;
  }

  function spawnFloor(B, n) {
    B.floor = n;
    var lay = B.dungeon.encounters[n], scale = 1 + (B.dungeon.tier - 1) * 0.45 + n * 0.10;
    B.foes = lay.map(function (key, i) {
      var e = D.ENEMIES[key];
      return makeFighter("foe", key + "_" + n + "_" + i, e.name, {
        hp: Math.round(e.hp * scale), atk: Math.round(e.atk * scale), def: Math.round(e.def * scale),
        spd: e.spd, mp: 0, mag: Math.round(e.atk * scale), crit: 6
      }, { model: e.model, scale: e.scale, tint: e.tint, boss: !!e.boss, xp: e.xp, magic: !!e.magic, key: key });
    });
    buildTurnOrder(B);
  }

  function buildTurnOrder(B) {
    var all = B.party.concat(B.foes).filter(function (f) { return f.alive; });
    all.sort(function (a, b) { return b.spd - a.spd; });
    B.turn = all; B.cur = 0;
  }
  function actor(B) { return B.turn[B.cur] || null; }

  function effective(f, stat) {
    var v = f[stat];
    f.mods.forEach(function (m) { if (m.stat === stat) v = v * (1 + m.amt); });
    return v;
  }

  function dmgRoll(att, def, pow, magic) {
    var a = magic ? effective(att, "mag") : effective(att, "atk");
    var d = effective(def, "def");
    /* defence is a ratio, not a subtraction: d/(d+k) of the hit is absorbed, so
       big armour helps a lot but never makes a hero immune. */
    var raw = a * pow * (0.9 + rnd() * 0.2) * (60 / (60 + d));
    var crit = rnd() * 100 < att.crit;
    if (crit) raw *= 1.6;
    if (def.guard > 0) raw *= (1 - def.guard);
    return { dmg: Math.max(1, Math.round(raw)), crit: crit };
  }

  function hit(B, att, def, pow, magic, tag) {
    var r = dmgRoll(att, def, pow, magic);
    def.hp = Math.max(0, def.hp - r.dmg);
    var ev = { type: "hit", from: att.id, to: def.id, dmg: r.dmg, crit: r.crit, tag: tag };
    if (def.hp <= 0 && def.alive) {
      def.alive = false; ev.kill = true;
      if (def.kind === "foe") { B.kills++; B.xpGain += def.xp || 0; }
    }
    return ev;
  }

  /* perform an action; returns a list of events the renderer can play */
  function act(B, skillId, targetId) {
    var a = actor(B); if (!a || B.over) return [];
    var evs = [];
    var sk = skillId === "attack" ? { name: "Attack", kind: "dmg", cost: 0, pow: 1.0, clip: (D.HEROES.filter(function(h){return h.id===a.id;})[0]||{}).atkClip || "1H_Melee_Attack_Chop" } : D.SKILLS[skillId];
    if (!sk) return [];
    if (a.mp < sk.cost) return [{ type: "nomp" }];
    a.mp -= sk.cost;
    var foesOf = a.kind === "hero" ? B.foes : B.party, alliesOf = a.kind === "hero" ? B.party : B.foes;
    var liveFoes = foesOf.filter(function (f) { return f.alive; });
    var tgt = null;
    foesOf.concat(alliesOf).forEach(function (f) { if (f.id === targetId) tgt = f; });

    evs.push({ type: "act", from: a.id, skill: skillId, name: sk.name, clip: sk.clip, kind: sk.kind });

    if (sk.kind === "dmg") {
      if (!tgt || !tgt.alive || tgt.kind === a.kind) tgt = liveFoes[0];
      if (tgt) evs.push(hit(B, a, tgt, sk.pow, !!sk.magic, sk.name));
    } else if (sk.kind === "aoe") {
      liveFoes.forEach(function (f) { evs.push(hit(B, a, f, sk.pow, !!sk.magic, sk.name)); });
    } else if (sk.kind === "heal") {
      var ally = tgt && tgt.kind === a.kind && tgt.alive ? tgt : lowestHp(alliesOf);
      var amt = Math.round(effective(a, "mag") * sk.pow);
      ally.hp = Math.min(ally.maxHp, ally.hp + amt);
      evs.push({ type: "heal", from: a.id, to: ally.id, amt: amt });
    } else if (sk.kind === "buff") {
      alliesOf.filter(function (f) { return f.alive; }).forEach(function (f) {
        f.mods.push({ stat: sk.stat, amt: sk.amt, turns: sk.turns });
        evs.push({ type: "buff", to: f.id, stat: sk.stat, amt: sk.amt });
      });
    } else if (sk.kind === "guard") {
      a.guard = sk.amt; a.guardTurns = sk.turns;
      evs.push({ type: "buff", to: a.id, stat: "guard", amt: sk.amt });
    }
    return evs;
  }

  function lowestHp(arr) {
    var best = null;
    arr.forEach(function (f) { if (f.alive && (!best || f.hp / f.maxHp < best.hp / best.maxHp)) best = f; });
    return best;
  }

  /* move to the next living actor; tick buffs when a full round ends */
  function advance(B) {
    var wonFloor = B.foes.every(function (f) { return !f.alive; });
    var lost = B.party.every(function (f) { return !f.alive; });
    if (lost) { B.over = "lose"; return "lose"; }
    if (wonFloor) {
      if (B.floor >= B.dungeon.encounters.length - 1) { B.over = "win"; return "win"; }
      return "floorclear";
    }
    var guard = 0;
    do {
      B.cur++;
      if (B.cur >= B.turn.length) {
        B.cur = 0; B.round++;
        B.party.concat(B.foes).forEach(function (f) {
          f.mods = f.mods.filter(function (m) { m.turns--; return m.turns > 0; });
          if (f.guardTurns) { f.guardTurns--; if (f.guardTurns <= 0) f.guard = 0; }
        });
        buildTurnOrder(B);
      }
    } while ((!B.turn[B.cur] || !B.turn[B.cur].alive) && ++guard < 40);
    return "next";
  }

  function nextFloor(B) { spawnFloor(B, B.floor + 1); }

  /* ---- enemy brain ---- */
  function aiAct(B) {
    var a = actor(B);
    var targets = B.party.filter(function (f) { return f.alive; });
    if (!targets.length) return [];
    /* bosses sometimes sweep the party; everything else focuses the weakest */
    var tgt = lowestHp(targets);
    if (a.boss && rnd() < 0.3) {
      var evs = [{ type: "act", from: a.id, skill: "sweep", name: "Bone Sweep", clip: "2H_Melee_Attack_Slice", kind: "aoe" }];
      targets.forEach(function (t) { evs.push(hit(B, a, t, 0.8, false, "Bone Sweep")); });
      return evs;
    }
    var mag = !!a.magic;
    return [{ type: "act", from: a.id, skill: "attack", name: "Attack", clip: mag ? "Spellcast_Shoot" : "1H_Melee_Attack_Chop", kind: "dmg" }]
      .concat([hit(B, a, tgt, 1.0, mag, "Attack")]);
  }

  /* ---- rewards ---- */
  function rollRarity(tier, luck, floorBoost) {
    var w = D.DROP_WEIGHTS[tier] || D.DROP_WEIGHTS[1], tbl = {}, k;
    for (k in w) tbl[k] = w[k];
    /* Plunderer's Luck and boss floors shift weight upward one rung */
    var shift = (luck || 0) + (floorBoost || 0);
    for (var s = 0; s < shift; s++) {
      for (var i = 0; i < D.RARITY_ORDER.length - 1; i++) {
        var r = D.RARITY_ORDER[i], nx = D.RARITY_ORDER[i + 1], mv = Math.floor(tbl[r] * 0.35);
        tbl[r] -= mv; tbl[nx] += mv;
      }
    }
    var total = 0; for (k in tbl) total += tbl[k];
    var roll = rnd() * total, acc = 0;
    for (var j = 0; j < D.RARITY_ORDER.length; j++) {
      acc += tbl[D.RARITY_ORDER[j]]; if (roll < acc) return D.RARITY_ORDER[j];
    }
    return "common";
  }

  function rollDrop(tier, luck, floorBoost) {
    var rar = rollRarity(tier, luck, floorBoost);
    var pool = D.GEAR.filter(function (x) { return x.rarity === rar; });
    if (!pool.length) {  /* fall back down the ladder rather than dropping nothing */
      for (var i = D.RARITY_ORDER.indexOf(rar); i >= 0 && !pool.length; i--)
        pool = D.GEAR.filter(function (x) { return x.rarity === D.RARITY_ORDER[i]; });
    }
    return pick(pool);
  }

  /* rewards: 3 buff choices, one drop per hero plus a guaranteed boss drop */
  function makeRewards(save, B) {
    var luck = save.buff && save.buff.stat === "loot" ? save.buff.amt : 0;
    var drops = [];
    save.party.forEach(function () { drops.push(rollDrop(B.dungeon.tier, luck, 0)); });
    drops.push(rollDrop(B.dungeon.tier, luck, 1));   /* boss chest, one rung better */
    var pool = D.BUFFS.slice(), choices = [];
    while (choices.length < 3 && pool.length) choices.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return { drops: drops, buffChoices: choices, xp: B.xpGain };
  }

  function persist(s) { save(s); }

  g.DHE = {
    setSeed: setSeed, rnd: rnd, freshSave: freshSave, load: load, save: persist,
    heroDef: heroDef, compute: compute, itemPower: itemPower, itemStars: itemStars,
    equip: equip, unequip: unequip, bagHas: bagHas,
    startBattle: startBattle, actor: actor, act: act, advance: advance, nextFloor: nextFloor,
    aiAct: aiAct, effective: effective, rollRarity: rollRarity, rollDrop: rollDrop,
    makeRewards: makeRewards, claimRewards: function (s, B, r, b) { rewardsApply(s, B, r, b); }
  };

  function rewardsApply(s, B, r, buffId) {
    r.drops.forEach(function (d) { s.bag.push(d.id); });
    var ch = null; r.buffChoices.forEach(function (b) { if (b.id === buffId) ch = b; });
    s.buff = ch ? { id: ch.id, name: ch.name, stat: ch.stat, amt: ch.amt, flat: !!ch.flat, desc: ch.desc } : null;
    s.cleared[B.dungeon.id] = (s.cleared[B.dungeon.id] || 0) + 1;
    var share = Math.round(r.xp / s.party.length);
    s.party.forEach(function (hid) {
      var h = s.heroes[hid]; h.xp += share;
      while (h.xp >= h.level * 60) { h.xp -= h.level * 60; h.level++; }
    });
    s.gold += 40 * B.dungeon.tier;
    persist(s);
  }
})(window);
