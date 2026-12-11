/* ============================================================================
   cf-gear.js — medieval bone-attached gear + paused character sheet
   for Castle Forger.  Classic script (no ES modules) so it drops into the
   existing cf-core/cf-render/cf-ui chain.

   Sockets verified present in the KayKit rigs used by this game
   (assets/chars/Knight.glb, Barbarian.glb, Rogue_Hooded.glb):
     handslot.r   handslot.l   head   chest   spine   hips

   three.js sanitises node names: PropertyBinding.sanitizeNodeName strips
   [ ] . : / and turns spaces into underscores, so "handslot.r" arrives in the
   scene graph as "handslotr".  Everything below compares on that form.
   ========================================================================== */
(function (global) {
  "use strict";

  var SLOTS = ["weapon", "offhand", "head", "chest", "shoulders", "hips"];

  var SLOT_LABEL = {
    weapon: "WEAPON", offhand: "OFF-HAND", head: "HEAD",
    chest: "CHEST", shoulders: "SHOULDERS", hips: "BELT"
  };

  var SLOT_ICON = {
    weapon: "\u2694", offhand: "\u26E8", head: "\u26D1",
    chest: "\u2748", shoulders: "\u25C6", hips: "\u25A4"
  };

  /* Two rig families are supported. KayKit uses handslot.r / handslot.l /
     head / chest / hips; Quaternius modular uses Hand.R / Hand.L / Head /
     Chest / Hips. Try every candidate in order and take the first hit, so the
     same catalogue works whichever character model is loaded. */
  var BONE_CANDIDATES = {
    weapon:    ["handslot.r", "Hand.R", "MiddleHand.R", "hand.r"],
    offhand:   ["handslot.l", "Hand.L", "MiddleHand.L", "hand.l"],
    head:      ["head", "Head", "Neck"],
    chest:     ["chest", "Chest", "Spine"],
    shoulders: ["chest", "Chest", "Shoulder.R"],
    hips:      ["hips", "Hips", "Root"]
  };
  /* Per-slot mount rotation, solved empirically against the Quaternius rig by
     trying ten rotation combinations and measuring the world bounding box.
     With no rotation a sword lies flat pointing along Z (h 0.09, d 1.27) and
     the kite shield lies flat too (h 0.43). A quarter turn about X stands both
     upright: sword h 1.27, shield h 0.94. */
  var SLOT_ROT = {
    weapon: [Math.PI / 2, 0, 0],
    offhand: [Math.PI / 2, 0, 0]
  };

  var BONE_FOR_SLOT = {
    weapon: "handslot.r", offhand: "handslot.l", head: "head",
    chest: "chest", shoulders: "chest", hips: "hips"
  };

  var RARITY = {
    common: 0x9fb3c4, uncommon: 0x5ad2a0, rare: 0x4aa8ff,
    epic: 0xc07bff, legendary: 0xffb545
  };

  function normName(s) {
    return String(s).replace(/\s/g, "_").replace(/[\[\]\.:\/]/g, "");
  }

  function findBone(root, name) {
    var target = normName(name), hit = null;
    root.traverse(function (o) {
      if (hit || !o.name) return;
      if (normName(o.name) === target) hit = o;
    });
    return hit;
  }

  /* ---------- material helpers ---------- */
  function mat(T, hex, rough, metal) {
    return new T.MeshStandardMaterial({
      color: hex, metalness: metal === undefined ? 0.75 : metal,
      roughness: rough === undefined ? 0.42 : rough
    });
  }
  function bm(T, w, h, d, m, x, y, z) {
    var o = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    o.position.set(x || 0, y || 0, z || 0);
    o.castShadow = true; return o;
  }
  function cm(T, rt, rb, h, m, seg) {
    var o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 10), m);
    o.castShadow = true; return o;
  }
  function sm(T, r, m, seg) {
    var o = new T.Mesh(new T.SphereGeometry(r, seg || 12, (seg || 12) - 2), m);
    o.castShadow = true; return o;
  }

  /* ==========================================================================
     THE MEDIEVAL CATALOGUE
     Every build() returns an Object3D centred on its own origin.  mount holds
     the local offset and euler used when parenting to the bone.
     ========================================================================== */
  /* ==========================================================================
     ITEM META
     The inspection panel Blair asked for (Wildrunner Boots reference) shows an
     item level, a star rating, a power score and two stat groups, so every
     piece needs numbers behind it. Kept in one table rather than sprinkled
     through the builders so it can be rebalanced without touching geometry.
     base = the big "Base Stats" lines, subs = the smaller sub-stat lines.
     ========================================================================== */
  var META = {
    arming_sword:    { level: 12, stars: 2, score: 148, base: [["Attack", 34]],                      subs: [["Attack", 12], ["Crit Damage", "2.8%"]] },
    war_axe:         { level: 18, stars: 3, score: 236, base: [["Attack", 52]],                      subs: [["Attack", 18], ["Crit Damage", "3.4%"]] },
    war_spear:       { level: 16, stars: 3, score: 210, base: [["Attack", 46], ["Speed", 8]],        subs: [["Attack", 15], ["Crit Damage", "2.1%"]] },
    kite_shield:     { level: 15, stars: 3, score: 198, base: [["Defense", 44]],                     subs: [["Defense", 16], ["HP", 60]] },
    round_buckler:   { level: 10, stars: 2, score: 132, base: [["Defense", 30], ["Speed", 6]],       subs: [["Defense", 11]] },
    great_helm:      { level: 20, stars: 4, score: 274, base: [["Defense", 58]],                     subs: [["HP", 90], ["Defense", 19]] },
    hood:            { level: 8,  stars: 2, score: 118, base: [["Speed", 12], ["Defense", 18]],      subs: [["Speed", 7]] },
    plate_cuirass:   { level: 22, stars: 4, score: 302, base: [["Defense", 70], ["HP", 120]],        subs: [["Defense", 24], ["HP", 150]] },
    leather_jerkin:  { level: 11, stars: 2, score: 140, base: [["Defense", 26], ["Speed", 9]],       subs: [["Speed", 6]] },
    steel_pauldrons: { level: 17, stars: 3, score: 224, base: [["Defense", 48]],                     subs: [["HP", 80], ["Defense", 14]] },
    fur_mantle:      { level: 13, stars: 2, score: 160, base: [["HP", 110], ["Defense", 22]],        subs: [["HP", 95]] },
    sword_belt:      { level: 9,  stars: 2, score: 124, base: [["Attack", 22], ["Defense", 14]],     subs: [["Attack", 9]] },
    war_pouch:       { level: 7,  stars: 1, score: 96,  base: [["Speed", 8], ["HP", 40]],            subs: [["Speed", 5]] }
  };

  function attachMeta(item) {
    var m = META[item.id] || { level: 1, stars: 1, score: 100, base: [], subs: [] };
    item.level = m.level; item.stars = m.stars; item.score = m.score;
    item.base = m.base; item.subs = m.subs;
    return item;
  }

  function buildCatalogue(T) {
    var steel = mat(T, 0xb8c0c8, 0.32, 0.92);
    var darkSteel = mat(T, 0x6e7780, 0.42, 0.9);
    var gold = mat(T, 0xd4a02a, 0.3, 0.95);
    var leather = mat(T, 0x5a3d24, 0.85, 0.05);
    var darkLeather = mat(T, 0x3a2718, 0.9, 0.05);
    var wood = mat(T, 0x6b4a2c, 0.85, 0.02);
    var iron = mat(T, 0x4a525a, 0.5, 0.85);
    var clothRed = mat(T, 0x8e2f26, 0.9, 0.02);
    var clothBlue = mat(T, 0x2f4d8e, 0.9, 0.02);
    var fur = mat(T, 0x8a7458, 0.95, 0.0);

    return [
      /* ---------------- WEAPONS ---------------- */
      {
        id: "arming_sword", slot: "weapon", name: "Arming Sword", rarity: "uncommon",
        desc: "Balanced one-handed blade. Reliable in every melee.",
        mount: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var blade = bm(T, 0.055, 0.86, 0.014, steel, 0, 0.46, 0);
          var tip = new T.Mesh(new T.ConeGeometry(0.04, 0.13, 4), steel);
          tip.position.set(0, 0.95, 0); tip.castShadow = true;
          var guard = bm(T, 0.30, 0.035, 0.05, gold, 0, 0.02, 0);
          var grip = cm(T, 0.024, 0.028, 0.20, darkLeather, 8); grip.position.y = -0.10;
          var pommel = sm(T, 0.038, gold, 10); pommel.position.y = -0.21;
          g.add(blade); g.add(tip); g.add(guard); g.add(grip); g.add(pommel);
          return g;
        }
      },
      {
        id: "war_axe", slot: "weapon", name: "Bearded War Axe", rarity: "rare",
        desc: "Heavy head, short haft. Splits shields.",
        mount: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var haft = cm(T, 0.022, 0.026, 1.02, wood, 8); haft.position.y = 0.34;
          var head = bm(T, 0.05, 0.30, 0.20, darkSteel, 0, 0.74, 0.09);
          var edge = bm(T, 0.028, 0.32, 0.05, steel, 0, 0.74, 0.20);
          var collar = cm(T, 0.032, 0.032, 0.05, iron, 8); collar.position.y = 0.56;
          g.add(haft); g.add(head); g.add(edge); g.add(collar);
          return g;
        }
      },
      {
        id: "war_spear", slot: "weapon", name: "Ash War Spear", rarity: "common",
        desc: "Long reach. Good against cavalry.",
        mount: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var shaft = cm(T, 0.018, 0.020, 1.9, wood, 8); shaft.position.y = 0.55;
          var leaf = new T.Mesh(new T.ConeGeometry(0.055, 0.34, 4), steel);
          leaf.position.y = 1.66; leaf.castShadow = true;
          var socket = cm(T, 0.026, 0.026, 0.09, iron, 8); socket.position.y = 1.46;
          g.add(shaft); g.add(leaf); g.add(socket);
          return g;
        }
      },

      /* ---------------- OFF-HAND ---------------- */
      {
        id: "kite_shield", slot: "offhand", name: "Kite Shield", rarity: "uncommon",
        desc: "Covers shoulder to knee. Team heraldry.",
        mount: { pos: [0, 0, 0.02], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var face = bm(T, 0.42, 0.60, 0.045, wood, 0, 0.12, 0);
          var taper = new T.Mesh(new T.ConeGeometry(0.21, 0.34, 4), wood);
          taper.position.set(0, -0.34, 0); taper.rotation.x = Math.PI;
          var boss = sm(T, 0.085, steel, 12); boss.position.set(0, 0.14, 0.04);
          var rimT = bm(T, 0.44, 0.05, 0.055, steel, 0, 0.40, 0);
          var rimB = bm(T, 0.44, 0.05, 0.055, steel, 0, -0.16, 0);
          var stripe = bm(T, 0.09, 0.58, 0.05, clothBlue, 0, 0.12, 0.026);
          g.add(face); g.add(taper); g.add(boss); g.add(rimT); g.add(rimB); g.add(stripe);
          return g;
        }
      },
      {
        id: "round_buckler", slot: "offhand", name: "Round Buckler", rarity: "common",
        desc: "Light, fast, for parrying.",
        mount: { pos: [0, 0, 0.02], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var disc = cm(T, 0.30, 0.30, 0.035, wood, 20);
          disc.rotation.x = Math.PI / 2;
          var rim = new T.Mesh(new T.TorusGeometry(0.30, 0.022, 8, 24), steel);
          var boss = sm(T, 0.075, steel, 12); boss.position.z = 0.04;
          g.add(disc); g.add(rim); g.add(boss);
          return g;
        }
      },

      /* ---------------- HEAD ---------------- */
      {
        id: "great_helm", slot: "head", name: "Great Helm", rarity: "rare",
        desc: "Full face coverage. Slows nothing.",
        mount: { pos: [0, 0.02, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var dome = cm(T, 0.135, 0.145, 0.20, steel, 14);
          var top = sm(T, 0.135, steel, 14); top.position.y = 0.10; top.scale.y = 0.6;
          var brow = bm(T, 0.29, 0.035, 0.02, darkSteel, 0, 0.03, 0.135);
          var slit = bm(T, 0.20, 0.022, 0.02, mat(T, 0x11161c, 0.9, 0.2), 0, -0.01, 0.138);
          var breath = bm(T, 0.10, 0.05, 0.02, darkSteel, 0, -0.10, 0.132);
          g.add(dome); g.add(top); g.add(brow); g.add(slit); g.add(breath);
          return g;
        }
      },
      {
        id: "hood", slot: "head", name: "Ranger Hood", rarity: "common",
        desc: "Quiet. Keeps the sun off.",
        mount: { pos: [0, 0.02, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var cap = sm(T, 0.155, clothBlue, 14); cap.scale.set(1, 0.95, 1.05);
          var peak = bm(T, 0.22, 0.03, 0.14, clothBlue, 0, -0.02, 0.13);
          var drape = cm(T, 0.16, 0.19, 0.16, clothBlue, 12); drape.position.y = -0.12;
          g.add(cap); g.add(peak); g.add(drape);
          return g;
        }
      },

      /* ---------------- CHEST ---------------- */
      {
        id: "plate_cuirass", slot: "chest", name: "Plate Cuirass", rarity: "epic",
        desc: "Forged breastplate. Heavy, but it holds.",
        mount: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var torso = bm(T, 0.34, 0.40, 0.21, steel, 0, 0.02, 0);
          var belly = bm(T, 0.30, 0.12, 0.19, darkSteel, 0, -0.20, 0);
          var ridge = bm(T, 0.05, 0.40, 0.02, gold, 0, 0.02, 0.11);
          var collar = cm(T, 0.115, 0.135, 0.05, darkSteel, 12); collar.position.y = 0.235;
          g.add(torso); g.add(belly); g.add(ridge); g.add(collar);
          return g;
        }
      },
      {
        id: "leather_jerkin", slot: "chest", name: "Leather Jerkin", rarity: "uncommon",
        desc: "Boiled leather. Light and quiet.",
        mount: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var torso = bm(T, 0.33, 0.38, 0.20, leather, 0, 0.02, 0);
          var strap = bm(T, 0.06, 0.40, 0.02, darkLeather, 0.10, 0.02, 0.105);
          var buckle = bm(T, 0.05, 0.05, 0.02, gold, 0.10, -0.06, 0.112);
          g.add(torso); g.add(strap); g.add(buckle);
          return g;
        }
      },

      /* ---------------- SHOULDERS ---------------- */
      {
        id: "steel_pauldrons", slot: "shoulders", name: "Steel Pauldrons", rarity: "rare",
        desc: "Layered shoulder plates.",
        mount: { pos: [0, 0.06, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          [-1, 1].forEach(function (s) {
            var cap = sm(T, 0.115, steel, 12);
            cap.position.set(s * 0.20, 0, 0); cap.scale.set(1, 0.72, 1);
            var lamel = bm(T, 0.13, 0.05, 0.19, darkSteel, s * 0.235, -0.09, 0);
            var spike = new T.Mesh(new T.ConeGeometry(0.035, 0.10, 6), steel);
            spike.position.set(s * 0.26, 0.07, 0);
            g.add(cap); g.add(lamel); g.add(spike);
          });
          return g;
        }
      },
      {
        id: "fur_mantle", slot: "shoulders", name: "Fur Mantle", rarity: "common",
        desc: "Warm. Northern issue.",
        mount: { pos: [0, 0.06, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var collar = new T.Mesh(new T.TorusGeometry(0.19, 0.075, 8, 18), fur);
          collar.rotation.x = Math.PI / 2;
          [-1, 1].forEach(function (s) {
            var puff = sm(T, 0.105, fur, 10);
            puff.position.set(s * 0.19, -0.02, 0);
            g.add(puff);
          });
          g.add(collar);
          return g;
        }
      },

      /* ---------------- HIPS ---------------- */
      {
        id: "sword_belt", slot: "hips", name: "Sword Belt", rarity: "common",
        desc: "Wide belt with a brass buckle.",
        mount: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var band = new T.Mesh(new T.TorusGeometry(0.165, 0.030, 8, 22), leather);
          band.rotation.x = Math.PI / 2;
          var buckle = bm(T, 0.07, 0.06, 0.025, gold, 0, 0, 0.17);
          var tail = bm(T, 0.05, 0.20, 0.02, darkLeather, 0.03, -0.11, 0.165);
          g.add(band); g.add(buckle); g.add(tail);
          return g;
        }
      },
      {
        id: "war_pouch", slot: "hips", name: "War Pouch", rarity: "uncommon",
        desc: "Coin, flint and field rations.",
        mount: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 },
        build: function () {
          var g = new T.Group();
          var band = new T.Mesh(new T.TorusGeometry(0.165, 0.026, 8, 22), darkLeather);
          band.rotation.x = Math.PI / 2;
          var bag = bm(T, 0.13, 0.15, 0.09, leather, 0.17, -0.09, 0.02);
          var flap = bm(T, 0.135, 0.05, 0.095, darkLeather, 0.17, -0.02, 0.02);
          var clasp = sm(T, 0.018, gold, 8); clasp.position.set(0.17, -0.045, 0.07);
          g.add(band); g.add(bag); g.add(flap); g.add(clasp);
          return g;
        }
      }
    ].map(attachMeta);
  }

  /* ==========================================================================
     THE SYSTEM
     ========================================================================== */
  function createGearSystem(T, opts) {
    opts = opts || {};
    var ITEMS = opts.catalogue || buildCatalogue(T);
    var byId = {};
    ITEMS.forEach(function (i) { byId[i.id] = i; });

    var state = Object.assign({}, opts.initial || {});
    var attached = {};

    function itemsForSlot(slot) {
      return ITEMS.filter(function (i) { return i.slot === slot; });
    }

    function detach(root, slot) {
      var obj = attached[slot];
      if (obj && obj.parent) obj.parent.remove(obj);
      delete attached[slot];
      delete state[slot];
    }

    function equip(root, slot, itemId) {
      var item = byId[itemId];
      if (!item || !root) return null;
      detach(root, slot);
      var bone = null;
      var cands = BONE_CANDIDATES[slot] || [BONE_FOR_SLOT[slot]];
      for (var ci = 0; ci < cands.length && !bone; ci++) bone = findBone(root, cands[ci]);
      if (!bone) return null;

      var obj = item.build();
      var m = item.mount || {};

      /* Rig families disagree wildly on scale. KayKit bones sit at roughly
         world scale 1, but the Quaternius armature carries about 107x, so a
         piece parented to a bone inherits that and renders as a giant. Divide
         both the offset and the size by the bone's world scale so every item
         lands at the same real-world size on either rig. */
      var ws = new T.Vector3();
      bone.getWorldScale(ws);
      var inv = 1 / Math.max(0.0001, ws.x);
      var baseScale = (m.scale || 1) * inv;

      if (m.pos) obj.position.set(m.pos[0] * inv, m.pos[1] * inv, m.pos[2] * inv);
      var sr = SLOT_ROT[slot] || [0, 0, 0];
      var ir = m.rot || [0, 0, 0];
      obj.rotation.set(ir[0] + sr[0], ir[1] + sr[1], ir[2] + sr[2]);
      obj.scale.setScalar(baseScale);
      obj.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
      obj.userData.isGear = slot;

      bone.add(obj);
      attached[slot] = obj;
      state[slot] = itemId;
      return obj;
    }

    function clear(root) {
      SLOTS.forEach(function (s) { detach(root, s); });
    }

    function apply(root, newState) {
      clear(root);
      Object.keys(newState || {}).forEach(function (slot) {
        if (SLOTS.indexOf(slot) >= 0 && newState[slot]) equip(root, slot, newState[slot]);
      });
    }

    function stateCopy() { return Object.assign({}, state); }

    function save(key) {
      try { global.localStorage.setItem(key, JSON.stringify(state)); } catch (e) {}
    }
    function load(key) {
      try {
        var raw = global.localStorage.getItem(key);
        if (raw) state = JSON.parse(raw) || {};
      } catch (e) {}
      return stateCopy();
    }

    return {
      ITEMS: ITEMS, SLOTS: SLOTS, byId: byId, itemsForSlot: itemsForSlot,
      equip: equip, detach: detach, clear: clear, apply: apply,
      state: stateCopy, save: save, load: load, attached: attached, findBone: findBone
    };
  }

  global.CFGear = {
    SLOTS: SLOTS, SLOT_LABEL: SLOT_LABEL, SLOT_ICON: SLOT_ICON,
    RARITY: RARITY, BONE_FOR_SLOT: BONE_FOR_SLOT, BONE_CANDIDATES: BONE_CANDIDATES,
    SLOT_ROT: SLOT_ROT, META: META,
    buildCatalogue: buildCatalogue, createGearSystem: createGearSystem,
    findBone: findBone, normName: normName
  };
})(window);
