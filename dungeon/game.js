/* DUNGEON HUNTERS: renderer, hero menu, battle loop, rewards, effects.
   Rules live in engine.js; this file only draws and routes input. */
(function () {
  "use strict";
  var T = window.THREE, D = window.DH, E = window.DHE, I = window.DHI;
  var $ = function (id) { return document.getElementById(id); };
  var SV = E.load();
  var PI = Math.PI, HALF = PI / 2;

  /* ------------------------------------------------------------------ util */
  function toast(t) { var e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(function () { e.classList.remove("on"); }, 1800); }
  function show(id) {
    ["title", "present", "hero", "battle", "reward"].forEach(function (s) { $(s).classList.toggle("on", s === id); });
    $("gl").style.visibility = (id === "battle") ? "visible" : "hidden";
  }
  function starsHTML(n) { var h = ""; for (var i = 0; i < 5; i++) h += '<i class="' + (i < n ? "f" : "") + '">\u2605</i>'; return h; }
  function pct(it) { var p = E.itemPower(it); return Math.max(18, Math.min(99, Math.round(30 + p * 0.55))); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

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
    $("buffbar").textContent = SV.buff ? "ACTIVE BUFF: " + SV.buff.name + " \u00B7 " + SV.buff.desc : "";
    Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function (b) {
      b.onclick = function () { startRun(b.getAttribute("data-go")); };
    });
  }

  /* ============================================================ 3D STAGES */
  var CACHE = {}, LOADER = null, loaded = 0, toLoad = 0;
  function loadModel(name) {
    return new Promise(function (res, rej) {
      if (CACHE[name]) return res(CACHE[name]);
      if (!LOADER) LOADER = new window.GLTFLoader();
      LOADER.load("models/" + name + ".glb", function (g) {
        CACHE[name] = g; loaded++; var b = $("lbar"); if (b) b.style.width = Math.round(loaded / toLoad * 100) + "%"; res(g);
      }, undefined, rej);
    });
  }
  function cloneChar(name) {
    var g = CACHE[name], root = window.SkeletonUtils.clone(g.scene);
    root.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) o.material = o.material.clone(); } });
    return { root: root, clips: g.animations };
  }
  function findClip(clips, want) { for (var i = 0; i < clips.length; i++) if (clips[i].name === want) return clips[i]; return null; }
  function norm(n) { return (n || "").toLowerCase().replace(/[\s\.\_\[\]\:\/]/g, ""); }
  function boneByName(root, names) {
    var found = null, want = names.map(norm);
    root.traverse(function (o) {
      if (found || !o.isBone) return;
      var n = norm(o.name);
      for (var i = 0; i < want.length; i++) if (n === want[i]) { found = o; return; }
    });
    return found;
  }

  function makePuppet(modelName) {
    var c = cloneChar(modelName);
    var p = { root: c.root, clips: c.clips, mixer: new T.AnimationMixer(c.root), cur: null, actions: {} };
    p.play = function (clip, o) {
      o = o || {};
      var cl = findClip(p.clips, clip) || findClip(p.clips, "Idle");
      if (!cl) return 0;
      var a = p.actions[cl.name] || (p.actions[cl.name] = p.mixer.clipAction(cl));
      a.reset(); a.enabled = true; a.setEffectiveWeight(1);
      a.setLoop(o.once ? T.LoopOnce : T.LoopRepeat, o.once ? 1 : Infinity);
      a.clampWhenFinished = !!o.hold;
      a.timeScale = o.speed || 1;
      if (p.cur && p.cur !== a) a.crossFadeFrom(p.cur, o.fade == null ? 0.15 : o.fade, false);
      a.play(); p.cur = a;
      return cl.duration / (o.speed || 1);
    };
    return p;
  }

  /* ------------------------------------------------------------ gear meshes */
  var RCOL = { common: 0x9aa3ab, uncommon: 0x5fc98a, rare: 0x4fa3e3, epic: 0xc35cf0, legendary: 0xf0a93f };
  function mat(c, r, m, e, ei) {
    var o = new T.MeshStandardMaterial({ color: c, roughness: r == null ? 0.5 : r, metalness: m == null ? 0.8 : m });
    if (e) { o.emissive = new T.Color(e); o.emissiveIntensity = ei == null ? 0.9 : ei; }
    return o;
  }
  function box(w, h, d, m) { var o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.castShadow = true; return o; }
  function cyl(rt, rb, h, seg, m) { var o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 10), m); o.castShadow = true; return o; }
  function sph(r, m, seg) { var o = new T.Mesh(new T.SphereGeometry(r, seg || 14, (seg || 14) - 2), m); o.castShadow = true; return o; }

  /* Weapons are built to the CHARACTER's proportions, grip at local origin and
     shaft along +Y, so the hand bone anchors them without guessing offsets. */
  function buildWeapon(it) {
    var g = new T.Group(), rc = RCOL[it.rarity], steel = mat(0xd6dee6, 0.28, 0.95), wood = mat(0x6b4a2c, 0.85, 0.05);
    var trim = mat(rc, 0.3, 0.8, rc, 0.55), id = it.id;
    if (id === "w_hammer" || id === "w_maul") {
      var shaftL = id === "w_maul" ? 1.04 : 0.94;
      var shaft = cyl(0.030, 0.034, shaftL, 8, wood); shaft.position.y = shaftL / 2 - 0.16; g.add(shaft);
      var headW = id === "w_maul" ? 0.40 : 0.34;
      var head = box(headW, 0.19, 0.19, steel); head.position.y = shaftL - 0.14; g.add(head);
      var band = box(headW * 1.06, 0.05, 0.05, trim); band.position.y = shaftL - 0.14; g.add(band);
      var spike = cyl(0.0, 0.045, 0.13, 6, trim); spike.position.y = shaftL - 0.14 + 0.11; g.add(spike);
      var grip = cyl(0.036, 0.036, 0.14, 8, mat(0x2a1f16, 0.9, 0.1)); grip.position.y = -0.10; g.add(grip);
    } else if (id === "w_staff") {
      var s2 = cyl(0.028, 0.032, 1.18, 8, wood); s2.position.y = 0.42; g.add(s2);
      var orb = sph(0.11, mat(0xff8a3a, 0.25, 0.2, 0xff5a1a, 2.2)); orb.position.y = 1.06; g.add(orb);
      var cage = new T.Mesh(new T.TorusGeometry(0.145, 0.02, 8, 16), trim); cage.position.y = 1.06; cage.rotation.x = HALF; g.add(cage);
      var pl = new T.PointLight(0xff7a2a, 1.1, 2.6); pl.position.y = 1.06; g.add(pl);
    } else {
      var bladeL = id === "w_sun" ? 0.86 : 0.72;
      var blade = box(0.055, bladeL, 0.016, id === "w_sun" ? mat(0xffd36a, 0.18, 1, 0xffb020, 0.8) : steel);
      blade.position.y = bladeL / 2 + 0.10; g.add(blade);
      var guard = box(0.24, 0.038, 0.045, trim); guard.position.y = 0.10; g.add(guard);
      var grip2 = cyl(0.026, 0.026, 0.16, 8, mat(0x2a1f16, 0.9, 0.1)); grip2.position.y = 0.01; g.add(grip2);
      var pom = sph(0.036, trim); pom.position.y = -0.08; g.add(pom);
    }
    return g;
  }
  function buildOffhand(it) {
    var g = new T.Group(), rc = RCOL[it.rarity];
    if (it.id === "o_tome") {
      g.add(box(0.24, 0.30, 0.06, mat(0x7a2a18, 0.75, 0.1)));
      var pg = box(0.19, 0.25, 0.065, mat(0xf0e2c0, 0.95, 0)); pg.position.x = 0.012; g.add(pg);
      var gl = new T.Mesh(new T.TorusGeometry(0.075, 0.012, 6, 14), mat(rc, 0.3, 0.7, rc, 1.2)); gl.position.z = 0.035; g.add(gl);
      return g;
    }
    var big = it.id === "o_tower";
    var face = new T.Mesh(new T.CylinderGeometry(0.30, 0.30, 0.055, 6), mat(rc, 0.4, 0.75, rc, 0.25));
    face.rotation.x = HALF; face.scale.set(0.86, 1, big ? 1.22 : 1.05); face.castShadow = true; g.add(face);
    var rim = new T.Mesh(new T.TorusGeometry(0.29, 0.022, 8, 6), mat(0xd9a441, 0.28, 1, 0x6a4a10, 0.4));
    rim.scale.set(0.86, 1, big ? 1.22 : 1.05); rim.position.z = 0.01; g.add(rim);
    var boss = sph(0.075, mat(0xd4a02a, 0.25, 1)); boss.position.z = 0.05; g.add(boss);
    return g;
  }
  /* Armour is real geometry on the bones, not a colour wash, so each slot shows. */
  function buildArmour(slot, it) {
    var rc = RCOL[it.rarity], m = mat(rc, 0.45, 0.7, rc, 0.22), dark = mat(0x2f2a24, 0.8, 0.4);
    var g = new T.Group();
    if (slot === "head") {
      if (it.id === "h_crown") {
        var band = cyl(0.19, 0.20, 0.075, 10, mat(0xd9a441, 0.3, 1, 0x8a5a10, 0.5)); band.position.y = 0.03; g.add(band);
        for (var i = 0; i < 5; i++) { var sp = cyl(0, 0.045, 0.10, 4, m); sp.position.set(Math.cos(i / 5 * 6.283) * 0.15, 0.10, Math.sin(i / 5 * 6.283) * 0.15); g.add(sp); }
      } else if (it.id === "h_hood") {
        var hood = sph(0.215, mat(0x3a2f4a, 0.9, 0.05)); hood.scale.set(1, 0.95, 1.1); hood.position.y = 0.04; g.add(hood);
      } else {
        var dome = sph(0.205, m, 16); dome.scale.set(1, 0.92, 1.05); dome.position.y = 0.045; g.add(dome);
        var brim = new T.Mesh(new T.TorusGeometry(0.195, 0.028, 8, 18), dark); brim.rotation.x = HALF; brim.position.y = -0.03; g.add(brim);
        if (it.id === "h_great") { var cr = box(0.03, 0.10, 0.02, m); cr.position.set(0, 0.20, 0); g.add(cr); }
      }
    } else if (slot === "chest") {
      var plate = box(0.40, 0.34, 0.24, m); plate.position.y = 0.06; g.add(plate);
      var ridge = box(0.06, 0.32, 0.26, dark); ridge.position.set(0, 0.06, 0.005); g.add(ridge);
    } else if (slot === "shoulders") {
      [-1, 1].forEach(function (s) {
        var p = sph(0.115, m, 12); p.scale.set(1.15, 0.85, 1.1); p.position.set(s * 0.11, 0.03, 0); g.add(p);
        if (it.id === "s_mantle") { var f = box(0.13, 0.05, 0.16, mat(0x6b5a3a, 0.95, 0.02)); f.position.set(s * 0.11, 0.10, 0); g.add(f); }
      });
    } else if (slot === "back") {
      var cape = new T.Mesh(new T.PlaneGeometry(0.44, 0.72, 1, 4), new T.MeshStandardMaterial({ color: rc, roughness: 0.85, side: T.DoubleSide }));
      cape.position.set(0, -0.22, -0.13); cape.rotation.x = 0.14; cape.castShadow = true; g.add(cape);
    } else if (slot === "waist") {
      var belt = new T.Mesh(new T.TorusGeometry(0.19, 0.032, 8, 18), mat(0x3a2a18, 0.85, 0.1)); belt.rotation.x = HALF; belt.scale.set(1, 0.82, 1); g.add(belt);
      var buck = box(0.075, 0.075, 0.03, mat(0xd9a441, 0.3, 1, 0x8a5a10, 0.4)); buck.position.z = 0.17; g.add(buck);
    } else if (slot === "legs") {
      [-1, 1].forEach(function (s) {
        var gr = box(0.13, 0.30, 0.14, m); gr.position.set(s * 0.085, -0.14, 0); g.add(gr);
      });
    } else if (slot === "feet") {
      [-1, 1].forEach(function (s) {
        var bt = box(0.12, 0.11, 0.20, m); bt.position.set(s * 0.085, -0.03, 0.03); g.add(bt);
      });
    } else if (slot === "wrists") {
      [-1, 1].forEach(function (s) { var br = cyl(0.065, 0.065, 0.07, 8, m); br.position.set(s * 0.02, 0, 0); g.add(br); });
    } else if (slot === "hands") {
      [-1, 1].forEach(function (s) { var gg = box(0.085, 0.09, 0.09, m); gg.position.set(0, -0.02, 0); g.add(gg); });
    } else if (slot === "neck" || slot === "ring" || slot === "trinket" || slot === "charm") {
      var ch = new T.Mesh(new T.TorusGeometry(0.045, 0.012, 6, 12), m); g.add(ch);
    } else return null;
    return g;
  }

  /* Auto-orient: try rotations and keep whichever makes the piece stand tallest
     in world space. Bone local axes vary between rigs, so this beats guessing. */
  /* The hand bone moves through every animation frame, so a rotation solved once
     at equip time is wrong a moment later (the hammer ended up lying flat).
     Weapons are re-aimed each frame: counter the bone's live world rotation so
     the shaft stays near vertical, with a lean that reads as held. */
  var _bq = new T.Quaternion(), _lean = new T.Quaternion(), _ax = new T.Vector3(1, 0, 0);
  function aimGear(gear) {
    var bone = gear.parent; if (!bone) return;
    bone.updateWorldMatrix(true, false);
    bone.getWorldQuaternion(_bq);
    _lean.setFromAxisAngle(_ax, gear.userData.lean == null ? -0.2 : gear.userData.lean);
    gear.quaternion.copy(_bq.invert().multiply(_lean));
  }
  function autoOrient(gear, bone) {
    bone.add(gear); gear.userData.aim = true;
    aimGear(gear); gear.updateMatrixWorld(true);
  }
  function aimAll(root) {
    root.traverse(function (o) { if (o.userData && o.userData.aim) aimGear(o); });
  }

  function clearGear(root) {
    var kill = [];
    root.traverse(function (o) { if (o.userData && o.userData.gear) kill.push(o); });
    kill.forEach(function (o) { if (o.parent) o.parent.remove(o); });
  }

  function dress(p, heroId) {
    var worn = SV.gear[heroId] || {};
    clearGear(p.root);
    var def = E.heroDef(heroId);

    var hr = boneByName(p.root, ["handslotr", "handr", "handr"]), hl = boneByName(p.root, ["handslotl", "handl"]);
    if (worn.weapon && hr) {
      var w = buildWeapon(D.GEAR_BY_ID[worn.weapon]); w.userData.gear = true; w.userData.gearSlot = 'weapon';
      autoOrient(w, hr);
    }
    if (worn.offhand && hl) {
      var o = buildOffhand(D.GEAR_BY_ID[worn.offhand]); o.userData.gear = true; o.userData.gearSlot = 'offhand';
      o.rotation.set(0, HALF, 0); hl.add(o);
    }
    /* armour slots ride their own bones */
    var MAP = {
      head: ["head"], chest: ["chest", "spine2", "spine"], shoulders: ["chest", "spine2"],
      back: ["chest", "spine2"], waist: ["hips"], legs: ["hips"], feet: ["hips"],
      wrists: ["handr", "handslotr"], hands: ["handr", "handslotr"],
      neck: ["head", "chest"], ring: ["handl", "handslotl"], trinket: ["hips"], charm: ["head", "chest"]
    };
    Object.keys(MAP).forEach(function (slot) {
      var id = worn[slot]; if (!id) return;
      var b = boneByName(p.root, MAP[slot]); if (!b) return;
      var g = buildArmour(slot, D.GEAR_BY_ID[id]); if (!g) return;
      g.userData.gear = true; g.userData.gearSlot = slot;
      var off = { head: [0, 0.16, 0], chest: [0, 0.02, 0], shoulders: [0, 0.30, 0], back: [0, 0.10, 0], waist: [0, 0.02, 0], legs: [0, -0.05, 0], feet: [0, -0.30, 0], wrists: [0, 0, 0], hands: [0, 0, 0], neck: [0, 0.10, 0.05], ring: [0, 0, 0], trinket: [0, 0.10, 0.08], charm: [0, 0.12, 0.06] }[slot] || [0, 0, 0];
      g.position.set(off[0], off[1], off[2]);
      b.add(g);
    });
    /* high rarity still gets a faint emissive so it reads as special */
    var top = 0, tint = null;
    ["chest", "head", "shoulders", "weapon"].forEach(function (sl) {
      if (!worn[sl]) return;
      var it = D.GEAR_BY_ID[worn[sl]], r = D.RARITY_ORDER.indexOf(it.rarity);
      if (r > top) { top = r; tint = RCOL[it.rarity]; }
    });
    if (top >= 3) {
      p.root.traverse(function (o) {
        if (o.isMesh && o.material && o.material.emissive && !(o.userData && o.userData.gear)) {
          o.material.emissive.set(tint); o.material.emissiveIntensity = 0.06 + (top - 3) * 0.05;
        }
      });
    }
  }

  /* ============================================================ HERO MENU */
  var HM = { hid: "barb", sel: "weapon", rot: 0, ren: null, scene: null, cam: null, puppet: null, clock: new T.Clock(), raf: 0, ready: false };

  function initHeroStage() {
    var cv = $("heroCanvas");
    HM.ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
    HM.ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    HM.ren.shadowMap.enabled = true; HM.ren.shadowMap.type = T.PCFSoftShadowMap;
    HM.ren.outputEncoding = T.sRGBEncoding; HM.ren.toneMapping = T.ACESFilmicToneMapping; HM.ren.toneMappingExposure = 1.15;
    HM.scene = new T.Scene();
    HM.cam = new T.PerspectiveCamera(32, 1, 0.1, 50); HM.cam.position.set(0, 1.35, 4.2); HM.cam.lookAt(0, 1.0, 0);
    HM.scene.add(new T.HemisphereLight(0xffe6c2, 0x2a1d10, 1.0));
    var key = new T.DirectionalLight(0xffe2b0, 2.1); key.position.set(2.6, 4.2, 3.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -2; key.shadow.camera.right = 2; key.shadow.camera.top = 3; key.shadow.camera.bottom = -1; HM.scene.add(key);
    var rim = new T.DirectionalLight(0x6aa8ff, 1.0); rim.position.set(-3, 2.5, -2.5); HM.scene.add(rim);
    var ped = new T.Mesh(new T.CylinderGeometry(0.85, 0.95, 0.12, 40), mat(0x2a2118, 0.55, 0.6)); ped.position.y = -0.06; ped.receiveShadow = true; HM.scene.add(ped);
    var ring = new T.Mesh(new T.TorusGeometry(0.9, 0.025, 10, 64), mat(0xd9a441, 0.3, 1, 0x6a4a10, 0.5)); ring.rotation.x = HALF; HM.scene.add(ring);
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
    if (HM.puppet) { HM.puppet.mixer.update(dt); HM.puppet.root.updateMatrixWorld(true); aimAll(HM.puppet.root); }
    HM.group.rotation.y += (HM.rot - HM.group.rotation.y) * 0.12;
    HM.ren.render(HM.scene, HM.cam);
  }
  function setHeroModel(hid) {
    var def = E.heroDef(hid);
    if (HM.puppet) HM.group.remove(HM.puppet.root);
    var p = makePuppet(def.model); HM.puppet = p;
    p.root.scale.setScalar(1.15); HM.group.add(p.root);
    p.play("Idle");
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
    var a = def.attrs, lv = SV.heroes[hid].level;
    $("attA").innerHTML = ln("Strength:", a.str + lv) + ln("Agility:", a.agi + lv) + ln("Stamina:", a.sta + lv) + ln("Intellect:", a.int) + ln("Spirit:", a.spi);
    $("attB").innerHTML = ln("Health:", st.hp) + ln("Attack:", st.atk) + ln("Defense:", st.def) + ln("Speed:", st.spd) + ln("Crit:", st.crit + "%");
    Array.prototype.forEach.call(document.querySelectorAll("#hero [data-slot]"), function (b) {
      b.onclick = function () { HM.sel = b.getAttribute("data-slot"); drawHero(); openBag(HM.sel); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("#heroTabs [data-h]"), function (b) {
      b.onclick = function () { HM.hid = b.getAttribute("data-h"); HM.sel = "weapon"; closeBag(); setHeroModel(HM.hid); drawHero(); };
    });
    drawItemCard();
  }

  function drawItemCard() {
    var hid = HM.hid, slot = HM.sel, id = SV.gear[hid][slot], it = id ? D.GEAR_BY_ID[id] : null, box = $("itemcard");
    if (!it) { box.innerHTML = '<div class="lab" style="text-align:center;padding:14px 0">' + D.SLOT_LABEL[slot].toUpperCase() + " IS EMPTY \u00B7 TAP TO EQUIP</div>"; return; }
    var rc = D.RARITY[it.rarity].col;
    var h = '<div class="itop"><span class="lab">EQUIPPED</span><span class="chip" style="color:' + rc + ";border-color:" + rc + '">' + D.RARITY[it.rarity].name.toUpperCase() + "</span></div>";
    h += '<div class="inm"><b>' + it.name + "</b><span>LV" + it.level + "</span></div>";
    h += '<div class="sc"><span class="lab">SCORE</span><b>' + E.itemPower(it) + '</b></div><div class="stars">' + starsHTML(E.itemStars(it)) + "</div>";
    h += '<div class="bs">BASE STATS</div>';
    var NAMES = { atk: "Attack", def: "Defense", hp: "Health", mp: "Mana", spd: "Speed", crit: "Crit", mag: "Spell Power" };
    for (var k in it.stats) h += '<div class="ln"><span>' + NAMES[k] + "</span><span>+" + Math.round(it.stats[k] * (1 + (D.RARITY[it.rarity].mult - 1) * 0.35)) + (k === "crit" ? "%" : "") + "</span></div>";
    h += '<div class="fl">' + it.flavour + "</div>";
    h += '<div class="ibtns"><button class="btn sec" id="btnUn">UNEQUIP</button></div>';
    box.innerHTML = h;
    $("btnUn").onclick = function () { E.unequip(SV, HM.hid, HM.sel); E.save(SV); dress(HM.puppet, HM.hid); drawHero(); toast(it.name + " returned to the backpack"); };
  }

  function openBag(slot) {
    var items = SV.bag.map(function (id) { return D.GEAR_BY_ID[id]; }).filter(function (x) { return x && x.slot === slot; });
    $("bagTitle").textContent = "Backpack \u00B7 " + D.SLOT_LABEL[slot] + " (" + items.length + ")";
    var curId = SV.gear[HM.hid][slot], curP = curId ? E.itemPower(D.GEAR_BY_ID[curId]) : -1, h = "";
    if (!items.length) h = '<div style="grid-column:1/-1;color:#6d6151;text-align:center;padding:18px;font-weight:700">Nothing for this slot yet. Clear a dungeon to find more.</div>';
    items.forEach(function (it) {
      var col = D.RARITY[it.rarity].col;
      h += '<button class="bi' + (E.itemPower(it) > curP ? " better" : "") + '" data-eq="' + it.id + '" style="border-color:' + col + '">' + I.svg(it.id, col, slot) + "<small>" + E.itemPower(it) + "</small></button>";
    });
    $("bagGrid").innerHTML = h; $("bag").classList.add("on");
    Array.prototype.forEach.call(document.querySelectorAll("#bagGrid [data-eq]"), function (b) {
      b.onclick = function () {
        var it = D.GEAR_BY_ID[b.getAttribute("data-eq")];
        E.equip(SV, HM.hid, it.id); E.save(SV); closeBag(); dress(HM.puppet, HM.hid); drawHero(); toast("Equipped " + it.name);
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
  var BT = { ren: null, scene: null, cam: null, B: null, pup: {}, busy: false, picking: null, clock: new T.Clock(), raf: 0, ready: false, shake: 0, punch: 0, slow: 0, camBase: null, look: null };

  function initBattleStage() {
    var cv = $("gl");
    BT.ren = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    BT.ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    BT.ren.shadowMap.enabled = true; BT.ren.shadowMap.type = T.PCFSoftShadowMap;
    BT.ren.outputEncoding = T.sRGBEncoding; BT.ren.toneMapping = T.ACESFilmicToneMapping; BT.ren.toneMappingExposure = 1.2;
    BT.scene = new T.Scene(); BT.scene.background = new T.Color(0x0d0a08); BT.scene.fog = new T.Fog(0x0d0a08, 16, 40);
    BT.cam = new T.PerspectiveCamera(45, 1, 0.1, 90);
    BT.scene.add(new T.HemisphereLight(0xffd9a8, 0x1a1008, 0.8));
    var key = new T.DirectionalLight(0xffd6a0, 1.6); key.position.set(4, 9, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -11; key.shadow.camera.right = 11; key.shadow.camera.top = 11; key.shadow.camera.bottom = -11; BT.scene.add(key);
    buildRoom();
    FX.init();
    BT.ready = true;
  }

  /* Safe vertical band: the area between the top HUD and the command panel.
     Measured from the DOM so it is right on any phone. */
  function safeBand() {
    var top = 104, bottom = window.innerHeight - 168;
    var o = $("order"); if (o) { var r = o.getBoundingClientRect(); if (r.height) top = r.bottom + 8; }
    var c = $("cmd"); if (c) { var r2 = c.getBoundingClientRect(); if (r2.height && r2.top > 0) bottom = r2.top - 8; }
    if (bottom - top < 180) { top = 104; bottom = window.innerHeight - 168; }
    return { top: top, bottom: bottom };
  }

  /* Fit the squad and the enemies into that band by solving for camera distance
     and look-at height. Iterating against real projections beats hand tuning,
     which is what left heroes off screen on a portrait phone. */
  function frameBattle() {
    if (!BT.cam || !BT.pup) return;
    var units = [];
    Object.keys(BT.pup).forEach(function (k) { var p = BT.pup[k]; if (p && p.f && p.home) units.push(p); });
    if (!units.length) return;

    var band = safeBand(), H = window.innerHeight, W = window.innerWidth;
    var bandH = Math.max(160, band.bottom - band.top), bandFrac = clamp(bandH / H, 0.25, 1);

    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    units.forEach(function (p) {
      if (p.home.x < minX) minX = p.home.x; if (p.home.x > maxX) maxX = p.home.x;
      if (p.home.z < minZ) minZ = p.home.z; if (p.home.z > maxZ) maxZ = p.home.z;
    });
    var C = new T.Vector3((minX + maxX) / 2, 1.05, (minZ + maxZ) / 2);

    /* bounding sphere over every actor's feet and head */
    var R = 1.0;
    units.forEach(function (p) {
      [0.0, 2.1].forEach(function (hy) {
        var d = Math.sqrt(Math.pow(p.home.x - C.x, 2) + Math.pow(hy - C.y, 2) + Math.pow(p.home.z - C.z, 2));
        if (d > R) R = d;
      });
    });

    BT.cam.fov = 45; BT.cam.aspect = W / H; BT.cam.updateProjectionMatrix();
    var vFov = BT.cam.fov * PI / 180;
    var dir = new T.Vector3(0, 0.58, 0.82).normalize();
    var bandH2 = band.bottom - band.top;

    /* Bisect on distance against the ACTUAL projected bounds. Distance is
       monotonic in on-screen size, so this always converges, unlike stepping. */
    function boundsAt(d) {
      BT.cam.position.copy(C).addScaledVector(dir, d);
      BT.cam.lookAt(C); BT.cam.updateMatrixWorld(true);
      var loY = 1e9, hiY = -1e9, loX = 1e9, hiX = -1e9, v = new T.Vector3();
      units.forEach(function (p) {
        [0.0, 2.1].forEach(function (hy) {
          v.set(p.home.x, hy, p.home.z).project(BT.cam);
          var py = (-v.y * 0.5 + 0.5) * H, px = (v.x * 0.5 + 0.5) * W;
          if (py < loY) loY = py; if (py > hiY) hiY = py;
          if (px < loX) loX = px; if (px > hiX) hiX = px;
        });
      });
      return { h: hiY - loY, w: hiX - loX, loY: loY, hiY: hiY };
    }
    var lo = 3.5, hi = 46, dist = hi;
    for (var it = 0; it < 22; it++) {
      var mid = (lo + hi) / 2, bb = boundsAt(mid);
      if (bb.h <= bandH2 * 0.97 && bb.w <= W * 0.94) { dist = mid; hi = mid; } else lo = mid;
    }
    BT.cam.position.copy(C).addScaledVector(dir, dist);
    BT.cam.lookAt(C); BT.cam.updateMatrixWorld(true);

    /* Pan on the MEASURED union bounds, not the world centroid. The camera tilt
       and the arc make those differ, which is what pushed feet under the HUD.
       Moving the camera up by s shifts the image down by s / pxPerWorld. */
    var pxPerWorld = (2 * dist * Math.tan(BT.cam.fov * PI / 360)) / H;
    var bb2 = boundsAt(dist);
    var wantY = (band.top + band.bottom) / 2;
    var s2 = (wantY - (bb2.loY + bb2.hiY) / 2) * pxPerWorld;
    var up = new T.Vector3(0, 1, 0).applyQuaternion(BT.cam.quaternion);
    BT.cam.position.addScaledVector(up, s2);
    C.addScaledVector(up, s2);
    BT.cam.lookAt(C); BT.cam.updateMatrixWorld(true);

    BT.camBase = BT.cam.position.clone();
    BT.look = C.clone();
  }

  function buildRoom() {
    var stone = mat(0x4a3f36, 0.92, 0.05), dark = mat(0x2c241d, 0.95);
    var floor = new T.Mesh(new T.PlaneGeometry(34, 26), stone); floor.rotation.x = -HALF; floor.receiveShadow = true; BT.scene.add(floor);
    var tile = mat(0x1b1612, 1);
    for (var i = -8; i <= 8; i++) {
      var a = new T.Mesh(new T.BoxGeometry(0.04, 0.01, 26), tile); a.position.set(i * 2, 0.006, 0); BT.scene.add(a);
      var b = new T.Mesh(new T.BoxGeometry(34, 0.01, 0.04), tile); b.position.set(0, 0.006, i * 1.8); BT.scene.add(b);
    }
    var back = new T.Mesh(new T.BoxGeometry(34, 8, 0.8), dark); back.position.set(0, 4, -9); back.receiveShadow = true; BT.scene.add(back);
    var l = new T.Mesh(new T.BoxGeometry(0.8, 8, 26), dark); l.position.set(-14, 4, 0); BT.scene.add(l);
    var r = l.clone(); r.position.x = 14; BT.scene.add(r);
    BT.torches = [];
    [-10, -5, 5, 10].forEach(function (x) {
      var pil = cyl(0.5, 0.6, 8, 10, stone); pil.position.set(x, 4, -8.4); pil.castShadow = true; BT.scene.add(pil);
      var fl = sph(0.16, new T.MeshBasicMaterial({ color: 0xffa040 }), 8); fl.position.set(x, 3.9, -7.7); BT.scene.add(fl);
      var pl = new T.PointLight(0xff8a30, 1.7, 11); pl.position.set(x, 3.9, -7.5); BT.scene.add(pl); BT.torches.push(pl);
    });
  }

  /* Positions are laid out relative to the fitted camera so the two rows always
     read as a front line and a back line, whatever the screen shape. */
  function layoutRows() {
    var B = BT.B, band = safeBand(), H = window.innerHeight;
    var halfW = 3.2;
    if (BT.cam) {
      var plane = new T.Plane(new T.Vector3(0, 0, 1), -2.6), rc = new T.Raycaster(), out = new T.Vector3();
      function xAt(n) { rc.setFromCamera(new T.Vector2(n, 0), BT.cam); rc.ray.intersectPlane(plane, out); return out ? out.x : 0; }
      halfW = Math.min(Math.abs(xAt(-1)), Math.abs(xAt(1))) * 0.82;
    }
    function place(list, z, dirSign) {
      var n = list.length, step = n > 1 ? Math.min(1.75, (2 * halfW) / (n - 1)) : 0;
      list.forEach(function (f, i) {
        var off = (i - (n - 1) / 2);
        /* shallow V: the middle unit stands back, the flanks come forward */
        var zOff = Math.abs(off) * 0.42 * dirSign;
        f.home = new T.Vector3(off * step, 0, z + zOff);
      });
    }
    place(B.party, 2.2, 1);
    place(B.foes, -2.2, -1);
  }

  function clearBattleActors() {
    FX.clearTargets();
    Object.keys(BT.pup).forEach(function (k) { BT.scene.remove(BT.pup[k].root); });
    BT.pup = {};
    Array.prototype.forEach.call(document.querySelectorAll(".bars"), function (e) { e.remove(); });
  }

  function spawnActors() {
    clearBattleActors();
    var B = BT.B;
    B.party.forEach(function (f, i) {
      var p = makePuppet(E.heroDef(f.id).model); p.f = f; p.root.scale.setScalar(1.45); p.root.rotation.y = PI;
      BT.scene.add(p.root); dress(p, f.id); p.play("Idle"); BT.pup[f.id] = p; mkBars(p, f);
    });
    B.foes.forEach(function (f, i) {
      var p = makePuppet(f.model); p.f = f; p.root.scale.setScalar(1.45 * (f.scale || 1)); p.root.rotation.y = 0;
      BT.scene.add(p.root);
      p.root.traverse(function (o) {
        if (o.isMesh && o.material && o.material.color) {
          o.material.color.lerp(new T.Color(f.tint), 0.55);
          if (f.boss && o.material.emissive) { o.material.emissive = new T.Color(0x5a1400); o.material.emissiveIntensity = 0.55; }
        }
      });
      p.play("Idle_Combat"); BT.pup[f.id] = p; mkBars(p, f);
      p.root.scale.setScalar(0.001); p.spawnT = 0;
    });
    /* positions first (rough), then fit the camera, then re-space against the
       fitted camera and fit once more. Two passes converge on a tight frame. */
    layoutRows(); syncHome(); frameBattle();
    layoutRows(); syncHome(); frameBattle();
  }

  function syncHome() {
    Object.keys(BT.pup).forEach(function (k) {
      var p = BT.pup[k]; if (!p || !p.f || !p.f.home) return;
      p.home = p.f.home.clone(); p.root.position.copy(p.home);
    });
  }

  function mkBars(p, f) {
    var d = document.createElement("div"); d.className = "bars";
    d.innerHTML = '<div class="nm">' + f.name + '</div><div class="bar ' + f.kind + '"><i></i></div>' + (f.kind === "hero" ? '<div class="bar mp"><i></i></div>' : "");
    $("battle").appendChild(d); p.bars = d;
  }
  var V3 = new T.Vector3();
  function placeBars() {
    Object.keys(BT.pup).forEach(function (k) {
      var p = BT.pup[k]; if (!p.bars) return;
      var f = p.f, top = (f.boss ? 3.4 : 2.6) * (p.root.scale.x / (1.45 * (f.scale || 1)));
      V3.set(p.root.position.x, p.root.position.y + top, p.root.position.z).project(BT.cam);
      p.bars.style.left = ((V3.x * 0.5 + 0.5) * window.innerWidth) + "px";
      p.bars.style.top = ((-V3.y * 0.5 + 0.5) * window.innerHeight) + "px";
      p.bars.style.opacity = f.alive ? 1 : 0;
      p.bars.querySelector(".bar:not(.mp) i").style.width = Math.max(0, f.hp / f.maxHp * 100) + "%";
      var mp = p.bars.querySelector(".bar.mp i"); if (mp) mp.style.width = (f.maxMp ? f.mp / f.maxMp * 100 : 0) + "%";
    });
  }
  function screenOf(p, up) {
    V3.set(p.root.position.x, p.root.position.y + (up || 1.6), p.root.position.z).project(BT.cam);
    return { x: (V3.x * 0.5 + 0.5) * window.innerWidth, y: (-V3.y * 0.5 + 0.5) * window.innerHeight };
  }
  function floatText(p, text, col, big) {
    var s = screenOf(p, 2.3), e = document.createElement("div");
    e.className = "flt" + (big ? " big" : ""); e.textContent = text; e.style.color = col || "#fff";
    e.style.left = s.x + "px"; e.style.top = s.y + "px"; $("battle").appendChild(e);
    setTimeout(function () { e.remove(); }, 1100);
  }
  function banner(t, col) {
    var m = $("msg"); m.textContent = t; m.style.color = col || "var(--gold)";
    m.classList.remove("on"); void m.offsetWidth; m.classList.add("on");
  }

  /* ================================================================ EFFECTS */
  var FX = {
    items: [], group: null,
    init: function () { this.group = new T.Group(); BT.scene.add(this.group); },
    clearTargets: function () { Array.prototype.forEach.call(document.querySelectorAll(".tgt"), function (e) { e.remove(); }); },
    spawned: 0,
    add: function (o) { this.items.push(o); this.group.add(o.mesh); this.spawned++; },
    update: function (dt) {
      for (var i = this.items.length - 1; i >= 0; i--) {
        var o = this.items[i]; o.t += dt;
        var k = o.dur ? Math.min(1, o.t / o.dur) : 1;
        if (o.step) o.step(o, k, dt);
        if (k >= 1) { this.group.remove(o.mesh); if (o.mesh.geometry) o.mesh.geometry.dispose(); this.items.splice(i, 1); }
      }
    },
    reset: function () { while (this.items.length) { var o = this.items.pop(); this.group.remove(o.mesh); } }
  };

  function fxRing(x, z, colour, maxR, dur, y) {
    var m = new T.Mesh(new T.RingGeometry(0.72, 1, 48),
      new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.95, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.rotation.x = -HALF; m.position.set(x, y == null ? 0.06 : y, z);
    FX.add({ mesh: m, t: 0, dur: dur || 0.55, step: function (o, k) { var s = 0.25 + maxR * k; o.mesh.scale.set(s, s, s); o.mesh.material.opacity = 0.95 * (1 - k); } });
  }
  function fxBurst(x, y, z, colour, count, speed, dur, grav) {
    var pos = new Float32Array(count * 3), vel = [];
    for (var i = 0; i < count; i++) {
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      var a = Math.random() * 6.283, e = Math.random() * PI - HALF;
      vel.push(new T.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.75, Math.sin(a) * Math.cos(e)).multiplyScalar(speed * (0.45 + Math.random())));
    }
    var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    var m = new T.Points(geo, new T.PointsMaterial({ color: colour, size: 0.14, transparent: true, opacity: 1, depthWrite: false, blending: T.AdditiveBlending }));
    FX.add({ mesh: m, t: 0, dur: dur || 0.7, step: function (o, k, dt) {
      var arr = o.mesh.geometry.attributes.position.array;
      for (var j = 0; j < count; j++) { vel[j].y -= (grav == null ? 9 : grav) * dt; arr[j * 3] += vel[j].x * dt; arr[j * 3 + 1] += vel[j].y * dt; arr[j * 3 + 2] += vel[j].z * dt; }
      o.mesh.geometry.attributes.position.needsUpdate = true; o.mesh.material.opacity = 1 - k;
    } });
  }
  function fxAura(p, colour, dur, h) {
    var m = new T.Mesh(new T.CylinderGeometry(0.62, 0.72, h || 2.4, 20, 1, true),
      new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.position.set(p.root.position.x, (h || 2.4) / 2, p.root.position.z);
    FX.add({ mesh: m, t: 0, dur: dur || 0.9, step: function (o, k) { o.mesh.material.opacity = 0.42 * (1 - k); o.mesh.scale.set(1 + k * 0.5, 1, 1 + k * 0.5); } });
  }
  function fxSparkle(p, colour, dur) {
    var n = 22, pos = new Float32Array(n * 3), spd = [];
    for (var i = 0; i < n; i++) {
      pos[i * 3] = p.root.position.x + (Math.random() - 0.5) * 0.7;
      pos[i * 3 + 1] = 0.05 + Math.random() * 0.2;
      pos[i * 3 + 2] = p.root.position.z + (Math.random() - 0.5) * 0.7;
      spd.push(0.9 + Math.random() * 1.3);
    }
    var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    var m = new T.Points(geo, new T.PointsMaterial({ color: colour, size: 0.11, transparent: true, opacity: 1, depthWrite: false, blending: T.AdditiveBlending }));
    FX.add({ mesh: m, t: 0, dur: dur || 1.0, step: function (o, k, dt) {
      var arr = o.mesh.geometry.attributes.position.array;
      for (var j = 0; j < n; j++) arr[j * 3 + 1] += spd[j] * dt;
      o.mesh.geometry.attributes.position.needsUpdate = true; o.mesh.material.opacity = 1 - k;
    } });
  }
  function fxSlash(p, colour) {
    var m = new T.Mesh(new T.RingGeometry(0.5, 1.5, 24, 1, 0, PI * 0.85),
      new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.position.set(p.root.position.x, 1.35, p.root.position.z);
    m.rotation.set(-0.25, p.root.rotation.y, 0.4);
    FX.add({ mesh: m, t: 0, dur: 0.32, step: function (o, k) { o.mesh.material.opacity = 0.9 * (1 - k); o.mesh.scale.setScalar(0.8 + k * 0.9); o.mesh.rotation.z += 0.16; } });
  }
  function fxPillar(x, z, colour, dur) {
    var m = new T.Mesh(new T.CylinderGeometry(0.34, 0.5, 7, 14, 1, true),
      new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.position.set(x, 3.5, z);
    FX.add({ mesh: m, t: 0, dur: dur || 0.8, step: function (o, k) { o.mesh.material.opacity = 0.55 * (1 - k); o.mesh.scale.set(1 - k * 0.6, 1, 1 - k * 0.6); } });
  }

  /* Per-skill spectacle. This is what makes two moves stop looking identical. */
  var SPECTACLE = {
    smash:   { colour: 0xffb03a, shake: 1.5, punch: 5, ring: 3.4, ringCol: 0xffa030, burst: 34, pillar: true, slash: false, zoom: true },
    warcry:  { colour: 0xff4a2a, shake: 0.7, punch: 3, aura: 0xff3a1a, burst: 26, ring: 2.2, ringCol: 0xff5a2a },
    whirl:   { colour: 0xffd36a, shake: 1.2, punch: 4, ring: 4.2, ringCol: 0xffd36a, burst: 30, slash: true },
    bash:    { colour: 0x9ad0ff, shake: 1.1, punch: 4, ring: 2.6, ringCol: 0x7fc0ff, burst: 24, slash: true },
    guard:   { colour: 0x7fc0ff, shake: 0.2, punch: 1, aura: 0x5aa0ff, burst: 16, ring: 1.9, ringCol: 0x5aa0ff },
    rally:   { colour: 0xffd36a, shake: 0.4, punch: 2, aura: 0xffcf4a, burst: 24, sparkle: 0xffe9a8 },
    firebolt:{ colour: 0xff6a2a, shake: 1.2, punch: 5, burst: 40, ring: 2.6, ringCol: 0xff5a1a, fireball: true },
    frost:   { colour: 0x7fd0ff, shake: 1.3, punch: 5, ring: 5.0, ringCol: 0x7fd0ff, burst: 46, pillar: true },
    heal:    { colour: 0x7dff8a, shake: 0.1, punch: 1, aura: 0x5aff8a, sparkle: 0x9dffb0, burst: 26 },
    attack:  { colour: 0xffffff, shake: 0.6, punch: 2, burst: 14, slash: true },
    sweep:   { colour: 0xff8a5a, shake: 1.0, punch: 3, ring: 3.0, ringCol: 0xff7a4a, burst: 26, slash: true }
  };

  function battleLoop() {
    BT.raf = requestAnimationFrame(battleLoop);
    if (!$("battle").classList.contains("on")) return;
    var dt = Math.min(0.05, BT.clock.getDelta()), t = performance.now() / 1000;
    var ts = BT.slow > 0 ? 0.35 : 1;
    if (BT.slow > 0) BT.slow = Math.max(0, BT.slow - dt);
    Object.keys(BT.pup).forEach(function (k) {
      var p = BT.pup[k]; p.mixer.update(dt * ts); p.root.updateMatrixWorld(true); aimAll(p.root);
      if (p.spawnT != null && p.spawnT < 1) {
        p.spawnT = Math.min(1, p.spawnT + dt * 2.2);
        var s = 1.45 * (p.f.scale || 1) * (0.001 + 0.999 * p.spawnT);
        p.root.scale.setScalar(s); p.root.position.y = (1 - p.spawnT) * -1.2;
      }
    });
    if (BT.torches) BT.torches.forEach(function (l, i) { l.intensity = 1.6 + Math.sin(t * 9 + i * 2.1) * 0.25 + Math.sin(t * 23 + i) * 0.1; });
    FX.update(dt);
    if (BT.punch > 0) BT.punch = Math.max(0, BT.punch - dt * 34);
    BT.cam.fov = 45 - BT.punch;
    BT.cam.updateProjectionMatrix();
    if (BT.shake > 0) BT.shake = Math.max(0, BT.shake - dt * 2.2);
    var sh = BT.shake * 0.3, base = BT.camBase || new T.Vector3(0, 6, 9);
    BT.cam.position.set(base.x + (Math.random() - 0.5) * sh, base.y + (Math.random() - 0.5) * sh, base.z + (Math.random() - 0.5) * sh * 0.5);
    if (BT.look) BT.cam.lookAt(BT.look);
    BT.ren.render(BT.scene, BT.cam); placeBars();
  }

  /* ------------------------------------------------------------- turn flow */
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function lunge(att, tgt) {
    var from = att.root.position.clone(), dir = tgt.root.position.clone().sub(from); dir.y = 0;
    var dist = Math.max(0, dir.length() - 1.9); dir.normalize();
    return from.clone().add(dir.multiplyScalar(dist));
  }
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
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (ev.type !== "act") { await resolveEvent(ev); continue; }
      var actor = BT.pup[ev.from]; if (!actor) continue;
      var firstHit = null;
      for (var j = i + 1; j < evs.length; j++) if (evs[j].type === "hit") { firstHit = BT.pup[evs[j].to]; break; }
      var sp = SPECTACLE[ev.skill] || SPECTACLE.attack;
      var isMagic = /Spellcast|Spellcasting|Throw/.test(ev.clip);
      var isMelee = !isMagic;

      banner(ev.name, "#" + sp.colour.toString(16).padStart(6, "0"));
      if (sp.punch) BT.punch = Math.max(BT.punch, sp.punch);
      if (sp.aura) fxAura(actor, sp.aura, 0.9);
      if (sp.sparkle) fxSparkle(actor, sp.sparkle, 1.1);

      var dur = actor.play(ev.clip, { once: true, speed: 1.15, fade: 0.08 }) || 0.8;
      BT.lastClip = ev.clip; BT.lastSkill = ev.skill;
      BT.clipLog = BT.clipLog || []; BT.clipLog.push({ id: ev.from, skill: ev.skill, clip: ev.clip });
      if (firstHit) faceTo(actor, firstHit);

      if (firstHit && isMelee && ev.kind !== "buff" && ev.kind !== "guard") {
        var to = lunge(actor, firstHit);
        await tween(actor.root, to, 200);
      } else if (firstHit && isMagic) {
        await wait(120);
        await bolt(actor, firstHit, sp.colour, !!sp.fireball);
      }
      await wait(Math.min(300, dur * 1000 * 0.28));

      var k = i + 1;
      while (k < evs.length && evs[k].type !== "act") { await resolveEvent(evs[k], sp); k++; }
      i = k - 1;

      if (firstHit && isMelee) {
        fxSlash(firstHit, sp.colour);
        fxBurst(firstHit.root.position.x, 1.2, firstHit.root.position.z, sp.colour, sp.burst || 20, 4.2, 0.7);
        if (sp.ring) fxRing(firstHit.root.position.x, firstHit.root.position.z, sp.ringCol || sp.colour, sp.ring, 0.6);
        if (sp.pillar) fxPillar(firstHit.root.position.x, firstHit.root.position.z, sp.colour, 0.75);
      }
      await wait(Math.max(120, dur * 1000 * 0.24));
      if (firstHit && isMelee) await tween(actor.root, actor.home, 170);
      actor.root.rotation.y = actor.f.kind === "hero" ? PI : 0;
      idle(actor);
    }
  }
  function idle(p) {
    if (!p || !p.f || !p.f.alive) return;
    p.play(p.f.kind === "hero" ? "Idle" : "Idle_Combat", { fade: 0.18 });
  }
  function bolt(a, b, colour, fireball) {
    return new Promise(function (res) {
      var m = new T.Mesh(new T.SphereGeometry(fireball ? 0.34 : 0.24, 14, 12),
        new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.95 }));
      var light = new T.PointLight(colour, 3.0, 7); m.add(light);
      var s = a.root.position.clone(); s.y = 1.9;
      var e = b.root.position.clone(); e.y = 1.3;
      m.position.copy(s); FX.group.add(m);
      var t0 = performance.now(), done = false;
      function fin() { if (done) return; done = true; clearInterval(h); FX.group.remove(m); fxBurst(e.x, e.y, e.z, colour, 30, 4.5, 0.6); res(); }
      var h = setInterval(function () {
        var k = Math.min(1, (performance.now() - t0) / 330);
        m.position.lerpVectors(s, e, k); m.scale.setScalar(1 + Math.sin(k * PI) * 0.7);
        if (k >= 1) fin();
      }, 16);
      setTimeout(fin, 1100);
    });
  }
  async function resolveEvent(ev, sp) {
    var p;
    if (ev.type === "hit") {
      p = BT.pup[ev.to]; if (!p) return;
      var col = ev.crit ? "#ffd34a" : (p.f.kind === "hero" ? "#ff7a6a" : "#ffffff");
      floatText(p, (ev.crit ? "CRIT " : "") + ev.dmg, col, ev.crit);
      BT.shake = Math.max(BT.shake, ev.crit ? 1.5 : 0.6);
      if (ev.kill) {
        BT.slow = 0.5;
        fxRing(p.root.position.x, p.root.position.z, 0xff4a2a, 3.2, 0.8);
        p.play(Math.random() < 0.5 ? "Death_A" : "Death_B", { once: true, hold: true, fade: 0.05 });
      } else {
        p.play(Math.random() < 0.5 ? "Hit_A" : "Hit_B", { once: true, fade: 0.05 });
        p.root.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive) { o.userData._e = o.material.emissive.getHex(); o.material.emissive.set(0xffffff); o.material.emissiveIntensity = 0.8; } });
        setTimeout(function () { p.root.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive && o.userData._e != null) { o.material.emissive.set(o.userData._e); o.material.emissiveIntensity = 0; } }); idle(p); }, 130);
      }
      await wait(200);
    } else if (ev.type === "heal") {
      p = BT.pup[ev.to]; if (!p) return;
      floatText(p, "+" + ev.amt, "#7dff8a", true);
      fxSparkle(p, 0x9dffb0, 1.2); fxRing(p.root.position.x, p.root.position.z, 0x5aff8a, 2.0, 0.7);
      await wait(280);
    } else if (ev.type === "buff") {
      p = BT.pup[ev.to]; if (!p) return;
      floatText(p, ev.stat === "guard" ? "GUARD" : "+" + ev.stat.toUpperCase(), "#8fd0ff");
      fxRing(p.root.position.x, p.root.position.z, 0x8fd0ff, 2.2, 0.6);
      await wait(140);
    } else if (ev.type === "nomp") toast("Not enough mana");
  }

  function drawOrder() {
    var B = BT.B, h = "";
    B.turn.forEach(function (f, i) { h += '<div class="ob ' + f.kind + (i === B.cur ? " cur" : "") + (f.alive ? "" : " dead") + '" title="' + f.name + '">' + f.name.charAt(0) + "</div>"; });
    $("order").innerHTML = h;
    $("floorPill").textContent = B.dungeon.name + " \u00B7 Floor " + (B.floor + 1) + "/" + B.dungeon.encounters.length;
    $("roundPill").textContent = "Round " + B.round;
  }

  function showCommands() {
    var B = BT.B, a = E.actor(B); drawOrder();
    if (!a || a.kind !== "hero") { $("cmd").style.display = "none"; return; }
    $("cmd").style.display = "block";
    $("whoN").textContent = a.name;
    $("whoS").textContent = a.cls + " \u00B7 HP " + a.hp + "/" + a.maxHp + " \u00B7 MP " + a.mp + "/" + a.maxMp;
    var list = ["attack"].concat(a.skills), h = "";
    list.forEach(function (sid) {
      var sk = sid === "attack" ? { name: "Attack", cost: 0 } : D.SKILLS[sid], dis = a.mp < sk.cost;
      h += '<button class="sk" data-s="' + sid + '"' + (dis ? " disabled" : "") + "><b>" + sk.name + "</b><small>" + (sk.cost ? sk.cost + " MP" : "free") + "</small></button>";
    });
    $("skills").innerHTML = h; $("tHint").classList.remove("on"); BT.picking = null; FX.clearTargets();
    Array.prototype.forEach.call(document.querySelectorAll("#skills [data-s]"), function (b) { b.onclick = function () { chooseSkill(b.getAttribute("data-s")); }; });
    frameBattle();
  }

  function needsTarget(sid) {
    if (sid === "attack") return "foe";
    var sk = D.SKILLS[sid];
    if (sk.kind === "dmg" || sk.kind === "aoe") return "foe";
    if (sk.kind === "heal") return "ally";
    return null;
  }
  function chooseSkill(sid) {
    if (BT.busy) return;
    var tt = needsTarget(sid);
    if (!tt) return commit(sid, null);
    var foes = BT.B.foes.filter(function (f) { return f.alive; });
    if (tt === "foe" && foes.length === 1) return commit(sid, foes[0].id);
    BT.picking = { sid: sid, type: tt };
    $("tHint").textContent = tt === "foe" ? "Tap an enemy to target" : "Tap an ally to heal";
    $("tHint").classList.add("on");
    Array.prototype.forEach.call(document.querySelectorAll("#skills .sk"), function (b) { b.style.outline = b.getAttribute("data-s") === sid ? "2px solid var(--gold)" : "none"; });
    showTargets(tt, sid);
  }
  function showTargets(tt, sid) {
    FX.clearTargets();
    var B = BT.B;
    (tt === "foe" ? B.foes : B.party).forEach(function (f) {
      if (!f.alive) return;
      var p = BT.pup[f.id]; if (!p) return;
      var s2 = screenOf(p, 1.3);
      var d = document.createElement("button");
      d.className = "tgt"; d.style.left = s2.x + "px"; d.style.top = s2.y + "px";
      d.innerHTML = "<span>" + f.name.split(" ").slice(-1)[0] + "</span>";
      d.onclick = function (ev) { ev.stopPropagation(); FX.clearTargets(); $("tHint").classList.remove("on"); BT.picking = null; commit(sid, f.id); };
      $("battle").appendChild(d);
    });
  }
  var RAY = null;
  function onTap(ev) {
    if (!BT.picking || BT.busy) return;
    var pt = ev.changedTouches ? ev.changedTouches[0] : ev;
    RAY = RAY || new T.Raycaster();
    RAY.setFromCamera(new T.Vector2((pt.clientX / window.innerWidth) * 2 - 1, -(pt.clientY / window.innerHeight) * 2 + 1), BT.cam);
    var best = null, bd = 1e9;
    Object.keys(BT.pup).forEach(function (k) {
      var p = BT.pup[k], f = p.f; if (!f.alive) return;
      if (BT.picking.type === "foe" && f.kind !== "foe") return;
      if (BT.picking.type === "ally" && f.kind !== "hero") return;
      var hits = RAY.intersectObject(p.root, true);
      if (hits.length && hits[0].distance < bd) { bd = hits[0].distance; best = f; }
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
    if (r === "floorclear") { banner("FLOOR CLEARED"); fxRing(0, 0, 0xffe9a8, 9, 1.0); await wait(1100); E.nextFloor(B); spawnActors(); drawOrder(); await wait(500); }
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
      BT.busy = true; $("cmd").style.display = "none"; await wait(320);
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
    BT.B = E.startBattle(SV, did);
    show("battle"); spawnActors(); BT.busy = true; drawOrder();
    if (!BT.raf) battleLoop();
    banner(BT.B.dungeon.name.toUpperCase()); await wait(1200); await runUntilHero();
  }


  /* ============================================================ PRESENTATION */
  /* Tall hero cards after the Kingshot reference: a big close-up on top, a
     vertical name plate with grade and stars, a small full-body figure below,
     and a coloured border per hero. ONE shared renderer draws every viewport
     into its own 2D canvas, because several WebGL contexts exhaust a phone. */
  var PR = { ren: null, scene: null, cams: {}, raf: 0, ready: false, sel: null, clock: new T.Clock(), cards: {}, shot: 0 };

  var HERO_ART = {
    barb:   { c1: "#e0873a", c2: "#7a3a14", grade: "SSS", stars: 5, bust: { y: 1.62, d: 2.0, fov: 30 } },
    knight: { c1: "#4f8cff", c2: "#1b3a78", grade: "SSS", stars: 5, bust: { y: 1.58, d: 2.0, fov: 30 } },
    mage:   { c1: "#b266ff", c2: "#4a1f7a", grade: "SSS", stars: 5, bust: { y: 1.55, d: 1.9, fov: 30 } }
  };

  function initPresent() {
    if (PR.ready) return;
    PR.ren = new T.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    PR.ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    PR.ren.shadowMap.enabled = true; PR.ren.shadowMap.type = T.PCFSoftShadowMap;
    PR.ren.outputEncoding = T.sRGBEncoding; PR.ren.toneMapping = T.ACESFilmicToneMapping; PR.ren.toneMappingExposure = 1.2;
    PR.scene = new T.Scene();
    PR.scene.add(new T.HemisphereLight(0xfff0d8, 0x2a1d10, 1.15));
    var key = new T.DirectionalLight(0xffe2b0, 2.4); key.position.set(2.4, 4.2, 3.4); PR.scene.add(key);
    var rim = new T.DirectionalLight(0x8ab4ff, 1.3); rim.position.set(-3, 2.4, -2.4); PR.scene.add(rim);
    var fill = new T.DirectionalLight(0xffc890, 0.7); fill.position.set(-2, 1.2, 3); PR.scene.add(fill);
    PR.ready = true;
  }

  function buildCard(hid, idx) {
    var def = E.heroDef(hid), art = HERO_ART[hid] || HERO_ART.barb, lv = SV.heroes[hid].level;
    var st = E.compute(SV, hid, true);
    var card = document.createElement("button");
    card.className = "pc"; card.setAttribute("data-h", hid);
    card.style.setProperty("--hc", art.c1); card.style.setProperty("--hc2", art.c2);
    var stars = ""; for (var i = 0; i < art.stars; i++) stars += "<i>\u2605</i>";
    card.innerHTML =
      '<div class="big"><canvas data-k="big"></canvas><span class="role">' + def.role.toUpperCase() + '</span></div>' +
      '<div class="bar"><div class="stars">' + stars + '</div></div>' +
      '<div class="nm"><span>' + def.name + '</span></div>' +
      '<div class="grade">' + art.grade + '</div>' +
      '<div class="foot"><canvas data-k="foot"></canvas><span class="lv">LV ' + lv + '</span></div>';
    return card;
  }

  function sizeCanvasTo(cv) {
    var r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return { w: w, h: h };
  }

  function mountPresent() {
    initPresent();
    var host = $("pCards"); host.innerHTML = ""; PR.cards = {};
    /* tear down any previous figures */
    Object.keys(PR.figs || {}).forEach(function (k) { PR.scene.remove(PR.figs[k].root); });
    PR.figs = {};
    SV.party.forEach(function (hid, i) {
      var card = buildCard(hid, i); host.appendChild(card);
      var def = E.heroDef(hid);
      var p = makePuppet(def.model); p.root.scale.setScalar(1.0);
      PR.scene.add(p.root); dress(p, hid);
      p.play("Idle"); p.mixer.update(0.01 + i * 0.4);   /* de-sync the idles */
      p.hid = hid; PR.figs[hid] = p;
      PR.cards[hid] = { el: card, big: card.querySelector('[data-k="big"]'), foot: card.querySelector('[data-k="foot"]') };
      card.onclick = function () { selectPresent(hid); };
    });
    selectPresent(PR.sel && SV.party.indexOf(PR.sel) >= 0 ? PR.sel : SV.party[0]);
  }

  function selectPresent(hid) {
    PR.sel = hid;
    Object.keys(PR.cards).forEach(function (k) { PR.cards[k].el.classList.toggle("on", k === hid); });
    var def = E.heroDef(hid), st = E.compute(SV, hid, true), lv = SV.heroes[hid].level;
    $("pDetail").innerHTML =
      "<b>" + def.name + " \u00B7 Level " + lv + " " + def.cls + "</b><small>" + def.blurb + "</small>" +
      '<div class="pstats"><span>HP ' + st.hp + "</span><span>ATK " + st.atk + "</span><span>DEF " + st.def + "</span><span>SPD " + st.spd + "</span><span>CRIT " + st.crit + "%</span><span>SCORE " + st.score + "</span></div>";
    /* the selected hero throws a pose so the roster feels alive */
    var p = PR.figs[hid];
    if (p) { var d = p.play("Cheer", { once: true, fade: 0.1 }); setTimeout(function () { if (PR.figs[hid]) PR.figs[hid].play("Idle", { fade: 0.25 }); }, Math.max(400, d * 1000)); }
  }

  /* Draw one figure into one canvas through the shared renderer. */
  var _pc = null, _hp = new T.Vector3(), _fp = new T.Vector3();
  function boneWorld(root, names, out) {
    var b = boneByName(root, names); if (!b) return false;
    b.updateWorldMatrix(true, false); b.getWorldPosition(out); return true;
  }
  /* Draw one figure into one canvas through the shared renderer. The camera is
     aimed from the figure's real HEAD BONE and hip bone, not its bounding box:
     a skinned model's bbox is wrong in bind pose, which framed the chest. */
  function drawFigure(p, cv, mode, t) {
    var sz = sizeCanvasTo(cv); if (sz.w < 4) return;
    PR.ren.setSize(sz.w, sz.h, false);
    PR.ren.setClearColor(0x000000, 0);
    PR.ren.setClearAlpha(0);
    PR.scene.background = null;
    Object.keys(PR.figs).forEach(function (k) { PR.figs[k].root.visible = (PR.figs[k] === p); });
    if (!_pc) _pc = new T.PerspectiveCamera(30, 1, 0.05, 40);
    _pc.aspect = sz.w / sz.h;
    p.root.position.set(0, 0, 0);
    p.root.updateMatrixWorld(true);
    var haveHead = boneWorld(p.root, ["head"], _hp);
    var haveHip = boneWorld(p.root, ["hips"], _fp);
    var headY = haveHead ? _hp.y : 1.9, hipY = haveHip ? _fp.y : 0.9;
    var top = headY + 0.32;                 /* crown of the head */
    if (mode === "big") {
      p.root.rotation.y = 0.30 + Math.sin(t * 0.6) * 0.08;
      /* frame from just above the crown down to the chest: a real portrait */
      var chestY = headY - 0.62, span = top - chestY, cy = (top + chestY) / 2;
      _pc.fov = 26; _pc.updateProjectionMatrix();
      var dist = (span / 2) / Math.tan(_pc.fov * PI / 360);
      var needW = 0.95;
      var distW = (needW / 2) / (Math.tan(_pc.fov * PI / 360) * _pc.aspect);
      dist = Math.max(dist, distW) * 1.06;
      _pc.position.set(0.10, cy + 0.04, dist); _pc.lookAt(0, cy, 0);
    } else {
      p.root.rotation.y = -0.42 + Math.sin(t * 0.8) * 0.16;
      _pc.fov = 30; _pc.updateProjectionMatrix();
      var full = top + 0.1, cy2 = full / 2;
      var d2 = (full / 2) / Math.tan(_pc.fov * PI / 360);
      var d2w = (1.2 / 2) / (Math.tan(_pc.fov * PI / 360) * _pc.aspect);
      d2 = Math.max(d2, d2w) * 1.08;
      _pc.position.set(0, cy2 + 0.1, d2); _pc.lookAt(0, cy2, 0);
    }
    PR.ren.clear(true, true, true);
    PR.ren.render(PR.scene, _pc);
    var ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(PR.ren.domElement, 0, 0, cv.width, cv.height);
  }

  function presentLoop() {
    PR.raf = requestAnimationFrame(presentLoop);
    if (!$("present").classList.contains("on") || !PR.ready) return;
    var dt = Math.min(0.05, PR.clock.getDelta()), t = performance.now() / 1000;
    Object.keys(PR.figs).forEach(function (k) { var p = PR.figs[k]; p.mixer.update(dt); p.root.updateMatrixWorld(true); aimAll(p.root); });
    Object.keys(PR.cards).forEach(function (k) {
      var p = PR.figs[k], c = PR.cards[k]; if (!p) return;
      drawFigure(p, c.big, "big", t); drawFigure(p, c.foot, "foot", t);
    });
    PR.shot++;
  }

  function openPresent() {
    if (!PR.ready) initPresent();
    show("present"); mountPresent();
    if (!PR.raf) presentLoop();
  }

  /* ================================================================ REWARDS */
  var RW = null, pickedBuff = null;
  function toRewards() {
    FX.reset(); show("reward"); RW = E.makeRewards(SV, BT.B); pickedBuff = null;
    var h = '<h2>DUNGEON CLEARED</h2><div class="rsub">' + BT.B.kills + " ENEMIES DEFEATED \u00B7 " + RW.xp + " XP</div>";
    h += '<div class="rsub">LOOT DROPPED</div><div class="drops">';
    RW.drops.forEach(function (it, i) {
      var col = D.RARITY[it.rarity].col, big = (it.rarity === "epic" || it.rarity === "legendary");
      h += '<div class="drop' + (big ? " big" : "") + '" style="animation-delay:' + (0.15 + i * 0.22) + 's;color:' + col + '"><div class="bi" style="border-color:' + col + '">' + I.svg(it.id, col, it.slot) + '</div><b style="color:' + col + '">' + it.name + '</b><small style="color:var(--mut)">' + D.RARITY[it.rarity].name + "</small></div>";
    });
    h += '</div><div class="rsub">CHOOSE A BUFF FOR YOUR NEXT DELVE</div><div class="buffs" id="buffs">';
    RW.buffChoices.forEach(function (b) { h += '<button class="bf" data-b="' + b.id + '"><span class="ic">' + I.buff(b.icon) + "</span><span><b>" + b.name + "</b><small>" + b.desc + "</small></span></button>"; });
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
      E.claimRewards(SV, BT.B, RW, pickedBuff); toast("Loot added to your backpack");
      clearBattleActors(); drawTitle(); show("title");
    };
  }
  function toDefeat() {
    FX.reset(); show("reward");
    $("reward").innerHTML = '<h2 style="color:#ff8a6a;text-shadow:0 3px 0 #5a1a10">DEFEATED</h2><div class="rsub">THE DUNGEON KEEPS ITS LOOT</div>' +
      '<div style="color:var(--mut);max-width:300px;text-align:center;margin:8px 0 18px">Gear up in Party &amp; Gear, then try again. Better drops come from clearing the Crypt.</div>' +
      '<div class="row"><button class="btn" id="btnAgain">BACK TO MAP</button></div>';
    $("btnAgain").onclick = function () { clearBattleActors(); drawTitle(); show("title"); };
  }

  /* ================================================================== BOOT */
  function wire() {
    $("btnParty").onclick = function () { openHero(SV.party[0]); };
    $("btnPresent").onclick = openPresent;
    $("pClose").onclick = function () { drawTitle(); show("title"); };
    $("pGear").onclick = function () { openHero(PR.sel || SV.party[0]); };
    $("pDelve").onclick = function () { drawTitle(); show("title"); };
    $("hClose").onclick = function () { closeBag(); drawTitle(); show("title"); };
    $("bagClose").onclick = closeBag;
    $("rotL").onclick = function () { HM.rot -= 0.9; };
    $("rotR").onclick = function () { HM.rot += 0.9; };
    $("btnFlee").onclick = function () { if (BT.busy) return; clearBattleActors(); drawTitle(); show("title"); };
    window.addEventListener("resize", function () { if (BT.ready) { sizeBattle(); frameBattle(); } sizeHeroStage(); });
    window.addEventListener("orientationchange", function () { setTimeout(function () { if (BT.ready) { sizeBattle(); frameBattle(); } sizeHeroStage(); }, 260); });
    document.addEventListener("pointerup", onTap);
    Array.prototype.forEach.call(document.querySelectorAll("[data-soon]"), function (t) { t.onclick = function () { toast("Coming soon"); }; });
  }
  function sizeBattle() {
    if (!BT.ren) return;
    var w = window.innerWidth, h = window.innerHeight;
    BT.ren.setSize(w, h, false); BT.cam.aspect = w / h; BT.cam.updateProjectionMatrix();
  }

  async function boot() {
    if (!T || window.THREE_FAIL) { $("loading").innerHTML = "<div>3D could not start</div>"; return; }
    var names = ["Barbarian", "Knight", "Mage", "Skeleton_Warrior", "Skeleton_Rogue", "Skeleton_Mage"]; toLoad = names.length;
    try { await Promise.all(names.map(loadModel)); } catch (e) { $("loading").innerHTML = "<div>Model load failed</div><div style='font-size:11px;color:#9b8b72'>" + e + "</div>"; return; }
    window.DHG = { SV: function () { return SV; }, HM: HM, BT: BT, FX: FX, PR: PR, commit: commit, openPresent: openPresent, frameBattle: frameBattle, safeBand: safeBand, openHero: openHero, startRun: startRun, ready: true };
    wire(); drawTitle(); $("loading").style.display = "none"; show("title");
  }
  boot();
})();
