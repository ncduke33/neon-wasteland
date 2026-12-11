/* DUNGEON HUNTERS: renderer, hero menu, battle loop, rewards.
   Rules live in engine.js; this file only draws and routes input. */
(function () {
  "use strict";
  var T = window.THREE, D = window.DH, E = window.DHE, I = window.DHI;
  var $ = function (id) { return document.getElementById(id); };
  var SV = E.load();

  /* ------------------------------------------------------------------ util */
  function toast(t) { var e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(function () { e.classList.remove("on"); }, 1800); }
  function show(id) {
    ["title", "hero", "battle", "reward"].forEach(function (s) { $(s).classList.toggle("on", s === id); });
    $("gl").style.visibility = (id === "title" || id === "reward" || id === "hero") ? "hidden" : "visible";
  }
  function stat(s, k) { return Math.round(s[k] || 0); }
  var STARS = 5;
  function starsHTML(n) { var h = ""; for (var i = 0; i < STARS; i++) h += '<i class="' + (i < n ? "f" : "") + '">\u2605</i>'; return h; }

  /* durability-style percent shown on each slot, derived from item power so a
     better piece reads higher. Mirrors the reference's 98% / 73% badges. */
  function pct(it) {
    var p = E.itemPower(it); return Math.max(18, Math.min(99, Math.round(30 + p * 0.55)));
  }

  /* =========================================================== TITLE SCREEN */
  function drawTitle() {
    var h = "";
    D.DUNGEONS.forEach(function (d) {
      var cl = SV.cleared[d.id] || 0;
      h += '<div class="dgn" data-d="' + d.id + '"><span class="tag">' + (cl ? "CLEARED x" + cl : "NEW") + '</span><b>' + d.name +
        '</b><small>' + d.blurb + '</small><small>Tier ' + d.tier + " \u00B7 " + d.encounters.length + ' floors \u00B7 boss at the end</small>' +
        '<div class="row" style="margin-top:8px"><button class="btn" data-go="' + d.id + '">ENTER</button></div></div>';
    });
    $("dgnList").innerHTML = h;
    var bb = SV.buff ? "ACTIVE BUFF: " + SV.buff.name + " \u00B7 " + SV.buff.desc : "";
    $("buffbar").textContent = bb;
    Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function (b) {
      b.onclick = function () { startRun(b.getAttribute("data-go")); };
    });
  }

  /* ============================================================ 3D STAGES */
  /* One shared GLTF cache. Characters are cloned with SkeletonUtils so many
     skeletons can share one download. */
  var CACHE = {}, LOADER = null, loaded = 0, toLoad = 0;
  function loadModel(name) {
    return new Promise(function (res, rej) {
      if (CACHE[name]) return res(CACHE[name]);
      if (!LOADER) LOADER = new window.GLTFLoader();
      LOADER.load("models/" + name + ".glb", function (g) { CACHE[name] = g; loaded++; var b = $("lbar"); if (b) b.style.width = Math.round(loaded / toLoad * 100) + "%"; res(g); }, undefined, rej);
    });
  }
  function cloneChar(name) {
    var g = CACHE[name];
    var root = window.SkeletonUtils.clone(g.scene);
    root.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material = o.material.clone(); } } });
    return { root: root, clips: g.animations };
  }
  function findClip(clips, want) {
    for (var i = 0; i < clips.length; i++) if (clips[i].name === want) return clips[i];
    return null;
  }
  function boneByName(root, names) {
    var found = null;
    root.traverse(function (o) {
      if (found || !o.isBone) return;
      var n = (o.name || "").toLowerCase().replace(/[\.\_]/g, "");
      for (var i = 0; i < names.length; i++) if (n === names[i]) found = o;
    });
    return found;
  }

  /* ---- a puppet = model + mixer + clip helpers ---- */
  function makePuppet(modelName, opts) {
    opts = opts || {};
    var c = cloneChar(modelName);
    var p = { root: c.root, clips: c.clips, mixer: new T.AnimationMixer(c.root), cur: null, actions: {}, hold: null };
    p.play = function (clip, o) {
      o = o || {};
      var cl = findClip(p.clips, clip) || findClip(p.clips, "Idle");
      if (!cl) return 0;
      var a = p.actions[cl.name] || (p.actions[cl.name] = p.mixer.clipAction(cl));
      a.reset(); a.enabled = true;
      a.setLoop(o.once ? T.LoopOnce : T.LoopRepeat, o.once ? 1 : Infinity);
      a.clampWhenFinished = !!o.hold;
      a.timeScale = o.speed || 1;
      if (p.cur && p.cur !== a) a.crossFadeFrom(p.cur, o.fade == null ? 0.15 : o.fade, false);
      a.play(); p.cur = a;
      return cl.duration / (o.speed || 1);
    };
    return p;
  }

  /* ------------------------------------------------------------ gear on model */
  /* Simple but visible: weapons and shield are real meshes parented to the hand
     bones, so what the hero wears in the menu is what swings in battle. */
  var HAMMER_SRC = null;
  function mat(c, r, m) { return new T.MeshStandardMaterial({ color: c, roughness: r == null ? 0.5 : r, metalness: m == null ? 0.8 : m }); }
  var RCOL = { common: 0x9aa3ab, uncommon: 0x5fc98a, rare: 0x4fa3e3, epic: 0xc35cf0, legendary: 0xf0a93f };
  function box(w, h, d, m, x, y, z) { var o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; }

  function buildWeapon(item, def) {
    var grp = new T.Group(), steel = mat(0xc4ccd4, 0.3, 0.92), wood = mat(0x6b4a2c, 0.8, 0.05), tint = mat(RCOL[item.rarity], 0.35, 0.7);
    var id = item.id;
    if (id === "w_hammer" || id === "w_maul") {
      /* the real CC0 Quaternius hammer, tinted by rarity */
      if (CACHE.Hammer_Double) {
        var h = CACHE.Hammer_Double.scene.clone(true);
        h.traverse(function (o) { if (o.isMesh) { o.material = o.material.clone(); o.material.color.lerp(new T.Color(RCOL[item.rarity]), id === "w_maul" ? 0.45 : 0.2); o.castShadow = true; } });
        var bb = new T.Box3().setFromObject(h), sz = new T.Vector3(); bb.getSize(sz);
        var k = 1.5 / Math.max(sz.x, sz.y, sz.z); h.scale.setScalar(k);
        var bb2 = new T.Box3().setFromObject(h), c = new T.Vector3(); bb2.getCenter(c);
        h.position.sub(c); grp.add(h); grp.userData.fit = "hammer";
        return grp;
      }
      grp.add(box(0.07, 1.1, 0.07, wood, 0, 0.45, 0)); grp.add(box(0.5, 0.3, 0.3, steel, 0, 1.05, 0));
    } else if (id === "w_sword" || id === "w_sun") {
      var len = id === "w_sun" ? 1.15 : 0.9;
      grp.add(box(0.07, len, 0.018, id === "w_sun" ? mat(0xffd36a, 0.2, 1) : steel, 0, len / 2 + 0.12, 0));
      grp.add(box(0.3, 0.05, 0.06, tint, 0, 0.12, 0)); grp.add(box(0.05, 0.22, 0.05, wood, 0, -0.02, 0));
    } else if (id === "w_staff") {
      grp.add(box(0.05, 1.5, 0.05, wood, 0, 0.55, 0));
      var orb = new T.Mesh(new T.SphereGeometry(0.13, 16, 12), new T.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff5a1a, emissiveIntensity: 1.4, roughness: 0.3 }));
      orb.position.set(0, 1.4, 0); grp.add(orb);
      var pl = new T.PointLight(0xff7a2a, 1.2, 3); pl.position.copy(orb.position); grp.add(pl);
    } else {
      grp.add(box(0.07, 0.9, 0.02, steel, 0, 0.5, 0));
    }
    return grp;
  }
  function buildShield(item) {
    var g = new T.Group(), m = mat(RCOL[item.rarity], 0.45, 0.7), dark = mat(0x3a3128, 0.7, 0.3);
    if (item.id === "o_tome") {
      g.add(box(0.28, 0.36, 0.07, mat(0x7a2a18, 0.7, 0.1), 0, 0, 0)); g.add(box(0.22, 0.3, 0.075, mat(0xf0e2c0, 0.9, 0), 0.01, 0, 0));
      return g;
    }
    var sc = item.id === "o_tower" ? 1.25 : 1;
    var body = new T.Mesh(new T.CylinderGeometry(0.34 * sc, 0.34 * sc, 0.07, 6), m);
    body.rotation.x = Math.PI / 2; body.scale.set(0.82, 1, 1.15 * sc); body.castShadow = true; g.add(body);
    var boss = new T.Mesh(new T.SphereGeometry(0.09, 12, 8), mat(0xd4a02a, 0.3, 0.95)); boss.position.z = 0.05; g.add(boss);
    g.add(box(0.05, 0.5 * sc, 0.02, dark, 0, 0, 0.04));
    return g;
  }

  /* put the equipped weapon/offhand on a puppet's hand bones */
  function dress(p, heroId) {
    var worn = SV.gear[heroId] || {};
    var hr = boneByName(p.root, ["handslotr", "handr"]), hl = boneByName(p.root, ["handslotl", "handl"]);
    [hr, hl].forEach(function (b) { if (b) { for (var i = b.children.length - 1; i >= 0; i--) if (b.children[i].userData.gear) b.remove(b.children[i]); } });
    var def = E.heroDef(heroId);
    if (worn.weapon && hr) {
      var wi = D.GEAR_BY_ID[worn.weapon], w = buildWeapon(wi, def);
      var ws = new T.Vector3(); hr.getWorldScale(ws); var inv = 1 / Math.max(0.0001, ws.x);
      w.userData.gear = true; w.scale.multiplyScalar(inv * 1.0);
      if (w.userData.fit === "hammer") { w.rotation.set(Math.PI / 2, 0, 0); w.position.set(0, 0.25 * inv, 0); }
      else { w.rotation.set(Math.PI / 2, 0, 0); }
      hr.add(w);
    }
    if (worn.offhand && hl) {
      var oi = D.GEAR_BY_ID[worn.offhand], s = buildShield(oi);
      var ws2 = new T.Vector3(); hl.getWorldScale(ws2); var inv2 = 1 / Math.max(0.0001, ws2.x);
      s.userData.gear = true; s.scale.multiplyScalar(inv2);
      s.rotation.set(0, Math.PI / 2, 0); s.position.set(0.06 * inv2, 0, 0.0);
      hl.add(s);
    }
    /* head and chest gear tint the model's own materials so it visibly changes */
    var tint = null, str = 0;
    ["chest", "head", "shoulders"].forEach(function (sl) {
      if (worn[sl]) { var it = D.GEAR_BY_ID[worn[sl]]; var r = D.RARITY_ORDER.indexOf(it.rarity); if (r >= str) { str = r; tint = RCOL[it.rarity]; } }
    });
    p.root.traverse(function (o) {
      if (o.isMesh && o.material && o.material.color) {
        if (!o.userData._base) o.userData._base = o.material.color.clone();
        o.material.color.copy(o.userData._base);
        if (tint && str > 0) o.material.color.lerp(new T.Color(tint), 0.10 + str * 0.05);
        if (o.material.emissive) { o.material.emissive.set(str >= 3 ? tint : 0x000000); o.material.emissiveIntensity = str >= 3 ? 0.05 + (str - 3) * 0.05 : 0; }
      }
    });
  }

  /* ============================================================ HERO MENU */
  var HM = { hid: "barb", sel: "weapon", rot: 0, ren: null, scene: null, cam: null, puppet: null, clock: new T.Clock(), raf: 0, ready: false };

  function initHeroStage() {
    var cv = $("heroCanvas");
    HM.ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: false });
    HM.ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    HM.ren.shadowMap.enabled = true; HM.ren.shadowMap.type = T.PCFSoftShadowMap;
    HM.ren.outputEncoding = T.sRGBEncoding; HM.ren.toneMapping = T.ACESFilmicToneMapping; HM.ren.toneMappingExposure = 1.15;
    HM.scene = new T.Scene();
    HM.cam = new T.PerspectiveCamera(32, 1, 0.1, 50); HM.cam.position.set(0, 1.35, 4.2); HM.cam.lookAt(0, 1.0, 0);
    HM.scene.add(new T.HemisphereLight(0xffe6c2, 0x2a1d10, 1.0));
    var key = new T.DirectionalLight(0xffe2b0, 2.1); key.position.set(2.6, 4.2, 3.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -2; key.shadow.camera.right = 2; key.shadow.camera.top = 3; key.shadow.camera.bottom = -1; HM.scene.add(key);
    var rim = new T.DirectionalLight(0x6aa8ff, 1.0); rim.position.set(-3, 2.5, -2.5); HM.scene.add(rim);
    /* gold-rimmed pedestal */
    var ped = new T.Mesh(new T.CylinderGeometry(0.85, 0.95, 0.12, 40), new T.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.55, metalness: 0.6 }));
    ped.position.y = -0.06; ped.receiveShadow = true; HM.scene.add(ped);
    var ring = new T.Mesh(new T.TorusGeometry(0.9, 0.025, 10, 64), new T.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 1, emissive: 0x6a4a10, emissiveIntensity: 0.5 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.0; HM.scene.add(ring);
    HM.group = new T.Group(); HM.scene.add(HM.group);
    HM.ready = true;
  }
  function sizeHeroStage() {
    var cv = $("heroCanvas"), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    HM.ren.setSize(w, h, false); HM.cam.aspect = w / h; HM.cam.updateProjectionMatrix();
  }
  function heroLoop() {
    HM.raf = requestAnimationFrame(heroLoop);
    if (!$("hero").classList.contains("on") || !HM.ready) return;
    var dt = Math.min(0.05, HM.clock.getDelta());
    if (HM.puppet) HM.puppet.mixer.update(dt);
    HM.group.rotation.y += (HM.rot - HM.group.rotation.y) * 0.12;
    HM.ren.render(HM.scene, HM.cam);
  }

  function setHeroModel(hid) {
    var def = E.heroDef(hid);
    if (HM.puppet) HM.group.remove(HM.puppet.root);
    var p = makePuppet(def.model); HM.puppet = p;
    p.root.scale.setScalar(1.15); p.root.position.y = 0;
    HM.group.add(p.root);
    p.play(def.hammer ? "2H_Melee_Idle" : "Idle");
    dress(p, hid);
  }

  function slotHTML(slot, hid) {
    var id = SV.gear[hid][slot], it = id ? D.GEAR_BY_ID[id] : null;
    if (!it) return '<button class="slot empty" data-slot="' + slot + '"><span class="em">' + D.SLOT_LABEL[slot].toUpperCase() + "</span></button>";
    var col = D.RARITY[it.rarity].col;
    return '<button class="slot' + (HM.sel === slot ? " sel" : "") + '" data-slot="' + slot + '" style="border-color:' + col + '">' +
      I.svg(it.id, col, slot) + '<span class="pct">' + pct(it) + "%</span></button>";
  }

  function drawHero() {
    var hid = HM.hid, def = E.heroDef(hid), st = E.compute(SV, hid, true), base = E.compute(SV, hid, false);
    $("hName").textContent = def.name; $("hCls").textContent = "Level " + SV.heroes[hid].level + " " + def.cls;
    var pt = $("hPortrait"); pt.style.background = "radial-gradient(circle at 40% 35%," + def.colour + ",#1a1410)"; pt.textContent = def.cls.charAt(0);
    $("hScore").textContent = "SCORE " + st.score;
    var bc = $("hBuff"); if (SV.buff) { bc.style.display = "block"; bc.textContent = "\u25B2 " + SV.buff.name; } else bc.style.display = "none";

    $("heroTabs").innerHTML = SV.party.map(function (id) {
      var d = E.heroDef(id); return '<button class="ht' + (id === hid ? " on" : "") + '" data-h="' + id + '"><i style="background:' + d.colour + '"></i>' + d.name + " \u00B7 " + d.cls + "</button>";
    }).join("");
    $("colL").innerHTML = D.SLOTS.left.map(function (s) { return slotHTML(s, hid); }).join("");
    $("colR").innerHTML = D.SLOTS.right.map(function (s) { return slotHTML(s, hid); }).join("");
    $("weps").innerHTML = D.SLOTS.bottom.map(function (s) { return slotHTML(s, hid); }).join("");

    function ln(a, b, up) { return '<div class="ln"><span>' + a + '</span><span class="' + (up ? "up" : "") + '">' + b + "</span></div>"; }
    var a = def.attrs;
    $("attA").innerHTML = ln("Strength:", a.str + Math.round((st.atk - base.atk) * 0.0) + SV.heroes[hid].level) + ln("Agility:", a.agi + SV.heroes[hid].level) +
      ln("Stamina:", a.sta + SV.heroes[hid].level) + ln("Intellect:", a.int) + ln("Spirit:", a.spi);
    $("attB").innerHTML = ln("Health:", st.hp) + ln("Attack:", st.atk) + ln("Defense:", st.def) + ln("Speed:", st.spd) + ln("Crit:", st.crit + "%");

    Array.prototype.forEach.call(document.querySelectorAll("#hero [data-slot]"), function (b) {
      b.onclick = function () { HM.sel = b.getAttribute("data-slot"); drawHero(); openBag(HM.sel); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("#heroTabs [data-h]"), function (b) {
      b.onclick = function () { HM.hid = b.getAttribute("data-h"); HM.sel = "weapon"; closeBag(); setHeroModel(HM.hid); drawHero(); };
    });
    drawItemCard();
  }

  /* Part 7 item card: level, score, five stars, base stats, flavour */
  function drawItemCard() {
    var hid = HM.hid, slot = HM.sel, id = SV.gear[hid][slot], it = id ? D.GEAR_BY_ID[id] : null, box = $("itemcard");
    if (!it) { box.innerHTML = '<div class="lab" style="text-align:center;padding:14px 0">' + D.SLOT_LABEL[slot].toUpperCase() + " IS EMPTY \u00B7 TAP TO EQUIP</div>"; return; }
    var rc = D.RARITY[it.rarity].col, h = '<div class="itop"><span class="lab">EQUIPPED</span><span class="chip" style="color:' + rc + ";border-color:" + rc + '">' + D.RARITY[it.rarity].name.toUpperCase() + "</span></div>";
    h += '<div class="inm"><b>' + it.name + "</b><span>LV" + it.level + "</span></div>";
    h += '<div class="sc"><span class="lab">SCORE</span><b>' + E.itemPower(it) + '</b></div><div class="stars">' + starsHTML(E.itemStars(it)) + "</div>";
    h += '<div class="bs">BASE STATS</div>';
    var NAMES = { atk: "Attack", def: "Defense", hp: "Health", mp: "Mana", spd: "Speed", crit: "Crit", mag: "Spell Power" };
    for (var k in it.stats) h += '<div class="ln"><span>' + NAMES[k] + "</span><span>+" + Math.round(it.stats[k] * (1 + (D.RARITY[it.rarity].mult - 1) * 0.35)) + (k === "crit" ? "%" : "") + "</span></div>";
    h += '<div class="fl">' + it.flavour + "</div>";
    h += '<div class="ibtns"><button class="btn sec" id="btnUn">UNEQUIP</button></div>';
    box.innerHTML = h;
    $("btnUn").onclick = function () { E.unequip(SV, HM.hid, HM.sel); E.save(SV); refreshHero(); toast(it.name + " returned to the backpack"); };
  }

  function refreshHero() { dress(HM.puppet, HM.hid); drawHero(); }

  /* backpack drawer filtered to the selected slot */
  function openBag(slot) {
    var items = SV.bag.map(function (id) { return D.GEAR_BY_ID[id]; }).filter(function (x) { return x && x.slot === slot; });
    $("bagTitle").textContent = "Backpack \u00B7 " + D.SLOT_LABEL[slot] + " (" + items.length + ")";
    var curId = SV.gear[HM.hid][slot], curP = curId ? E.itemPower(D.GEAR_BY_ID[curId]) : -1;
    var h = "";
    if (!items.length) h = '<div style="grid-column:1/-1;color:#6d6151;text-align:center;padding:18px;font-weight:700">Nothing for this slot yet. Clear a dungeon to find more.</div>';
    items.forEach(function (it) {
      var col = D.RARITY[it.rarity].col;
      h += '<button class="bi' + (E.itemPower(it) > curP ? " better" : "") + '" data-eq="' + it.id + '" style="border-color:' + col + '">' + I.svg(it.id, col, slot) + "<small>" + E.itemPower(it) + "</small></button>";
    });
    $("bagGrid").innerHTML = h; $("bag").classList.add("on");
    Array.prototype.forEach.call(document.querySelectorAll("#bagGrid [data-eq]"), function (b) {
      b.onclick = function () {
        var it = D.GEAR_BY_ID[b.getAttribute("data-eq")];
        E.equip(SV, HM.hid, it.id); E.save(SV); closeBag(); refreshHero(); toast("Equipped " + it.name);
      };
    });
  }
  function closeBag() { $("bag").classList.remove("on"); }

  function openHero(hid) {
    if (!HM.ready) initHeroStage();
    HM.hid = hid || SV.party[0]; HM.sel = "weapon"; closeBag(); show("hero");
    sizeHeroStage(); setHeroModel(HM.hid); drawHero();
    if (!HM.raf) heroLoop();
  }

  /* ========================================================== BATTLE SCENE */
  var BT = { ren: null, scene: null, cam: null, B: null, pup: {}, busy: false, picking: null, clock: new T.Clock(), raf: 0, ready: false, shake: 0 };

  function initBattleStage() {
    var cv = $("gl");
    BT.ren = new T.WebGLRenderer({ canvas: cv, antialias: true });
    BT.ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    BT.ren.shadowMap.enabled = true; BT.ren.shadowMap.type = T.PCFSoftShadowMap;
    BT.ren.outputEncoding = T.sRGBEncoding; BT.ren.toneMapping = T.ACESFilmicToneMapping; BT.ren.toneMappingExposure = 1.2;
    BT.scene = new T.Scene(); BT.scene.background = new T.Color(0x0d0a08); BT.scene.fog = new T.Fog(0x0d0a08, 12, 30);
    BT.cam = new T.PerspectiveCamera(42, 1, 0.1, 80);
    BT.scene.add(new T.HemisphereLight(0xffd9a8, 0x1a1008, 0.75));
    var key = new T.DirectionalLight(0xffd6a0, 1.5); key.position.set(4, 8, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -9; key.shadow.camera.right = 9; key.shadow.camera.top = 9; key.shadow.camera.bottom = -9; BT.scene.add(key);
    BT.key = key;
    buildRoom();
    BT.ready = true; sizeBattle();
  }
  function sizeBattle() {
    if (!BT.ren) return; var w = window.innerWidth, h = window.innerHeight;
    BT.ren.setSize(w, h, false); BT.cam.aspect = w / h; BT.cam.updateProjectionMatrix();
    /* portrait phones need the camera pulled back so both rows fit */
    var portrait = h > w;
    BT.cam.fov = portrait ? 52 : 42;
    BT.camBase = portrait ? new T.Vector3(0, 7.2, 11.2) : new T.Vector3(0, 5.6, 9.6);
    BT.cam.position.copy(BT.camBase); BT.cam.lookAt(0, 0.9, 0);
  }

  function buildRoom() {
    var stone = new T.MeshStandardMaterial({ color: 0x4a3f36, roughness: 0.92, metalness: 0.05 });
    var dark = new T.MeshStandardMaterial({ color: 0x2c241d, roughness: 0.95 });
    var floor = new T.Mesh(new T.PlaneGeometry(26, 20), stone); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; BT.scene.add(floor);
    /* flagstone grid so the floor reads as stone, not a flat slab */
    var tile = new T.MeshStandardMaterial({ color: 0x1b1612, roughness: 1 });
    for (var i = -6; i <= 6; i++) {
      var a = new T.Mesh(new T.BoxGeometry(0.04, 0.01, 20), tile); a.position.set(i * 2, 0.006, 0); BT.scene.add(a);
      var b = new T.Mesh(new T.BoxGeometry(26, 0.01, 0.04), tile); b.position.set(0, 0.006, i * 1.7); BT.scene.add(b);
    }
    var back = new T.Mesh(new T.BoxGeometry(26, 7, 0.8), dark); back.position.set(0, 3.5, -7.5); back.receiveShadow = true; BT.scene.add(back);
    var l = new T.Mesh(new T.BoxGeometry(0.8, 7, 20), dark); l.position.set(-11, 3.5, 0); BT.scene.add(l);
    var r = l.clone(); r.position.x = 11; BT.scene.add(r);
    /* pillars and torches */
    BT.torches = [];
    [-8, -4, 4, 8].forEach(function (x) {
      var pil = new T.Mesh(new T.CylinderGeometry(0.5, 0.6, 7, 10), stone); pil.position.set(x, 3.5, -7); pil.castShadow = true; BT.scene.add(pil);
      var fl = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), new T.MeshBasicMaterial({ color: 0xffa040 })); fl.position.set(x, 3.4, -6.4); BT.scene.add(fl);
      var pl = new T.PointLight(0xff8a30, 1.6, 9); pl.position.set(x, 3.4, -6.2); BT.scene.add(pl); BT.torches.push(pl);
      var br = new T.Mesh(new T.BoxGeometry(0.1, 0.5, 0.1), new T.MeshStandardMaterial({ color: 0x1a1410 })); br.position.set(x, 3.0, -6.4); BT.scene.add(br);
    });
  }

  /* Positions must fit the ACTUAL visible width at that depth. A portrait phone
     has a horizontal field of view of only about 20 degrees, so a fixed spread
     pushed the outer heroes off screen entirely. Measure the frustum instead. */
  var _fPlane = null, _fRay = null, _fOut = null;
  function halfWidthAtZ(z) {
    if (!_fPlane) { _fPlane = new T.Plane(new T.Vector3(0, 0, 1), 0); _fRay = new T.Raycaster(); _fOut = new T.Vector3(); }
    _fPlane.constant = -z;
    function xAt(ndcX) {
      _fRay.setFromCamera(new T.Vector2(ndcX, 0), BT.cam);
      var hit = _fRay.ray.intersectPlane(_fPlane, _fOut);
      return hit ? _fOut.x : 0;
    }
    return Math.min(Math.abs(xAt(-1)), Math.abs(xAt(1)));
  }
  function slotPos(side, i, n) {
    var z = side === "hero" ? 3.4 : -2.4;
    var halfW = halfWidthAtZ(z) * 0.80;
    var step = n > 1 ? Math.min(1.9, (2 * halfW) / (n - 1)) : 0;
    var x = (i - (n - 1) / 2) * step;
    return new T.Vector3(x, 0, z);
  }

  function clearBattleActors() {
    clearTargets();
    Object.keys(BT.pup).forEach(function (k) { BT.scene.remove(BT.pup[k].root); });
    BT.pup = {};
    Array.prototype.forEach.call(document.querySelectorAll(".bars"), function (e) { e.remove(); });
  }

  function spawnActors() {
    clearBattleActors();
    var B = BT.B;
    B.party.forEach(function (f, i) {
      var p = makePuppet(E.heroDef(f.id).model); p.f = f; p.home = slotPos("hero", i, B.party.length); p.root.position.copy(p.home);
      p.root.scale.setScalar(1.45); p.root.rotation.y = Math.PI; BT.scene.add(p.root); dress(p, f.id);
      p.play(f.hammer ? "2H_Melee_Idle" : "Idle"); BT.pup[f.id] = p; mkBars(p, f);
    });
    B.foes.forEach(function (f, i) {
      var p = makePuppet(f.model); p.f = f; p.home = slotPos("foe", i, B.foes.length); p.root.position.copy(p.home);
      p.root.scale.setScalar(1.45 * (f.scale || 1)); p.root.rotation.y = 0; BT.scene.add(p.root);
      p.root.traverse(function (o) { if (o.isMesh && o.material && o.material.color) { o.material.color.lerp(new T.Color(f.tint), 0.55); if (f.boss) { o.material.emissive = new T.Color(0x5a1400); o.material.emissiveIntensity = 0.5; } } });
      p.play("Idle_Combat"); p.root.position.y = 0; BT.pup[f.id] = p; mkBars(p, f);
      p.root.scale.multiplyScalar(0.001); p.spawnT = 0;   /* rise-in animation */
    });
  }

  function mkBars(p, f) {
    var d = document.createElement("div"); d.className = "bars";
    d.innerHTML = '<div class="nm">' + f.name + '</div><div class="bar ' + f.kind + '"><i></i></div>' + (f.kind === "hero" ? '<div class="bar mp"><i></i></div>' : "");
    $("battle").appendChild(d); p.bars = d;
  }
  var V3 = null;
  function placeBars() {
    Object.keys(BT.pup).forEach(function (k) {
      var p = BT.pup[k]; if (!p.bars) return;
      var f = p.f; V3 = V3 || new T.Vector3();
      var top = (f.boss ? 3.9 : 2.7) * (f.kind === "foe" ? 1 : 1);
      V3.set(p.root.position.x, p.root.position.y + top, p.root.position.z).project(BT.cam);
      p.bars.style.left = ((V3.x * 0.5 + 0.5) * window.innerWidth) + "px";
      p.bars.style.top = ((-V3.y * 0.5 + 0.5) * window.innerHeight) + "px";
      p.bars.style.opacity = f.alive ? 1 : 0;
      p.bars.querySelector(".bar:not(.mp) i").style.width = Math.max(0, f.hp / f.maxHp * 100) + "%";
      var mp = p.bars.querySelector(".bar.mp i"); if (mp) mp.style.width = (f.maxMp ? f.mp / f.maxMp * 100 : 0) + "%";
    });
  }
  function screenOf(p, up) {
    V3 = V3 || new T.Vector3(); V3.set(p.root.position.x, p.root.position.y + (up || 1.6), p.root.position.z).project(BT.cam);
    return { x: (V3.x * 0.5 + 0.5) * window.innerWidth, y: (-V3.y * 0.5 + 0.5) * window.innerHeight };
  }
  function floatText(p, text, col) {
    var s = screenOf(p, 2.4), e = document.createElement("div"); e.className = "flt"; e.textContent = text; e.style.color = col || "#fff";
    e.style.left = s.x + "px"; e.style.top = s.y + "px"; $("battle").appendChild(e); setTimeout(function () { e.remove(); }, 1000);
  }
  function banner(t) { var m = $("msg"); m.textContent = t; m.classList.remove("on"); void m.offsetWidth; m.classList.add("on"); }

  function battleLoop() {
    BT.raf = requestAnimationFrame(battleLoop);
    if (!$("battle").classList.contains("on")) return;
    var dt = Math.min(0.05, BT.clock.getDelta()), t = performance.now() / 1000;
    Object.keys(BT.pup).forEach(function (k) {
      var p = BT.pup[k]; p.mixer.update(dt);
      if (p.spawnT != null && p.spawnT < 1) {   /* foes rise out of the floor */
        p.spawnT = Math.min(1, p.spawnT + dt * 2.2); var s = 1.45 * (p.f.scale || 1) * (0.001 + 0.999 * p.spawnT);
        p.root.scale.setScalar(s); p.root.position.y = (1 - p.spawnT) * -1.2;
      }
    });
    if (BT.torches) BT.torches.forEach(function (l, i) { l.intensity = 1.5 + Math.sin(t * 9 + i * 2.1) * 0.25 + Math.sin(t * 23 + i) * 0.1; });
    /* camera shake */
    if (BT.shake > 0) { BT.shake = Math.max(0, BT.shake - dt * 2.4); }
    var sh = BT.shake * 0.28;
    BT.cam.position.set(BT.camBase.x + (Math.random() - 0.5) * sh, BT.camBase.y + (Math.random() - 0.5) * sh, BT.camBase.z);
    BT.cam.lookAt(0, 0.9, 0);
    BT.ren.render(BT.scene, BT.cam); placeBars();
  }

  /* ------------------------------------------------------------- turn flow */
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function lunge(att, tgt) {
    var from = att.root.position.clone(), dir = tgt.root.position.clone().sub(from); dir.y = 0;
    var dist = Math.max(0, dir.length() - 1.7); dir.normalize();
    var to = from.clone().add(dir.multiplyScalar(dist)); return { from: from, to: to };
  }
  /* Timer-driven, not requestAnimationFrame-driven. rAF throttles (background
     tab, headless, low-power phone), and a throttled rAF silently strands the
     awaiting turn forever, which is exactly how combat locked up. A timer keeps
     running and the hard fallback guarantees the promise always settles. */
  function tween(obj, to, ms) {
    return new Promise(function (res) {
      if (!obj || !to) return res();
      var from = obj.position.clone(), t0 = performance.now(), done = false;
      function finish() { if (done) return; done = true; clearInterval(h); res(); }
      var h = setInterval(function () {
        var k = Math.min(1, (performance.now() - t0) / ms);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        obj.position.lerpVectors(from, to, e);
        if (k >= 1) finish();
      }, 16);
      setTimeout(finish, ms + 600);
    });
  }
  function faceTo(p, tgt) { var d = tgt.root.position.clone().sub(p.root.position); p.root.rotation.y = Math.atan2(d.x, d.z); }

  async function playEvents(evs) {
    var B = BT.B, actor = null;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (ev.type === "act") {
        actor = BT.pup[ev.from]; var firstHit = null;
        for (var j = i + 1; j < evs.length; j++) if (evs[j].type === "hit") { firstHit = BT.pup[evs[j].to]; break; }
        banner2(actor, ev.name);
        var dur = actor.play(ev.clip, { once: true, hold: false, speed: 1.25, fade: 0.08 }) || 0.7; BT.trace='T0 played dur='+dur;
        var melee = ev.kind === "dmg" || ev.kind === "aoe";
        var isMage = /Spell/.test(ev.clip);
        if (firstHit && melee && !isMage) {
          faceTo(actor, firstHit); var mv = lunge(actor, firstHit); BT.trace='T1 lunge'; await tween(actor.root, mv.to, 190); BT.trace='T1 ok';
        } else if (firstHit) faceTo(actor, firstHit);
        BT.trace='T2 wait'; await wait(Math.min(300, dur * 1000 * 0.3)); BT.trace='T2 ok';
        if (isMage && firstHit) await bolt(actor, firstHit, ev.skill === "frost" ? 0x7fd0ff : 0xff7a2a);
        /* land all hits that belong to this action */
        var k = i + 1;
        while (k < evs.length && evs[k].type !== "act") { BT.trace='T5 resolve'; await resolveEvent(evs[k]); k++; }
        i = k - 1;
        BT.trace='T4 wait'; await wait(Math.max(110, dur * 1000 * 0.28)); BT.trace='T4 ok';
        if (melee && !isMage && firstHit) { BT.trace = 'T3 return'; await tween(actor.root, actor.home, 170); BT.trace = 'T3 ok'; }
        actor.root.rotation.y = actor.f.kind === "hero" ? Math.PI : 0;
        BT.trace='T6 idle'; idle(actor); BT.trace='T6 ok';
      } else await resolveEvent(ev);
    }
  }
  function banner2(p, name) { if (p && name) floatText(p, name, '#ffe9a8'); }
  function idle(p) { if (!p.f.alive) return; p.play(p.f.kind === "hero" ? (p.f.hammer ? "2H_Melee_Idle" : "Idle") : "Idle_Combat", { fade: 0.15 }); }
  function bolt(a, b, col) {
    return new Promise(function (res) {
      var m = new T.Mesh(new T.SphereGeometry(0.28, 12, 10), new T.MeshBasicMaterial({ color: col })); var l = new T.PointLight(col, 2.2, 5); m.add(l);
      var s = a.root.position.clone(); s.y = 2.0; var e = b.root.position.clone(); e.y = 1.6; m.position.copy(s); BT.scene.add(m);
      var t0 = performance.now(), done = false;
      function fin() { if (done) return; done = true; clearInterval(h); BT.scene.remove(m); res(); }
      var h = setInterval(function () { var k = Math.min(1, (performance.now() - t0) / 340);
        m.position.lerpVectors(s, e, k); m.scale.setScalar(1 + Math.sin(k * 3.14) * 0.6); if (k >= 1) fin(); }, 16);
      setTimeout(fin, 1200);
    });
  }
  async function resolveEvent(ev) {
    var p;
    if (ev.type === "hit") {
      p = BT.pup[ev.to]; floatText(p, (ev.crit ? "CRIT " : "") + ev.dmg, ev.crit ? "#ffd34a" : (p.f.kind === "hero" ? "#ff7a6a" : "#ffffff"));
      BT.shake = ev.crit ? 1.3 : 0.55;
      if (ev.kill) { p.play(Math.random() < 0.5 ? "Death_A" : "Death_B", { once: true, hold: true, fade: 0.05 }); } else p.play(Math.random() < 0.5 ? "Hit_A" : "Hit_B", { once: true, fade: 0.05 });
      /* white flash */
      p.root.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive) { o.userData._e = o.material.emissive.getHex(); o.material.emissive.set(0xffffff); o.material.emissiveIntensity = 0.7; } });
      setTimeout(function () { p.root.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive && o.userData._e != null) { o.material.emissive.set(o.userData._e); o.material.emissiveIntensity = 0.0; } }); if (!ev.kill) idle(p); }, 130);
      await wait(165);
    } else if (ev.type === "heal") { p = BT.pup[ev.to]; floatText(p, "+" + ev.amt, "#7dff8a"); await wait(300); }
    else if (ev.type === "buff") { p = BT.pup[ev.to]; floatText(p, ev.stat === "guard" ? "GUARD" : "+" + ev.stat.toUpperCase(), "#8fd0ff"); await wait(120); }
    else if (ev.type === "nomp") toast("Not enough mana");
  }

  function drawOrder() {
    var B = BT.B, h = "";
    B.turn.forEach(function (f, i) {
      h += '<div class="ob ' + f.kind + (i === B.cur ? " cur" : "") + (f.alive ? "" : " dead") + '" title="' + f.name + '">' + f.name.charAt(0) + "</div>";
    });
    $("order").innerHTML = h;
    $("floorPill").textContent = (B.dungeon.name) + " \u00B7 Floor " + (B.floor + 1) + "/" + B.dungeon.encounters.length;
    $("roundPill").textContent = "Round " + B.round;
  }

  function showCommands() {
    var B = BT.B, a = E.actor(B); drawOrder();
    if (!a || a.kind !== "hero") { $("cmd").style.display = "none"; return; }
    $("cmd").style.display = "block"; $("whoN").textContent = a.name; $("whoS").textContent = a.cls + " \u00B7 HP " + a.hp + "/" + a.maxHp + " \u00B7 MP " + a.mp + "/" + a.maxMp;
    var list = ["attack"].concat(a.skills), h = "";
    list.forEach(function (sid) {
      var sk = sid === "attack" ? { name: "Attack", cost: 0 } : D.SKILLS[sid], dis = a.mp < sk.cost;
      h += '<button class="sk" data-s="' + sid + '"' + (dis ? " disabled" : "") + "><b>" + sk.name + "</b><small>" + (sk.cost ? sk.cost + " MP" : "free") + "</small></button>";
    });
    $("skills").innerHTML = h; $("tHint").classList.remove("on"); BT.picking = null; clearTargets();
    Array.prototype.forEach.call(document.querySelectorAll("#skills [data-s]"), function (b) {
      b.onclick = function () { chooseSkill(b.getAttribute("data-s")); };
    });
  }

  function needsTarget(sid) {
    if (sid === "attack") return "foe"; var sk = D.SKILLS[sid];
    if (sk.kind === "dmg") return "foe"; if (sk.kind === "heal") return "ally"; return null;
  }
  function chooseSkill(sid) {
    if (BT.busy) return; var tt = needsTarget(sid);
    if (!tt) return commit(sid, null);
    var foes = BT.B.foes.filter(function (f) { return f.alive; });
    if (tt === "foe" && foes.length === 1) return commit(sid, foes[0].id);
    BT.picking = { sid: sid, type: tt };
    $("tHint").textContent = tt === "foe" ? "Tap an enemy to target" : "Tap an ally to heal";
    $("tHint").classList.add("on");
    Array.prototype.forEach.call(document.querySelectorAll("#skills .sk"), function (b) { b.style.outline = b.getAttribute("data-s") === sid ? "2px solid var(--gold)" : "none"; });
    showTargets(tt, sid);
  }

  /* Tap targets as real DOM buttons over each valid unit. Raycasting skinned
     meshes silently misses, which stalled the turn forever, so the hit area is
     an actual element sized for a thumb. */
  function clearTargets() { Array.prototype.forEach.call(document.querySelectorAll(".tgt"), function (e) { e.remove(); }); }
  function showTargets(tt, sid) {
    clearTargets();
    var B = BT.B;
    (tt === "foe" ? B.foes : B.party).forEach(function (f) {
      if (!f.alive) return;
      var p = BT.pup[f.id]; if (!p) return;
      var s2 = screenOf(p, 1.3);
      var d = document.createElement("button");
      d.className = "tgt";
      d.style.left = s2.x + "px"; d.style.top = s2.y + "px";
      d.innerHTML = '<span>' + f.name.split(" ").slice(-1)[0] + "</span>";
      d.onclick = function (ev) { ev.stopPropagation(); clearTargets(); $("tHint").classList.remove("on"); BT.picking = null; commit(sid, f.id); };
      $("battle").appendChild(d);
    });
  }

  /* tap a 3D unit to target it */
  var RAY = null;
  function onTap(ev) {
    if (!BT.picking || BT.busy) return; var pt = ev.changedTouches ? ev.changedTouches[0] : ev;
    RAY = RAY || new T.Raycaster(); var m = new T.Vector2((pt.clientX / window.innerWidth) * 2 - 1, -(pt.clientY / window.innerHeight) * 2 + 1);
    RAY.setFromCamera(m, BT.cam); var best = null, bd = 1e9;
    Object.keys(BT.pup).forEach(function (k) {
      var p = BT.pup[k], f = p.f; if (!f.alive) return;
      if (BT.picking.type === "foe" && f.kind !== "foe") return; if (BT.picking.type === "ally" && f.kind !== "hero") return;
      var hits = RAY.intersectObject(p.root, true); if (hits.length && hits[0].distance < bd) { bd = hits[0].distance; best = f; }
    });
    if (best) { var sid = BT.picking.sid; BT.picking = null; commit(sid, best.id); }
  }

  async function commit(sid, tid) {
    if (BT.busy) return; BT.busy = true; $("cmd").style.display = "none";
    var evs = E.act(BT.B, sid, tid);
    if (evs.length === 1 && evs[0].type === "nomp") { toast("Not enough mana"); BT.busy = false; showCommands(); return; }
    await playEvents(evs); await afterAction();
  }

  async function afterAction() {
    var B = BT.B, r = E.advance(B);
    if (r === "floorclear") { banner("FLOOR CLEARED"); await wait(1100); E.nextFloor(B); spawnActors(); drawOrder(); await wait(500); }
    else if (r === "win") { banner("DUNGEON CLEARED"); await wait(1700); BT.busy = false; return toRewards(); }
    else if (r === "lose") { banner("DEFEATED"); await wait(1700); BT.busy = false; return toDefeat(); }
    await runUntilHero();
  }

  async function runUntilHero() {
    var B = BT.B, guard = 0;
    while (!B.over && guard++ < 60) {
      var a = E.actor(B); drawOrder();
      if (!a) break;
      if (a.kind === "hero") { BT.busy = false; return showCommands(); }
      BT.busy = true; $("cmd").style.display = "none"; await wait(350);
      await playEvents(E.aiAct(B));
      var r = E.advance(B);
      if (r === "lose") { banner("DEFEATED"); await wait(1700); BT.busy = false; return toDefeat(); }
      if (r === "win") { banner("DUNGEON CLEARED"); await wait(1700); BT.busy = false; return toRewards(); }
      if (r === "floorclear") { banner("FLOOR CLEARED"); await wait(1100); E.nextFloor(B); spawnActors(); drawOrder(); await wait(500); }
    }
    BT.busy = false; showCommands();
  }

  async function startRun(did) {
    if (!BT.ready) initBattleStage();
    BT.B = E.startBattle(SV, did); show("battle"); sizeBattle(); spawnActors(); BT.busy = true; drawOrder();
    if (!BT.raf) battleLoop();
    banner(BT.B.dungeon.name.toUpperCase()); await wait(1300); await runUntilHero();
  }

  /* ================================================================ REWARDS */
  var RW = null, pickedBuff = null;
  function toRewards() {
    show("reward"); RW = E.makeRewards(SV, BT.B); pickedBuff = null;
    var h = '<h2>DUNGEON CLEARED</h2><div class="rsub">' + BT.B.kills + " ENEMIES DEFEATED \u00B7 " + RW.xp + " XP</div>";
    h += '<div class="rsub">LOOT DROPPED</div><div class="drops">';
    RW.drops.forEach(function (it, i) {
      var col = D.RARITY[it.rarity].col, big = (it.rarity === "epic" || it.rarity === "legendary");
      h += '<div class="drop' + (big ? " big" : "") + '" style="animation-delay:' + (0.15 + i * 0.22) + 's;color:' + col + '"><div class="bi" style="border-color:' + col + '">' + I.svg(it.id, col, it.slot) + '</div><b style="color:' + col + '">' + it.name + '</b><small style="color:var(--mut)">' + D.RARITY[it.rarity].name + "</small></div>";
    });
    h += '</div><div class="rsub">CHOOSE A BUFF FOR YOUR NEXT DELVE</div><div class="buffs" id="buffs">';
    RW.buffChoices.forEach(function (b) {
      h += '<button class="bf" data-b="' + b.id + '"><span class="ic">' + I.buff(b.icon) + "</span><span><b>" + b.name + "</b><small>" + b.desc + "</small></span></button>";
    });
    h += '</div><div class="row" style="margin-top:16px"><button class="btn" id="btnClaim" disabled>CLAIM REWARDS</button></div>';
    $("reward").innerHTML = h;
    Array.prototype.forEach.call(document.querySelectorAll("#buffs .bf"), function (b) {
      b.onclick = function () {
        pickedBuff = b.getAttribute("data-b");
        Array.prototype.forEach.call(document.querySelectorAll("#buffs .bf"), function (x) { x.classList.toggle("pick", x === b); });
        $("btnClaim").disabled = false;
      };
    });
    $("btnClaim").onclick = function () {
      if (!pickedBuff) return;
      E.claimRewards(SV, BT.B, RW, pickedBuff); toast("Loot added to your backpack"); clearBattleActors(); drawTitle(); show("title");
    };
  }
  function toDefeat() {
    show("reward");
    $("reward").innerHTML = '<h2 style="color:#ff8a6a;text-shadow:0 3px 0 #5a1a10">DEFEATED</h2><div class="rsub">THE DUNGEON KEEPS ITS LOOT</div>' +
      '<div style="color:var(--mut);max-width:300px;text-align:center;margin:8px 0 18px">Gear up in Party &amp; Gear, then try again. Better drops come from clearing the Crypt.</div>' +
      '<div class="row"><button class="btn" id="btnAgain">BACK TO MAP</button></div>';
    $("btnAgain").onclick = function () { clearBattleActors(); drawTitle(); show("title"); };
  }

  /* ================================================================== BOOT */
  function wire() {
    $("btnParty").onclick = function () { openHero(SV.party[0]); };
    $("hClose").onclick = function () { closeBag(); drawTitle(); show("title"); };
    $("bagClose").onclick = closeBag;
    $("rotL").onclick = function () { HM.rot -= 0.9; }; $("rotR").onclick = function () { HM.rot += 0.9; };
    $("btnFlee").onclick = function () { if (BT.busy) return; clearBattleActors(); drawTitle(); show("title"); };
    window.addEventListener("resize", function () { sizeBattle(); sizeHeroStage(); });
    document.addEventListener("pointerup", onTap);
    Array.prototype.forEach.call(document.querySelectorAll("[data-soon]"), function (t) { t.onclick = function () { toast("Coming soon"); }; });
  }

  async function boot() {
    if (!T || window.THREE_FAIL) { $("loading").innerHTML = "<div>3D could not start</div><div style='color:#9b8b72;font-size:11px;max-width:260px;text-align:center'>" + (window.THREE_FAIL || "three.js failed to load") + "</div>"; return; }
    var names = ["Barbarian", "Knight", "Mage", "Skeleton_Warrior", "Skeleton_Rogue", "Skeleton_Mage", "Hammer_Double"]; toLoad = names.length;
    try { await Promise.all(names.map(loadModel)); } catch (e) { $("loading").innerHTML = "<div>Model load failed</div><div style='font-size:11px;color:#9b8b72'>" + e + "</div>"; return; }
    window.DHG = { SV: function () { return SV; }, HM: HM, BT: BT, openHero: openHero, startRun: startRun, ready: true };
    wire(); drawTitle(); $("loading").style.display = "none"; show("title");
  }
  boot();
})();
