/* ============================================================================
   cf-sheet.js — paused live-character sheet for Castle Forger.
   Shows the unit's real rigged model idling on a pedestal with six gear slots
   down both sides. Tapping a slot opens a picker; equipping puts the item on
   the actual bone, so it swings with the animation instead of floating.

   Classic script. Needs window.THREE, window.GLTFLoader and window.CFGear.
   ========================================================================== */
(function (global) {
  "use strict";

  var UNIT_LABEL = {
    villager: "Villager", spearman: "Spearman", archer: "Archer",
    knight: "Knight", chieftain: "Chieftain", champion: "Champion", paladin: "Paladin"
  };

  var UNIT_MODEL = {
    villager: "Farmer", spearman: "Soldier", archer: "AdventurerW",
    knight: "AdventurerM", chieftain: "King", champion: "Medieval", paladin: "Witch"
  };

  var UNIT_STATS = {
    villager:  { hp: 40,  atk: 4,  def: 1, spd: 1.1, role: "Economy" },
    spearman:  { hp: 90,  atk: 12, def: 5, spd: 1.2, role: "Anti-cavalry" },
    archer:    { hp: 65,  atk: 14, def: 2, spd: 1.3, role: "Ranged" },
    knight:    { hp: 140, atk: 20, def: 11, spd: 1.5, role: "Shock" },
    chieftain: { hp: 200, atk: 24, def: 9,  spd: 1.4, role: "Command" },
    champion:  { hp: 260, atk: 34, def: 15, spd: 1.4, role: "Elite" },
    paladin:   { hp: 300, atk: 30, def: 19, spd: 1.3, role: "Holy elite" }
  };

  var BOX_ID = "cfSheet";

  var S = {
    open: false, unitType: null, gear: null, root: null,
    renderer: null, scene: null, camera: null, mixer: null,
    clock: null, raf: 0, el: null, picker: null, selSlot: null, viewSlot: "weapon",
    canvas: null
  };

  function css(el, obj) {
    for (var k in obj) el.style[k] = obj[k];
  }

  function el(tag, style, text) {
    var e = document.createElement(tag);
    if (style) {
      for (var k in style) {
        if (k === "id") e.id = style[k];
        else if (k === "type") e.type = style[k];
        else if (k === "textContent") e.textContent = style[k];
        else e.style[k] = style[k];
      }
    }
    if (text != null) e.textContent = text;
    return e;
  }

  function close() {
    if (S.raf) cancelAnimationFrame(S.raf);
    S.raf = 0;
    if (S.renderer) { try { S.renderer.dispose(); } catch (e) {} }
    if (S.el && S.el.parentNode) S.el.parentNode.removeChild(S.el);
    S.open = false; S.el = null; S.root = null; S.gear = null;
    S.renderer = null; S.scene = null; S.mixer = null; S.picker = null;
  }

  /* ------------------------------------------------------------------ 3D */
  function buildStage(canvas, modelName, onReady) {
    var T = global.THREE;
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    S.renderer = renderer;

    var scene = new T.Scene();
    S.scene = scene;

    var camera = new T.PerspectiveCamera(34, 1, 0.1, 60);
    camera.position.set(0, 1.15, 4.1);
    camera.lookAt(0, 1.0, 0);
    S.camera = camera;

    scene.add(new T.AmbientLight(0xfff0d0, 0.55));
    var key = new T.DirectionalLight(0xffe9bd, 1.5);
    key.position.set(2.4, 4.2, 3.0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 14;
    scene.add(key);
    var rim = new T.DirectionalLight(0x9fc4ff, 0.85);
    rim.position.set(-2.8, 2.2, -2.4);
    scene.add(rim);
    var fill = new T.PointLight(0xffd28a, 0.7, 9);
    fill.position.set(0, 0.6, 2.2);
    scene.add(fill);

    /* pedestal, gold rimmed like the reference */
    var ped = new T.Mesh(
      new T.CylinderGeometry(1.02, 1.16, 0.20, 40),
      new T.MeshStandardMaterial({ color: 0x2a2118, metalness: 0.55, roughness: 0.45 })
    );
    ped.position.y = -0.10;
    ped.receiveShadow = true;
    scene.add(ped);
    var rimRing = new T.Mesh(
      new T.TorusGeometry(1.03, 0.022, 8, 48),
      new T.MeshStandardMaterial({ color: 0xd4a02a, metalness: 0.95, roughness: 0.25,
        emissive: 0x6a4a08, emissiveIntensity: 0.6 })
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.005;
    scene.add(rimRing);

    var loader = new global.GLTFLoader();
    loader.load("assets/chars2/" + modelName + ".glb", function (gltf) {
      var root = gltf.scene;
      var bb = new T.Box3().setFromObject(root);
      var size = new T.Vector3(); bb.getSize(size);
      var k = 2.0 / Math.max(0.0001, size.y);
      root.scale.setScalar(k);
      bb = new T.Box3().setFromObject(root);
      root.position.x -= (bb.min.x + bb.max.x) / 2;
      root.position.z -= (bb.min.z + bb.max.z) / 2;
      root.position.y -= bb.min.y;
      root.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

      /* hide any weapon the rig ships with, so gear slots are the only source */
      root.traverse(function (o) {
        if (o.name && /knife|crossbow|throwable|arrow|quiver/i.test(o.name)) o.visible = false;
      });

      scene.add(root);
      S.root = root;

      if (gltf.animations && gltf.animations.length) {
        S.mixer = new T.AnimationMixer(root);
        var idle = gltf.animations.filter(function (c) { return /idle/i.test(c.name); })[0]
                   || gltf.animations[0];
        if (idle) S.mixer.clipAction(idle).play();
      } else {
        setupProcIdle(root);
      }

      if (onReady) onReady(root);
    }, undefined, function () {
      if (onReady) onReady(null);
    });

    S.clock = new T.Clock();
    function tick() {
      S.raf = requestAnimationFrame(tick);
      var dt = S.clock.getDelta();
      if (S.mixer) { if (!S.freeze) S.mixer.update(dt); }
      else if (!S.freeze) updateProcIdle(dt);
      if (S.root && !S.freeze) S.root.rotation.y += dt * 0.45;
      renderer.render(scene, camera);
    }
    tick();
  }

  /* The Quaternius modular rigs ship no animation clips, so the sheet gives
     them a quiet breathing idle by easing a few bones. Enough that the model
     reads as alive rather than frozen. */
  function setupProcIdle(root) {
    var want = { Chest: 1, Head: 1, "UpperArm.L": 1, "UpperArm.R": 1, Hips: 1 };
    S.proc = [];
    root.traverse(function (o) {
      if (o.name && want[o.name] && o.isBone) {
        S.proc.push({ b: o, rx: o.rotation.x, ry: o.rotation.y, rz: o.rotation.z,
                      p: Math.random() * Math.PI * 2, a: 0.5 + Math.random() * 0.5 });
      }
    });
    S.procT = 0;
  }

  function updateProcIdle(dt) {
    if (!S.proc || !S.proc.length) return;
    S.procT += dt;
    var t = S.procT;
    for (var i = 0; i < S.proc.length; i++) {
      var p = S.proc[i];
      var s = Math.sin(t * 1.15 + p.p);
      var s2 = Math.sin(t * 0.62 + p.p);
      if (p.b.name === "Chest") { p.b.rotation.x = p.rx + s * 0.020; p.b.rotation.z = p.rz + s2 * 0.012; }
      else if (p.b.name === "Head") { p.b.rotation.y = p.ry + s2 * 0.085; p.b.rotation.x = p.rx + s * 0.018; }
      else if (p.b.name === "Hips") { p.b.rotation.y = p.ry + s2 * 0.016; }
      else { p.b.rotation.x = p.rx + s * 0.030 * p.a; p.b.rotation.z = p.rz + s * 0.022 * p.a; }
    }
  }

  function sizeStage() {
    if (!S.renderer || !S.canvas) return;
    var w = S.canvas.clientWidth || 300, h = S.canvas.clientHeight || 360;
    S.renderer.setSize(w, h, false);
    S.camera.aspect = w / h;
    S.camera.updateProjectionMatrix();
  }

  /* -------------------------------------------------------------- the UI */
  /* ------------------------------------------------------------------------
     ITEM INSPECTOR
     Blair sent a Wildrunner Boots screen and said "I want this type of UI too".
     The pattern: the equipped piece gets its own card showing the item level, a
     power score, the big base stats, a star rating and the smaller sub stats.
     The reference puts a padlock in the top-right corner; we have no locked
     items, so that corner carries the rarity chip instead. Same visual weight,
     true information rather than a decorative padlock.
     ------------------------------------------------------------------------ */
  var RARITY_COLOUR = {
    common: "#9aa3ab", uncommon: "#5fc98a", rare: "#4fa3e3",
    epic: "#a56ff0", legendary: "#f0a93f"
  };

  function stars(n, total) {
    var wrap = el("div", { display: "flex", gap: "2px", marginTop: "6px" });
    for (var i = 0; i < (total || 5); i++) {
      wrap.appendChild(el("span", {
        color: i < n ? "#ffcf4a" : "#3a3226", fontSize: "12px", lineHeight: "1"
      }, "\u2605"));
    }
    return wrap;
  }

  function statLine(label, value, colour, bold) {
    var row = el("div", { display: "flex", justifyContent: "space-between", alignItems: "baseline",
      gap: "10px", marginTop: "3px" });
    row.appendChild(el("span", {
      color: "#9b8b72", font: (bold ? "700 9px" : "600 9px") + " -apple-system,system-ui,sans-serif",
      letterSpacing: "0.6px"
    }, label));
    row.appendChild(el("span", {
      color: colour || "#ffe9a8", font: (bold ? "800 11px" : "700 10px") + " -apple-system,system-ui,sans-serif"
    }, value));
    return row;
  }

  function findItem(slot) {
    if (!S.gear) return null;
    var id = S.gear.state()[slot];
    if (!id) return null;
    var list = S.gear.itemsForSlot(slot);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function renderItem(slot) {
    if (!S.el) return;
    var box = S.el.querySelector("#cfSheetItem");
    if (!box) return;
    box.innerHTML = "";
    slot = slot || S.viewSlot;

    var item = findItem(slot);
    if (!item) {
      box.appendChild(el("div", {
        color: "#6d6151", font: "700 9px -apple-system,system-ui,sans-serif",
        letterSpacing: "1.3px", textAlign: "center", padding: "10px 0"
      }, (slot || "SLOT").toUpperCase() + " IS EMPTY \u00B7 TAP TO EQUIP"));
      return;
    }

    /* top row: label + rarity chip in the padlock corner */
    var top = el("div", { display: "flex", justifyContent: "space-between", alignItems: "center" });
    top.appendChild(el("span", {
      color: "#7d6f59", font: "700 8px -apple-system,system-ui,sans-serif", letterSpacing: "1.4px"
    }, "EQUIPPED"));
    var rc = RARITY_COLOUR[item.rarity] || "#9aa3ab";
    top.appendChild(el("span", {
      color: rc, font: "800 8px -apple-system,system-ui,sans-serif", letterSpacing: "1.1px",
      border: "1px solid " + rc, borderRadius: "7px", padding: "2px 6px"
    }, String(item.rarity || "").toUpperCase()));
    box.appendChild(top);

    /* name + level */
    var nm = el("div", { display: "flex", justifyContent: "space-between", alignItems: "baseline",
      gap: "8px", marginTop: "4px" });
    nm.appendChild(el("span", {
      color: "#ffe9a8", font: "800 13px -apple-system,system-ui,sans-serif"
    }, item.name));
    nm.appendChild(el("span", {
      color: "#9b8b72", font: "800 9px -apple-system,system-ui,sans-serif", letterSpacing: "0.8px"
    }, "LV" + item.level));
    box.appendChild(nm);

    /* score */
    var sc = el("div", { display: "flex", alignItems: "baseline", gap: "6px", marginTop: "4px" });
    sc.appendChild(el("span", { color: "#7d6f59", font: "700 8px -apple-system,system-ui,sans-serif",
      letterSpacing: "1.2px" }, "SCORE"));
    sc.appendChild(el("span", { color: "#8ff0b4", font: "800 14px -apple-system,system-ui,sans-serif" },
      String(item.score)));
    box.appendChild(sc);

    box.appendChild(stars(item.stars, 5));

    /* base stats then subs */
    box.appendChild(el("div", { color: "#7d6f59", font: "700 8px -apple-system,system-ui,sans-serif",
      letterSpacing: "1.3px", marginTop: "8px" }, "BASE STATS"));
    (item.base || []).forEach(function (b) { box.appendChild(statLine(b[0], "+" + b[1], "#ffe9a8", true)); });

    if ((item.subs || []).length) {
      box.appendChild(el("div", { height: "1px", background: "#2c2419", margin: "7px 0 5px" }));
      item.subs.forEach(function (b) {
        var v = (typeof b[1] === "number") ? "+" + b[1] : b[1];
        box.appendChild(statLine(b[0], v, "#8fc9f0", false));
      });
    }
  }

  function slotButton(slot) {
    var equipped = S.gear.state()[slot];
    var item = equipped ? S.gear.byId[equipped] : null;
    var b = el("button", {
      width: "104px", minHeight: "62px", margin: "0 0 8px 0", padding: "7px 8px",
      borderRadius: "11px", cursor: "pointer", textAlign: "left",
      background: item ? "rgba(212,160,42,0.16)" : "rgba(28,22,16,0.82)",
      border: item ? "2px solid #d4a02a" : "2px solid #4a3d2c",
      color: item ? "#ffe9a8" : "#9b8b72",
      font: "600 10px/1.25 -apple-system,system-ui,sans-serif",
      display: "flex", flexDirection: "column", gap: "3px",
      WebkitTapHighlightColor: "transparent"
    });
    var head = el("div", { fontSize: "15px", lineHeight: "1" },
      global.CFGear.SLOT_ICON[slot] || "\u25C6");
    var lab = el("div", { letterSpacing: "0.6px", opacity: "0.8", fontSize: "9px" },
      global.CFGear.SLOT_LABEL[slot]);
    var nm = el("div", { fontSize: "10px", lineHeight: "1.2" },
      item ? item.name : "Empty");
    b.appendChild(head); b.appendChild(lab); b.appendChild(nm);
    b.onclick = function () { S.viewSlot = slot; renderItem(slot); openPicker(slot); };
    return b;
  }

  function refreshSlots() {
    renderItem(S.viewSlot);
    if (!S.el) return;
    var left = S.el.querySelector("#cfSheetLeft");
    var right = S.el.querySelector("#cfSheetRight");
    if (left) { left.innerHTML = ""; ["weapon", "head", "shoulders"].forEach(function (s) { left.appendChild(slotButton(s)); }); }
    if (right) { right.innerHTML = ""; ["offhand", "chest", "hips"].forEach(function (s) { right.appendChild(slotButton(s)); }); }
    var tally = S.el.querySelector("#cfSheetTally");
    if (tally) {
      var n = Object.keys(S.gear.state()).length;
      tally.textContent = n + " / 6 equipped";
    }
  }

  function closePicker() {
    if (S.picker && S.picker.parentNode) S.picker.parentNode.removeChild(S.picker);
    S.picker = null; S.selSlot = null;
  }

  function openPicker(slot) {
    closePicker();
    S.selSlot = slot;
    var items = S.gear.itemsForSlot(slot);
    var cur = S.gear.state()[slot];

    var wrap = el("div", {
      position: "absolute", left: "0", right: "0", bottom: "0",
      background: "linear-gradient(180deg, rgba(18,14,10,0.97), rgba(10,8,6,0.99))",
      borderTop: "2px solid #d4a02a", borderRadius: "16px 16px 0 0",
      padding: "12px 12px 18px", maxHeight: "56%", overflowY: "auto",
      zIndex: "12", boxShadow: "0 -12px 34px rgba(0,0,0,0.7)"
    });

    var bar = el("div", { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" });
    bar.appendChild(el("div", { color: "#ffe9a8", font: "700 13px -apple-system,system-ui,sans-serif", letterSpacing: "1px" },
      (global.CFGear.SLOT_LABEL[slot] || slot).toUpperCase()));
    var x = el("button", { background: "none", border: "none", color: "#9b8b72", fontSize: "20px", cursor: "pointer", padding: "0 4px" }, "\u2715");
    x.onclick = closePicker;
    bar.appendChild(x);
    wrap.appendChild(bar);

    items.forEach(function (it) {
      var row = el("button", {
        display: "flex", width: "100%", alignItems: "center", gap: "10px",
        padding: "9px 10px", marginBottom: "7px", borderRadius: "10px", cursor: "pointer",
        background: cur === it.id ? "rgba(212,160,42,0.18)" : "rgba(34,27,20,0.9)",
        border: cur === it.id ? "2px solid #d4a02a" : "1px solid #3d3225",
        textAlign: "left", WebkitTapHighlightColor: "transparent"
      });
      var sw = el("div", {
        width: "10px", height: "34px", borderRadius: "3px", flex: "0 0 auto",
        background: "#" + ("000000" + global.CFGear.RARITY[it.rarity].toString(16)).slice(-6)
      });
      var txt = el("div", { flex: "1 1 auto" });
      txt.appendChild(el("div", { color: "#ffe9a8", font: "700 12px -apple-system,system-ui,sans-serif" }, it.name));
      txt.appendChild(el("div", { color: "#9b8b72", font: "400 10px/1.35 -apple-system,system-ui,sans-serif", marginTop: "2px" }, it.desc));
      txt.appendChild(el("div", { color: "#" + ("000000" + global.CFGear.RARITY[it.rarity].toString(16)).slice(-6),
        font: "700 8px -apple-system,system-ui,sans-serif", letterSpacing: "1px", marginTop: "3px" },
        it.rarity.toUpperCase()));
      row.appendChild(sw); row.appendChild(txt);
      row.onclick = function () {
        if (cur === it.id) {
          S.gear.detach(S.root, slot);
        } else {
          S.gear.equip(S.root, slot, it.id);
        }
        S.gear.save("cf_gear_" + S.unitType);
        closePicker();
        refreshSlots();
      };
      wrap.appendChild(row);
    });

    var clr = el("button", {
      width: "100%", padding: "10px", borderRadius: "10px", marginTop: "2px",
      background: "rgba(60,40,30,0.9)", border: "1px solid #6b4a34",
      color: "#e0b9a0", font: "700 11px -apple-system,system-ui,sans-serif", cursor: "pointer"
    }, "Remove everything");
    clr.onclick = function () {
      S.gear.clear(S.root);
      S.gear.save("cf_gear_" + S.unitType);
      closePicker();
      refreshSlots();
    };
    wrap.appendChild(clr);

    S.el.appendChild(wrap);
    S.picker = wrap;
  }

  /* ------------------------------------------------------------ open/close */
  function open(unitType) {
    if (!global.THREE || !global.GLTFLoader || !global.CFGear) return false;
    if (S.open) close();

    unitType = UNIT_MODEL[unitType] ? unitType : "knight";
    S.unitType = unitType;
    S.open = true;

    var gear = global.CFGear.createGearSystem(global.THREE);
    S.gear = gear;
    gear.load("cf_gear_" + unitType);

    var root = el("div", {
      position: "fixed", inset: "0", zIndex: "9000",
      background: "radial-gradient(ellipse at 50% 26%, #2b2118 0%, #14100b 62%, #080605 100%)",
      display: "flex", flexDirection: "column",
      font: "400 12px -apple-system,system-ui,sans-serif",
      WebkitTapHighlightColor: "transparent", overflow: "hidden"
    });
    root.id = BOX_ID;
    S.el = root;

    /* header */
    var head = el("div", {
      display: "flex", alignItems: "center", justifyContent: "space-between",
      padding: "12px 14px 8px", flex: "0 0 auto", zIndex: "11"
    });
    var hLeft = el("div");
    hLeft.appendChild(el("div", {
      color: "#ffe9a8", font: "800 17px -apple-system,system-ui,sans-serif", letterSpacing: "0.4px"
    }, UNIT_LABEL[unitType] || unitType));
    var st = UNIT_STATS[unitType] || {};
    hLeft.appendChild(el("div", {
      color: "#9b8b72", font: "600 9px -apple-system,system-ui,sans-serif",
      letterSpacing: "1.4px", marginTop: "3px"
    }, (st.role || "Unit").toUpperCase() + " \u00B7 " + (UNIT_MODEL[unitType] || "")));
    head.appendChild(hLeft);

    var xb = el("button", {
      width: "34px", height: "34px", borderRadius: "50%", cursor: "pointer",
      background: "rgba(40,32,24,0.9)", border: "1px solid #4a3d2c",
      color: "#ffe9a8", fontSize: "17px", lineHeight: "1"
    }, "\u2715");
    xb.onclick = close;
    head.appendChild(xb);
    root.appendChild(head);

    /* body: slots | stage | slots */
    var body = el("div", {
      flex: "1 1 auto", display: "flex", alignItems: "stretch",
      justifyContent: "center", gap: "4px", padding: "0 8px", minHeight: "0"
    });

    var left = el("div", { id: "cfSheetLeft", flex: "0 0 auto",
      display: "flex", flexDirection: "column", justifyContent: "center", zIndex: "11" });
    var right = el("div", { id: "cfSheetRight", flex: "0 0 auto",
      display: "flex", flexDirection: "column", justifyContent: "center", zIndex: "11" });

    var stage = el("div", { flex: "1 1 auto", position: "relative", minWidth: "0",
      display: "flex", alignItems: "center", justifyContent: "center" });
    var canvas = el("canvas", { width: "100%", height: "100%", display: "block" });
    S.canvas = canvas;
    stage.appendChild(canvas);

    body.appendChild(left); body.appendChild(stage); body.appendChild(right);
    root.appendChild(body);

    /* footer stats */
    var foot = el("div", {
      flex: "0 0 auto", padding: "8px 14px 16px", zIndex: "11",
      borderTop: "1px solid #2c2419", background: "rgba(12,10,7,0.72)"
    });
    var itemBox = el("div", {
      id: "cfSheetItem", maxWidth: "360px", margin: "0 auto 8px",
      padding: "8px 11px 9px", borderRadius: "11px",
      background: "linear-gradient(180deg, rgba(46,36,24,0.96), rgba(26,20,13,0.96))",
      border: "1px solid #4a3d2c", boxShadow: "0 6px 18px rgba(0,0,0,0.45)"
    });
    foot.appendChild(itemBox);

    var grid = el("div", { display: "flex", justifyContent: "space-between", gap: "6px" });
    [["HP", st.hp], ["ATK", st.atk], ["DEF", st.def], ["SPD", st.spd]].forEach(function (p) {
      var cell = el("div", { flex: "1 1 0", textAlign: "center" });
      cell.appendChild(el("div", { color: "#9b8b72", font: "700 8px -apple-system,system-ui,sans-serif", letterSpacing: "1px" }, p[0]));
      cell.appendChild(el("div", { color: "#ffe9a8", font: "800 15px -apple-system,system-ui,sans-serif", marginTop: "2px" }, String(p[1])));
      grid.appendChild(cell);
    });
    foot.appendChild(grid);
    var tally = el("div", { id: "cfSheetTally", color: "#7d6f59", textAlign: "center",
      font: "600 9px -apple-system,system-ui,sans-serif", letterSpacing: "1.2px", marginTop: "7px" }, "0 / 6 equipped");
    foot.appendChild(tally);
    root.appendChild(foot);

    document.body.appendChild(root);

    buildStage(canvas, UNIT_MODEL[unitType], function (r) {
      if (!r) return;
      gear.apply(r, gear.state());
      refreshSlots();
      sizeStage();
    });

    setTimeout(sizeStage, 60);
    setTimeout(sizeStage, 320);
    global.addEventListener("resize", sizeStage);
    refreshSlots();
    return true;
  }

  global.CFSheet = { open: open, close: close, isOpen: function () { return S.open; },
    model: function () { return S.root; }, gearSystem: function () { return S.gear; },
    freeze: function (v) { S.freeze = v !== false; },
    refresh: function () { refreshSlots(); },
    inspect: function (slot) { S.viewSlot = slot; renderItem(slot); },
    state: function () { return S.gear ? S.gear.state() : null; },
    attached: function () { return S.gear ? S.gear.attached : null; },
    root: function () { return S.root; } };
})(window);

/* ============================================================================
   Floating GEAR button. Sits above the dock on the right, reads the current
   selection, and opens the sheet for that unit type. Hidden until the game
   has a selection so it never covers the map for no reason.
   ========================================================================== */
(function (global) {
  "use strict";
  if (!global.document) return;

  function makeBtn() {
    if (document.getElementById("cfGearBtn")) return;
    var b = document.createElement("button");
    b.id = "cfGearBtn";
    b.type = "button";
    b.textContent = "\u2694 GEAR";
    b.style.cssText = [
      "position:fixed", "right:12px", "bottom:170px", "z-index:8000",
      "padding:10px 14px", "border-radius:12px", "cursor:pointer",
      "background:rgba(212,160,42,0.92)", "border:2px solid #ffe9a8",
      "color:#1a1409", "font:800 12px -apple-system,system-ui,sans-serif",
      "letter-spacing:1.2px", "box-shadow:0 6px 18px rgba(0,0,0,0.5)",
      "display:none", "touch-action:manipulation", "-webkit-tap-highlight-color:transparent"
    ].join(";");
    b.onclick = function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var sel = [];
      try {
        if (global.CF && global.CF.G && global.CF.selected) sel = global.CF.selected() || [];
      } catch (e) { sel = []; }
      var t = (sel && sel[0] && sel[0].type) || "knight";
      global.CFSheet.open(t);
    };
    document.body.appendChild(b);
  }

  function tick() {
    makeBtn();
    var b = document.getElementById("cfGearBtn");
    if (b) {
      var sel = [];
      try {
        if (global.CF && global.CF.G && global.CF.selected) sel = global.CF.selected() || [];
      } catch (e) { sel = []; }
      var show = !!(sel && sel.length && !(global.CFSheet && global.CFSheet.isOpen()));
      b.style.display = show ? "block" : "none";
    }
    setTimeout(tick, 400);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", tick);
  } else { tick(); }
})(window);
