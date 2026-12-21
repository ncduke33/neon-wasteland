/* CASTLE FORGER :: view, input, GUI
   three.js render + the kingdom dock UI Blair approved. */

(function () {
  "use strict";

  var THREE = window.THREE;
  var TILE = 4;

  var renderer, scene, camera, ground, camTarget, camDist = 150, camPitch = 0.86, camYaw = -Math.PI / 2;
  var meshes = {}, selRings = [], ghost = null;
  var followId = null, followLerp = 0.14;
  var raycaster, pointer = { x: 0, y: 0 }, plane = null;
  var running = false, lastT = 0;

  var COL = {
    grass: 0x2f4630, grass2: 0x38543a, dirt: 0x4a3d2a,
    p0: 0x2f7bd6, p0d: 0x1d4f8f, p1: 0xc23b3b, p1d: 0x8a2626,
    tree: 0x2e6b34, gold: 0xe8c44a, stone: 0x8d95a3, food: 0xb85a4a,
    roof: 0x8a6a3a, wood: 0x6b4a2a, wall: 0x9aa3ae
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function fmt(n) { n = Math.floor(n || 0); return n.toLocaleString("en-US"); }
  function clockStr(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  /* ===================== THREE SETUP ===================== */
  var fogCanvas = null, fogTex = null, fogAcc = 0;

  function updateFogTexture() {
    if (!fogCanvas || !CF.fogAt) return;
    var ctx = fogCanvas.getContext("2d");
    var n = fogCanvas.width, cell = n / CF.GRID;
    ctx.clearRect(0, 0, n, n);
    for (var ty = 0; ty < CF.GRID; ty++) {
      for (var tx = 0; tx < CF.GRID; tx++) {
        var f = CF.fogAt(tx, ty);
        if (f === 2) continue;
        ctx.fillStyle = f === 1 ? "rgba(4,7,12,0.55)" : "rgba(4,7,12,0.93)";
        ctx.fillRect(tx * cell, ty * cell, cell + 0.6, cell + 0.6);
      }
    }
    fogTex.needsUpdate = true;
  }

  function initGL() {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    if ("outputColorSpace" in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    $("stage").appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d12);
    scene.fog = new THREE.Fog(0x0b0d12, 190, 340);

    camera = new THREE.PerspectiveCamera(45, 1, 0.5, 900);
    camTarget = new THREE.Vector3(CF.WORLD * 0.28, 0, CF.WORLD * 0.5);

    scene.add(new THREE.AmbientLight(0xb9c6d8, 0.85));
    var key = new THREE.DirectionalLight(0xfff2d8, 1.05);
    key.position.set(-60, 120, 40);
    scene.add(key);
    var rim = new THREE.DirectionalLight(0x6fa8ff, 0.45);
    rim.position.set(70, 50, -60);
    scene.add(rim);

    var gsize = CF.WORLD;
    var gGeo = new THREE.PlaneGeometry(gsize, gsize, 1, 1);
    var gMat = new THREE.MeshLambertMaterial({ color: COL.grass });
    ground = new THREE.Mesh(gGeo, gMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(gsize / 2, 0, gsize / 2);

    fogCanvas = document.createElement("canvas");
    fogCanvas.width = CF.GRID * 2; fogCanvas.height = CF.GRID * 2;
    fogTex = new THREE.CanvasTexture(fogCanvas);
    fogTex.magFilter = THREE.LinearFilter;
    fogTex.minFilter = THREE.LinearFilter;
    var fogMesh = new THREE.Mesh(new THREE.PlaneGeometry(gsize, gsize),
      new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, depthWrite: false }));
    fogMesh.rotation.x = -Math.PI / 2;
    fogMesh.position.set(gsize / 2, 0.45, gsize / 2);
    scene.add(fogMesh);
    ground.userData.ground = true;
    scene.add(ground);

    var grid = new THREE.GridHelper(gsize, CF.GRID, 0x1b2a1c, 0x1b2a1c);
    grid.position.set(gsize / 2, 0.05, gsize / 2);
    grid.material.opacity = 0.5;
    grid.material.transparent = true;
    scene.add(grid);

    plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    raycaster = new THREE.Raycaster();

    resize();
    window.addEventListener("resize", resize);
  }

  function resize() {
    if (!renderer) return;
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function updateCamera() {
    /* camera rides with the followed unit, smoothed */
    if (followId) {
      var fe = null;
      try { fe = CF.byId(followId); } catch (e) { fe = null; }
      if (fe) {
        camTarget.x += (fe.x - camTarget.x) * followLerp;
        camTarget.z += (fe.y - camTarget.z) * followLerp;
        clampCam();
      } else { followId = null; }
    }
    var cx = camTarget.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    var cz = camTarget.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
    var cy = Math.sin(camPitch) * camDist;
    camera.position.set(cx, cy, cz);
    camera.lookAt(camTarget);
  }

  /* ===================== MESH BUILDERS ===================== */
  function boxMesh(w, h, d, color, opts) {
    opts = opts || {};
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: color }));
    m.position.y = h / 2;
    var g = new THREE.Group();
    g.add(m);
    if (opts.roof) {
      var roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, h * 0.7, 4),
        new THREE.MeshLambertMaterial({ color: opts.roof }));
      roof.position.y = h + h * 0.34;
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
    }
    if (opts.flag) {
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, h * 1.5, 6),
        new THREE.MeshLambertMaterial({ color: 0x555c66 }));
      pole.position.set(w * 0.34, h * 0.75, -d * 0.34);
      g.add(pole);
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.9),
        new THREE.MeshBasicMaterial({ color: opts.flag, side: THREE.DoubleSide }));
      flag.position.set(w * 0.34 + 1.7, h * 1.42, -d * 0.34);
      g.add(flag);
    }
    return g;
  }

  function buildMesh(e) {
    var g = new THREE.Group();
    var teamCol = e.team === 0 ? COL.p0 : COL.p1;
    var teamDark = e.team === 0 ? COL.p0d : COL.p1d;

    if (e.kind === "node") {
      if (e.res === "wood") {
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 3, 6),
          new THREE.MeshLambertMaterial({ color: 0x4a3a24 }));
        trunk.position.y = 1.5; g.add(trunk);
        var cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6.5, 7),
          new THREE.MeshLambertMaterial({ color: COL.tree }));
        cone.position.y = 5.4; g.add(cone);
      } else if (e.res === "gold") {
        var o = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0),
          new THREE.MeshLambertMaterial({ color: COL.gold, emissive: 0x3a2f08 }));
        o.position.y = 2.2; g.add(o);
      } else if (e.res === "stone") {
        var s = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0),
          new THREE.MeshLambertMaterial({ color: COL.stone }));
        s.position.y = 2.0; g.add(s);
      } else {
        var b = new THREE.Mesh(new THREE.SphereGeometry(1.9, 8, 6),
          new THREE.MeshLambertMaterial({ color: COL.food }));
        b.position.y = 1.9; g.add(b);
      }
    } else if (e.kind === "building") {
      var d = CF.BUILDINGS[e.type];
      var w = d.w * TILE * 0.92, hh = d.h * TILE * 0.92;
      var height = e.type === "tower" ? 14 : e.type === "towncenter" ? 11 : 7;
      var body = boxMesh(w, height, hh, teamDark, {
        roof: e.type === "house" ? COL.roof : (e.type === "towncenter" ? 0xd9b45c : null),
        flag: e.type === "towncenter" ? teamCol : null
      });
      g.add(body);
      if (e.progress < 1) {
        g.traverse(function (n) { if (n.material && n.material.color) n.material.transparent = true; });
        g.scale.setScalar(0.55 + 0.45 * e.progress);
      }
      var ring = new THREE.Mesh(new THREE.RingGeometry(w * 0.7, w * 0.82, 24),
        new THREE.MeshBasicMaterial({ color: teamCol, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
      g.add(ring);
    } else {
      var isVil = e.type === "villager";
      var bodyH = isVil ? 2.6 : (e.type === "knight" ? 3.6 : 3.1);
      var bd = new THREE.Mesh(new THREE.CylinderGeometry(isVil ? 0.75 : 0.95, isVil ? 0.85 : 1.05, bodyH, 8),
        new THREE.MeshLambertMaterial({ color: teamCol }));
      bd.position.y = bodyH / 2; g.add(bd);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.72, 8, 6),
        new THREE.MeshLambertMaterial({ color: 0xe8c9a0 }));
      head.position.y = bodyH + 0.55; g.add(head);
      if (e.type === "archer") {
        var bow = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 5, 10, Math.PI),
          new THREE.MeshLambertMaterial({ color: 0x8a6a3a }));
        bow.position.set(0.9, bodyH * 0.62, 0); bow.rotation.y = Math.PI / 2; g.add(bow);
      }
      if (e.type === "spearman") {
        var sp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.4, 5),
          new THREE.MeshLambertMaterial({ color: 0x9a7a4a }));
        sp.position.set(0.95, bodyH * 0.72, 0); sp.rotation.z = 0.18; g.add(sp);
      }
      if (e.type === "knight") {
        var shield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 1.1),
          new THREE.MeshLambertMaterial({ color: teamDark }));
        shield.position.set(0.95, bodyH * 0.6, 0); g.add(shield);
      }
    }

    g.position.set(e.x, 0, e.y);
    g.userData.eid = e.id;
    scene.add(g);
    meshes[e.id] = g;
    return g;
  }

  function syncMeshes() {
    var G = CF.G;
    if (!G) return;
    var seen = {};
    for (var i = 0; i < G.ents.length; i++) {
      var e = G.ents[i];
      seen[e.id] = 1;
      if (!meshes[e.id]) buildMesh(e);
      var gm = meshes[e.id];
      gm.position.x = e.x; gm.position.z = e.y;
      if (e.team === 1 && CF.isVisible) gm.visible = CF.isVisible(e.x, e.y);
    }
    for (var id in meshes) {
      if (!seen[id]) { scene.remove(meshes[id]); delete meshes[id]; }
    }
    /* selection rings */
    for (var r = 0; r < selRings.length; r++) scene.remove(selRings[r]);
    selRings = [];
    var sel = CF.selected();
    for (var s = 0; s < sel.length; s++) {
      var e2 = sel[s];
      var rr = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.6, 20),
        new THREE.MeshBasicMaterial({ color: 0x7dff9b, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
      rr.rotation.x = -Math.PI / 2;
      rr.position.set(e2.x, 0.18, e2.y);
      scene.add(rr); selRings.push(rr);
    }
  }

  /* ===================== PICKING ===================== */
  function screenToGround(nx, ny) {
    raycaster.setFromCamera({ x: nx, y: ny }, camera);
    var out = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, out)) return out;
    return null;
  }

  function pickEntity(nx, ny) {
    raycaster.setFromCamera({ x: nx, y: ny }, camera);
    var objs = [];
    for (var id in meshes) objs.push(meshes[id]);
    var hits = raycaster.intersectObjects(objs, true);
    if (!hits.length) return null;
    var o = hits[0].object;
    while (o && o.userData.eid === undefined) o = o.parent;
    if (!o) return null;
    return CF.byId(o.userData.eid);
  }

  /* ===================== INPUT ===================== */
  var dragStart = null, dragging = false, panning = false, lastPan = null;

  function setupInput() {
    var el = renderer.domElement;

    el.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });

    el.addEventListener("pointerdown", function (ev) {
      if (!CF.G) return;
      el.setPointerCapture && el.setPointerCapture(ev.pointerId);
      var nx = (ev.clientX / window.innerWidth) * 2 - 1;
      var ny = -(ev.clientY / window.innerHeight) * 2 + 1;
      if (ev.button === 2 || ev.button === 1) {
        panning = true; lastPan = { x: ev.clientX, y: ev.clientY };
        return;
      }
      dragStart = { x: nx, y: ny, cx: ev.clientX, cy: ev.clientY };
      dragging = false;
    });

    el.addEventListener("pointermove", function (ev) {
      var nx = (ev.clientX / window.innerWidth) * 2 - 1;
      var ny = -(ev.clientY / window.innerHeight) * 2 + 1;
      pointer.x = nx; pointer.y = ny;
      if (panning && lastPan) {
        var dx = ev.clientX - lastPan.x, dy = ev.clientY - lastPan.y;
        lastPan = { x: ev.clientX, y: ev.clientY };
        var s = camDist * 0.0016;
        camTarget.x -= Math.cos(camYaw) * dx * s;
        camTarget.z += Math.sin(camYaw) * dx * s;
        camTarget.z -= Math.cos(camYaw) * dy * s * 1.1;
        clampCam();
        return;
      }
      if (dragStart) {
        var d = Math.abs(ev.clientX - dragStart.cx) + Math.abs(ev.clientY - dragStart.cy);
        if (d > 8) dragging = true;
      }
      if (CF.G && CF.G.placing) updateGhost(nx, ny);
    });

    el.addEventListener("pointerup", function (ev) {
      if (!CF.G) return;
      var nx = (ev.clientX / window.innerWidth) * 2 - 1;
      var ny = -(ev.clientY / window.innerHeight) * 2 + 1;

      if (panning) { panning = false; lastPan = null; dragStart = null; return; }

      if (CF.G.placing) {
        var gp = screenToGround(nx, ny);
        if (gp) tryPlace(gp.x, gp.z);
        dragStart = null; dragging = false;
        return;
      }

      if (dragging && dragStart) {
        boxSelect(dragStart.x, dragStart.y, nx, ny, ev.shiftKey);
        dragStart = null; dragging = false;
        return;
      }

      var hit = pickEntity(nx, ny);
      if (ev.button === 2) {
        rightCommand(nx, ny, hit);
      } else {
        if (hit) selectEntity(hit, ev.shiftKey);
        else if (!ev.shiftKey) {
          var hadSel = CF.G.sel.length > 0;
          CF.G.sel = []; refreshSel();
          if (!hadSel) {
            var gr = screenToGround(nx, ny);
            if (gr) openBuildRing(gr.x, gr.z, ev.clientX, ev.clientY);
          } else closeBuildRing();
        }
      }
      dragStart = null; dragging = false;
    });

    el.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      camDist = Math.max(60, Math.min(280, camDist + ev.deltaY * 0.12));
      clampCam();
    }, { passive: false });

    /* pinch zoom */
    var pinch = null;
    el.addEventListener("touchstart", function (ev) {
      if (ev.touches.length === 2) {
        pinch = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX,
                           ev.touches[0].clientY - ev.touches[1].clientY);
      }
    }, { passive: true });
    el.addEventListener("touchmove", function (ev) {
      if (ev.touches.length === 2 && pinch) {
        var d = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX,
                           ev.touches[0].clientY - ev.touches[1].clientY);
        camDist = Math.max(60, Math.min(280, camDist - (d - pinch) * 0.5));
        pinch = d; clampCam();
      }
    }, { passive: true });
    el.addEventListener("touchend", function () { pinch = null; }, { passive: true });

    window.addEventListener("keydown", function (ev) {
      if (!CF.G) return;
      var k = ev.key.toLowerCase();
      if (k === "escape") { CF.G.placing = null; clearGhost(); setHint(""); refreshPanel(); }
      if (k === "a" && (ev.metaKey || ev.ctrlKey)) {
        ev.preventDefault();
        CF.G.sel = CF.G.ents.filter(function (e) { return e.team === 0 && e.kind === "unit"; }).map(function (e) { return e.id; });
        refreshSel();
      }
      if (k === "h") { var tc = CF.G.ents.filter(function (e) { return e.team === 0 && e.type === "towncenter"; })[0]; if (tc) camTarget.set(tc.x, 0, tc.y); }
    });
  }


  /* ===================== RADIAL BUILD MENU (pops at the tapped spot) ===================== */
  var ringEl = null, ringState = { open: false, wx: 0, wz: 0, n: 0 };

  var BUILD_GLYPH = {
    house:      '<path d="M8 2.2L2.2 8.2h2V14h7.6V8.2h2z"/>',
    barracks:   '<path d="M2 14V6.4L8 3l6 3.4V14z"/><path d="M6 14V9.6h4V14"/>',
    tower:      '<path d="M5 14V4.6h6V14z"/><path d="M5 4.6V2.2h2v2.4M9 4.6V2.2h2v2.4"/>',
    lumbercamp: '<path d="M2.6 11h10.8v3H2.6z"/><path d="M3.6 7.6h8.8V11H3.6z"/>',
    miningcamp: '<path d="M2.4 13.6L10.6 5.4"/><path d="M7.8 1.8l6.4 6.4-1.8 1.8-6.4-6.4z"/>',
    wall:       '<path d="M2 6.4h12V14H2z"/><path d="M2 6.4V3.4h2v3M7 6.4V3.4h2v3M12 6.4V3.4h2v3"/>',
    blacksmith: '<path d="M3 13V8h6l2-3h2v4l-3 2v2z"/>',
    windmill:   '<path d="M7 8h2v6H7z"/><path d="M8 8L3 5M8 8l5-3M8 8l-3 5M8 8l3 5"/>'
  };

  function ringCss() {
    if (document.getElementById("bring-style")) return;
    var st = document.createElement("style");
    st.id = "bring-style";
    st.textContent =
      "#bring{position:fixed;z-index:70;pointer-events:none;transform:translate(-50%,-50%)}" +
      "#bring .rb{position:absolute;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;" +
      "background:radial-gradient(circle at 34% 28%,#2f5f9e,#16324f 62%,#0d1c2c);" +
      "border:2px solid #6fa8e8;box-shadow:0 4px 14px #000b,inset 0 1px 0 #ffffff33;" +
      "display:grid;place-items:center;pointer-events:auto;cursor:pointer;opacity:0;" +
      "transform:scale(.4);transition:transform .16s cubic-bezier(.2,1.5,.4,1),opacity .16s;}" +
      "#bring.in .rb{opacity:1;transform:scale(1)}" +
      "#bring .rb svg{width:22px;height:22px;fill:#cfe6ff;stroke:#cfe6ff;stroke-width:1.1;stroke-linejoin:round}" +
      "#bring .rb.poor{border-color:#8a4a4a;background:radial-gradient(circle at 34% 28%,#5a2a2a,#2a1414)}" +
      "#bring .rb.poor svg{fill:#d8a0a0;stroke:#d8a0a0}" +
      "#bring .rb b{position:absolute;bottom:-15px;left:50%;transform:translateX(-50%);" +
      "font:700 8.5px/1 system-ui,sans-serif;color:#eaf2ff;text-shadow:0 1px 3px #000;white-space:nowrap}" +
      "#bring .rb i{position:absolute;top:-13px;left:50%;transform:translateX(-50%);" +
      "font:700 8px/1 system-ui,sans-serif;color:#ffd479;text-shadow:0 1px 3px #000;white-space:nowrap;font-style:normal}" +
      "#bring .ringmark{position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;" +
      "border:2px solid #7dff9b;box-shadow:0 0 10px #7dff9b}";
    document.head.appendChild(st);
  }

  function closeBuildRing() {
    if (ringEl && ringEl.parentNode) ringEl.parentNode.removeChild(ringEl);
    ringEl = null; ringState.open = false; ringState.n = 0;
  }

  function openBuildRing(wx, wz, cx, cy) {
    closeBuildRing();
    ringCss();
    var types = [];
    for (var t in CF.BUILDINGS) {
      if (t === "towncenter") continue;
      types.push(t);
    }
    if (!types.length) return;
    if (types.length > 8) types = types.slice(0, 8);

    var el = document.createElement("div");
    el.id = "bring";
    el.style.left = Math.round(cx) + "px";
    el.style.top = Math.round(cy) + "px";

    var mark = document.createElement("div");
    mark.className = "ringmark";
    el.appendChild(mark);

    var R = Math.max(74, Math.min(92, window.innerWidth * 0.2));
    for (var i = 0; i < types.length; i++) {
      (function (type, idx) {
        var d = CF.BUILDINGS[type];
        var a = -Math.PI / 2 + (idx / types.length) * Math.PI * 2;
        var b = document.createElement("div");
        b.className = "rb";
        b.setAttribute("data-build", type);
        var afford = false;
        try { afford = CF.canAfford(d.cost); } catch (e) { afford = true; }
        if (!afford) b.className += " poor";
        b.style.left = Math.round(Math.cos(a) * R) + "px";
        b.style.top = Math.round(Math.sin(a) * R) + "px";
        var g = BUILD_GLYPH[type] || BUILD_GLYPH.house;
        var costTxt = [];
        for (var k in d.cost) costTxt.push(d.cost[k] + " " + (k === "gold" ? "g" : k.charAt(0).toUpperCase()));
        b.innerHTML = sv16(g) + "<i>" + costTxt.join(" ") + "</i><b>" + d.name + "</b>";
        b.onclick = function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          CF.G.placing = type;
          try { tryPlace(wx, wz); } catch (e) {}
          closeBuildRing();
          refreshPanel && refreshPanel();
        };
        el.appendChild(b);
      })(types[i], i);
    }

    document.body.appendChild(el);
    requestAnimationFrame(function () { if (el) el.className = "in"; });
    ringState = { open: true, wx: wx, wz: wz, n: types.length };
  }

  function clampCam() {
    camTarget.x = Math.max(0, Math.min(CF.WORLD, camTarget.x));
    camTarget.z = Math.max(0, Math.min(CF.WORLD, camTarget.z));
  }

  function selectEntity(e, add) {
    closeBuildRing();
    if (!add) CF.G.sel = [];
    if (e.team !== 0) {
      if (add) CF.G.sel.push(e.id); else CF.G.sel = [e.id];
      refreshSel();
      return;
    }
    if (CF.G.sel.indexOf(e.id) < 0) CF.G.sel.push(e.id);
    refreshSel();
  }

  function boxSelect(x0, y0, x1, y1, add) {
    var minx = Math.min(x0, x1), maxx = Math.max(x0, x1);
    var miny = Math.min(y0, y1), maxy = Math.max(y0, y1);
    var picked = [];
    CF.G.ents.forEach(function (e) {
      if (e.team !== 0 || e.kind !== "unit") return;
      var v = new THREE.Vector3(e.x, 1, e.y).project(camera);
      if (v.x >= minx && v.x <= maxx && v.y >= miny && v.y <= maxy) picked.push(e.id);
    });
    if (!add) CF.G.sel = [];
    picked.forEach(function (id) { if (CF.G.sel.indexOf(id) < 0) CF.G.sel.push(id); });
    refreshSel();
  }

  function rightCommand(nx, ny, hit) {
    if (!CF.G.sel.length) return;
    if (hit && hit.team === 1) {
      CF.command({ kind: "attack", targetId: hit.id });
      toast("Attack");
      return;
    }
    if (hit && hit.kind === "node") {
      CF.command({ kind: "gather", targetId: hit.id });
      toast("Gathering " + hit.res);
      return;
    }
    if (hit && hit.kind === "building" && hit.team === 0 && hit.progress < 1) {
      CF.command({ kind: "build", targetId: hit.id });
      toast("Building");
      return;
    }
    var gp = screenToGround(nx, ny);
    if (gp) CF.command({ kind: "move", x: gp.x, y: gp.z });
  }

  /* ===================== PLACEMENT ===================== */
  function updateGhost(nx, ny) {
    var gp = screenToGround(nx, ny);
    if (!gp) return;
    if (!ghost) {
      ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial({ color: 0x5ee08a, transparent: true, opacity: 0.4 }));
      scene.add(ghost);
    }
    var d = CF.BUILDINGS[CF.G.placing];
    ghost.scale.set(d.w * TILE * 0.92, 6, d.h * TILE * 0.92);
    ghost.position.set(gp.x, 3, gp.z);
    var ok = CF.canPlace(CF.G.placing, gp.x, gp.z) && CF.canAfford(d.cost);
    ghost.material.color.setHex(ok ? 0x5ee08a : 0xff5d6c);
  }
  function clearGhost() { if (ghost) { scene.remove(ghost); ghost = null; } }

  function tryPlace(x, y) {
    var type = CF.G.placing;
    var r = CF.placeBuilding(type, x, y, 0);
    if (!r.ok) { toast(r.msg, "bad"); return; }
    toast(CF.BUILDINGS[type].name + " placed", "good");
    CF.G.placing = null;
    clearGhost();
    setHint("");
    refreshPanel();
  }

  /* ===================== GUI ===================== */
  function toast(msg, kind) {
    var t = document.createElement("div");
    t.className = "toast" + (kind ? " " + kind : "");
    t.textContent = msg;
    $("toasts").appendChild(t);
    setTimeout(function () { t.remove(); }, 1700);
  }
  function setHint(s) {
    var h = $("hint");
    h.textContent = s;
    h.className = s ? "on" : "";
    document.body.classList.toggle("placing", !!s);
  }

  function refreshTop() {
    var G = CF.G;
    if (!G) return;
    $("rFood").textContent = fmt(G.res.food);
    $("rWood").textContent = fmt(G.res.wood);
    $("rGold").textContent = fmt(G.res.gold);
    $("rStone").textContent = fmt(G.res.stone);
    $("rPop").textContent = G.pop + "/" + G.popCap;
    $("ageTag").textContent = CF.AGES[G.age].name;
    $("clock").textContent = clockStr(G.t);
  }

  function costHtml(c) {
    var out = [];
    if (c.food) out.push('<span class="p-food">' + c.food + " F</span>");
    if (c.wood) out.push('<span class="p-wood">' + c.wood + " W</span>");
    if (c.gold) out.push('<span class="p-gold">' + c.gold + " G</span>");
    if (c.stone) out.push('<span class="p-stone">' + c.stone + " S</span>");
    return '<div class="cost">' + out.join("") + "</div>";
  }

  function refreshSel() {
    var G = CF.G;
    var card = $("selcard");
    var sel = CF.selected();
    if (!sel.length) { card.classList.remove("on"); return; }
    card.classList.add("on");
    var e = sel[0];
    var name, meta, desc, hpPct = 100;
    if (e.kind === "unit") {
      var d = CF.UNITS[e.type];
      name = d.name; meta = (sel.length > 1 ? sel.length + " selected" : "Unit");
      desc = d.desc;
      hpPct = (e.hp / e.maxHp) * 100;
    } else if (e.kind === "building") {
      var bd = CF.BUILDINGS[e.type];
      name = bd.name;
      meta = e.progress < 1 ? Math.round(e.progress * 100) + "% built" : "Lv 1";
      desc = bd.desc;
      hpPct = (e.hp / e.maxHp) * 100;
    } else {
      name = e.res.toUpperCase(); meta = fmt(e.amount) + " left"; desc = "Resource node.";
    }
    $("selName").textContent = name;
    $("selMeta").textContent = meta;
    $("selDesc").textContent = desc;
    $("selHp").style.width = Math.max(0, Math.min(100, hpPct)) + "%";
    $("selHp").style.background = hpPct > 50 ? "var(--good)" : hpPct > 25 ? "#f0cf6a" : "var(--bad)";

    var btns = $("selBtns");
    btns.innerHTML = "";
    if (e.kind === "building" && e.team === 0) {
      var bd2 = CF.BUILDINGS[e.type];
      if (bd2.trains && e.progress >= 1) {
        bd2.trains.forEach(function (ut) {
          var u = CF.UNITS[ut];
          var b = document.createElement("button");
          b.textContent = "Train " + u.name;
          b.onclick = function () {
            var r = CF.train(e.id, ut);
            toast(r.ok ? ("Training " + u.name) : r.msg, r.ok ? "good" : "bad");
            refreshSel();
          };
          btns.appendChild(b);
        });
      }
      if (e.progress < 1) {
        var b2 = document.createElement("button");
        b2.textContent = "Send Villagers";
        b2.className = "hot";
        b2.onclick = function () {
          CF.G.sel = CF.G.ents.filter(function (x) { return x.team === 0 && x.type === "villager" && x.kind === "unit"; }).slice(0, 4).map(function (x) { return x.id; });
          CF.command({ kind: "build", targetId: e.id });
          toast("Building");
        };
        btns.appendChild(b2);
      }
    }
    if (e.kind === "unit" && e.team === 0) {
      var b3 = document.createElement("button");
      b3.textContent = "Stop";
      b3.onclick = function () {
        sel.forEach(function (u) { if (u.kind === "unit") { u.state = "idle"; u.path = null; u.node = null; u.target = null; } });
        toast("Stopped");
      };
      btns.appendChild(b3);
    }
  }

  /* ---------- panels ---------- */
  var panelKey = null;

  function openPanel(key, title, build) {
    panelKey = key;
    $("ptitle").textContent = title;
    var body = $("pbody");
    body.innerHTML = "";
    build(body);
    $("panel").classList.add("on");
    document.querySelectorAll(".dbtn").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-k") === key);
    });
  }
  function closePanel() {
    panelKey = null;
    $("panel").classList.remove("on");
    document.querySelectorAll(".dbtn").forEach(function (b) { b.classList.remove("on"); });
  }
  function refreshPanel() { if (panelKey) PANELS[panelKey](); }

  var PANELS = {};

  PANELS.build = function () {
    openPanel("build", "BUILD \u00B7 STRUCTURES", function (body) {
      Object.keys(CF.BUILDINGS).forEach(function (k) {
        var d = CF.BUILDINGS[k];
        var card = document.createElement("div");
        card.className = "card";
        var afford = CF.canAfford(d.cost);
        card.innerHTML = "<h5>" + esc(d.name) + "<small>" + d.w + "x" + d.h + "</small></h5>" +
          "<p>" + esc(d.desc) + "</p>" + costHtml(d.cost);
        var btn = document.createElement("button");
        btn.textContent = "PLACE";
        btn.disabled = !afford;
        btn.onclick = function () {
          if (!afford) { toast("Not enough resources", "bad"); return; }
          CF.G.placing = k;
          setHint("Tap the ground to place " + d.name + "  \u00B7  Esc to cancel");
          closePanel();
        };
        card.appendChild(btn);
        body.appendChild(card);
      });
    });
  };

  PANELS.army = function () {
    openPanel("army", "ARMY \u00B7 TRAIN", function (body) {
      var trained = false;
      CF.G.ents.forEach(function (e) {
        if (e.kind !== "building" || e.team !== 0 || e.progress < 1) return;
        var d = CF.BUILDINGS[e.type];
        if (!d.trains) return;
        trained = true;
        d.trains.forEach(function (ut) {
          var u = CF.UNITS[ut];
          var card = document.createElement("div");
          card.className = "card";
          var q = e.queue.filter(function (x) { return x.unit === ut; }).length;
          card.innerHTML = "<h5>" + esc(u.name) + "<small>" + (q ? q + " queued" : "") + "</small></h5>" +
            "<p>" + esc(u.desc) + "</p>" + costHtml(u.cost);
          var btn = document.createElement("button");
          btn.textContent = "TRAIN";
          btn.disabled = !CF.canAfford(u.cost);
          btn.onclick = function () {
            var r = CF.train(e.id, ut);
            toast(r.ok ? ("Training " + u.name) : r.msg, r.ok ? "good" : "bad");
            PANELS.army();
          };
          card.appendChild(btn);
          body.appendChild(card);
        });
      });
      if (!trained) {
        var p = document.createElement("div");
        p.className = "card";
        p.innerHTML = "<h5>No Barracks<small>locked</small></h5><p>Build a Barracks to train soldiers. The Town Center can always train villagers.</p>";
        body.appendChild(p);
      }
    });
  };

  PANELS.tech = function () {
    openPanel("tech", "TECH \u00B7 AGES", function (body) {
      CF.AGES.forEach(function (a, i) {
        if (i === 0) return;
        var card = document.createElement("div");
        card.className = "card";
        var cur = CF.G.age >= i;
        card.innerHTML = "<h5>" + esc(a.name) + "<small>" + (cur ? "REACHED" : "") + "</small></h5>" +
          "<p>" + (i === 1 ? "Unlocks knights and faster training." : "Unlocks the full roster and stronger units.") + "</p>" +
          costHtml(a.cost);
        var btn = document.createElement("button");
        btn.textContent = cur ? "DONE" : "ADVANCE";
        btn.disabled = cur || CF.G.age < i - 1;
        btn.onclick = function () {
          var r = CF.advanceAge();
          toast(r.ok ? ("Entered " + r.msg) : r.msg, r.ok ? "good" : "bad");
          PANELS.tech();
          refreshTop();
        };
        card.appendChild(btn);
        body.appendChild(card);
      });
      techCards(body);
    });
  };

  function techCards(body) {
    if (!CF.TECHS) return;
    var head = document.createElement("div");
    head.className = "panelHead";
    head.textContent = "UPGRADES";
    body.appendChild(head);
    Object.keys(CF.TECHS).forEach(function (id) {
      var t = CF.TECHS[id];
      var done = CF.hasTech(id);
      var card = document.createElement("div");
      card.className = "card";
      card.innerHTML = "<h5>" + esc(t.name) + "<small>" + (done ? "RESEARCHED" : "") + "</small></h5>" +
        "<p>" + esc(t.effect) + "</p>" + costHtml(t.cost);
      var btn = document.createElement("button");
      btn.textContent = done ? "DONE" : "RESEARCH";
      btn.disabled = done;
      btn.onclick = function () {
        var r = CF.research(id);
        toast(r.msg, r.ok ? "good" : "bad");
        PANELS.tech();
        refreshTop();
      };
      card.appendChild(btn);
      body.appendChild(card);
    });
  }

  PANELS.map = function () {
    openPanel("map", "MAP \u00B7 OBJECTIVES", function (body) {
      var card = document.createElement("div");
      card.className = "card";
      card.innerHTML = "<h5>Destroy the enemy Town Center</h5><p>Their base sits east. Scout it, then hit it with a mixed army. Spears beat cavalry, cavalry beats archers, archers beat infantry.</p>";
      var btn = document.createElement("button");
      btn.textContent = "CENTER ON MY BASE";
      btn.onclick = function () {
        var tc = CF.G.ents.filter(function (e) { return e.team === 0 && e.type === "towncenter"; })[0];
        if (tc) { camTarget.set(tc.x, 0, tc.y); }
        closePanel();
      };
      card.appendChild(btn);
      body.appendChild(card);

      var card2 = document.createElement("div");
      card2.className = "card";
      var en = CF.G.ents.filter(function (e) { return e.team === 1; }).length;
      card2.innerHTML = "<h5>Enemy</h5><p>" + en + " enemy units and structures visible on the field.</p>";
      var btn2 = document.createElement("button");
      btn2.textContent = "CENTER ON ENEMY";
      btn2.onclick = function () {
        var tc = CF.G.ents.filter(function (e) { return e.team === 1 && e.type === "towncenter"; })[0];
        if (tc) { camTarget.set(tc.x, 0, tc.y); }
        closePanel();
      };
      card2.appendChild(btn2);
      body.appendChild(card2);
    });
  };

  PANELS.menu = function () {
    openPanel("menu", "MENU", function (body) {
      var s = CF.G.stats;
      var card = document.createElement("div");
      card.className = "card";
      card.innerHTML = "<h5>Run stats</h5><p>Gathered " + fmt(s.gathered) + " \u00B7 Trained " + s.trained +
        " \u00B7 Killed " + s.killed + " \u00B7 Built " + s.built + "</p>";
      body.appendChild(card);
      var card2 = document.createElement("div");
      card2.className = "card";
      card2.innerHTML = "<h5>Restart</h5><p>Wipe the map and start a fresh kingdom.</p>";
      var btn = document.createElement("button");
      btn.textContent = "NEW GAME";
      btn.onclick = function () { startGame(); closePanel(); };
      card2.appendChild(btn);
      body.appendChild(card2);
    });
  };

  function setupDock() {
    document.querySelectorAll(".dbtn").forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute("data-k");
        if (panelKey === k) { closePanel(); return; }
        if (PANELS[k]) PANELS[k]();
      };
    });
    $("pclose").onclick = closePanel;
  }

  /* ---------- minimap ---------- */
  function drawMinimap() {
    var cv = $("minimap");
    var ctx = cv.getContext("2d");
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#101a12";
    ctx.fillRect(0, 0, W, H);
    if (!CF.G) return;
    var s = W / CF.WORLD;
    CF.G.ents.forEach(function (e) {
      if (e.dead) return;
      if (e.kind === "node") {
        ctx.fillStyle = e.res === "wood" ? "#2e6b34" : e.res === "gold" ? "#e8c44a" :
          e.res === "stone" ? "#8d95a3" : "#b85a4a";
        ctx.fillRect(e.x * s - 1, e.y * s - 1, 2.5, 2.5);
      } else if (e.kind === "building") {
        var d = CF.BUILDINGS[e.type];
        ctx.fillStyle = e.team === 0 ? "#4f9cf0" : "#e05252";
        ctx.fillRect(e.x * s - d.w, e.y * s - d.h, d.w * 2, d.h * 2);
      } else {
        ctx.fillStyle = e.team === 0 ? "#8fd0ff" : "#ff8f8f";
        ctx.fillRect(e.x * s - 1.5, e.y * s - 1.5, 3, 3);
      }
    });
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 1;
    var vx = camTarget.x * s, vy = camTarget.z * s;
    var vw = (camDist * 0.62) * s, vh = vw * 0.62;
    ctx.strokeRect(vx - vw / 2, vy - vh / 2, vw, vh);
  }

  /* ===================== LOOP ===================== */
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    var dt = Math.min(0.1, (ts - lastT) / 1000);
    lastT = ts;
    if (running && CF.G) {
      CF.tick(dt);
      syncMeshes();
      refreshTop();
      drawMinimap();
      fogAcc += dt;
      if (fogAcc > 0.25) { fogAcc = 0; updateFogTexture(); }
      if (CF.G.over) endGame(CF.G.over);
    }
    updateCamera();
    if (renderer) renderer.render(scene, camera);
  }

  function endGame(which) {
    if (running === false) return;
    running = false;
    var b = $("banner");
    $("bannerText").textContent = which === "win"
      ? "The enemy Town Center is rubble. The kingdom is yours. Final time " + clockStr(CF.G.t) + "."
      : "Your Town Center has fallen. The enemy holds the field. Time survived " + clockStr(CF.G.t) + ".";
    $("bannerBtn").textContent = which === "win" ? "FORGE AGAIN" : "TRY AGAIN";
    b.classList.add("on");
  }

  /* ===================== BOOT ===================== */
  function startGame() {
    if (!THREE) { $("bannerText").textContent = "three.js failed to load. Check your connection and reload."; return; }
    for (var id in meshes) { scene.remove(meshes[id]); }
    meshes = {};
    CF.boot();
    camTarget.set(CF.G.ents.filter(function (e) { return e.team === 0 && e.type === "towncenter"; })[0].x, 0,
      CF.G.ents.filter(function (e) { return e.team === 0 && e.type === "towncenter"; })[0].y);
    CF.G.sel = [];
    syncMeshes();
    refreshTop();
    refreshSel();
    $("banner").classList.remove("on");
    running = true;
    lastT = 0;
  }

  function main() {
    if (!window.THREE) {
      $("bannerText").textContent = "Could not load three.js. Reload the page.";
      return;
    }
    initGL();
    setupInput();
    setupDock();
    $("bannerBtn").onclick = startGame;
    updateCamera();
    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main);
  else main();

  window.CFV = {
    start: startGame,
    toast: toast,
    camTarget: function () { return camTarget; },
    panel: function () { return panelKey; },
    openPanel: function (k) { if (PANELS[k]) PANELS[k](); },
    setFollow: function (id) { followId = id || null; return followId; },
    follow: function () { return followId; },
    followTarget: function () { return { x: camTarget.x, z: camTarget.z }; },
    ring: function () { return { open: ringState.open, wx: ringState.wx, wz: ringState.wz, n: ringState.n }; },
    openRingAt: function (x, z) {
      var v = new THREE.Vector3(x, 0, z).project(camera);
      var cx = (v.x * 0.5 + 0.5) * window.innerWidth;
      var cy = (-v.y * 0.5 + 0.5) * window.innerHeight;
      openBuildRing(x, z, cx, cy);
      return { open: ringState.open, wx: ringState.wx, wz: ringState.wz, n: ringState.n };
    },
    closeRing: closeBuildRing,
    camDist: function (d) { if (d) { camDist = d; clampCam(); } return camDist; }
  };
})();
