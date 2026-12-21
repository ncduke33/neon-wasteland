/* CASTLE FORGER :: render layer
   three.js world, terrain, lighting, meshes, camera and pointer input. */
(function () {
  var CFV = window.CFV = {};
  var T = THREE;
  var scene, camera, renderer, stage;
  var meshes = {}, selRings = [], ghost = null, ghostOk = true;
  var fogMesh = null, fogCanvas = null, fogTex = null, fogAcc = 0;
  var sun = null;
  var cam = { tx: 0, tz: 0, dist: 150, pitch: 0.92 };
  var dragBox = null, dragging = false, dragStart = null, dragNow = null;
  var panning = false, panLast = null, pointers = {}, lastPtrType = "mouse";
  var TEAM = [0x2f5fae, 0xb03a2e];

  CFV.TEAM = TEAM;

  function std(color, rough, metal) {
    return new T.MeshStandardMaterial({
      color: color,
      roughness: rough === undefined ? 0.85 : rough,
      metalness: metal === undefined ? 0.02 : metal
    });
  }
  function boxMesh(w, h, d, color, x, y, z, rough) {
    var m = new T.Mesh(new T.BoxGeometry(w, h, d), std(color, rough));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function coneMesh(r, h, seg, color, x, y, z) {
    var m = new T.Mesh(new T.ConeGeometry(r, h, seg), std(color, 0.9));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function cylMesh(r, h, color, x, y, z) {
    var m = new T.Mesh(new T.CylinderGeometry(r, r, h, 10), std(color, 0.9));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  function terrainH(x, z) {
    return Math.sin(x * 0.013) * Math.cos(z * 0.011) * 0.55 + Math.sin(x * 0.041 + 1.7) * 0.16;
  }

  /* ---------- procedural textures ---------- */
  function groundTexture() {
    var c = document.createElement("canvas");
    c.width = c.height = 512;
    var g = c.getContext("2d");
    g.fillStyle = "#5a9c3c"; g.fillRect(0, 0, 512, 512);
    var i, x, y, v, r;
    for (i = 0; i < 5200; i++) {
      x = Math.random() * 512; y = Math.random() * 512; v = Math.random();
      g.fillStyle = v > 0.80 ? "rgba(140,204,104,0.26)"
        : v > 0.62 ? "rgba(96,164,70,0.24)"
        : v > 0.34 ? "rgba(56,116,44,0.30)"
        : "rgba(92,142,66,0.18)";
      r = 1 + Math.random() * 3.2;
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    g.strokeStyle = "rgba(156,214,116,0.26)"; g.lineWidth = 1;
    for (i = 0; i < 3200; i++) {
      x = Math.random() * 512; y = Math.random() * 512;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() * 3 - 1.5), y - 2 - Math.random() * 3); g.stroke();
    }
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(10, 10);
    t.anisotropy = 8;
    if ("colorSpace" in t && T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  /* ---------- world ---------- */
  CFV.init = function (stageEl) {
    stage = stageEl;
    var W = CF.WORLD;

    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(stage.clientWidth || 360, stage.clientHeight || 640);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    if ("toneMapping" in renderer) {
      /* photoreal pass: ACES filmic response so HDRI highlights roll off like a camera */
      renderer.toneMapping = (T.ACESFilmicToneMapping !== undefined) ? T.ACESFilmicToneMapping : T.NoToneMapping;
      renderer.toneMappingExposure = 1.05;
    }
    if ("outputColorSpace" in renderer && T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace;
    stage.appendChild(renderer.domElement);

    scene = new T.Scene();
    scene.background = new T.Color(0xa9c3d6);
    scene.fog = new T.Fog(0xb9d29b, W * 0.80, W * 1.9);

    camera = new T.PerspectiveCamera(46, (stage.clientWidth || 360) / (stage.clientHeight || 640), 0.5, 2400);

    scene.add(new T.HemisphereLight(0xfff2d6, 0x4e7233, 0.70));
    scene.add(new T.AmbientLight(0xc6c39a, 0.22));
    sun = new T.DirectionalLight(0xffe9bd, 1.22);
    sun.position.set(-W * 0.42, W * 0.72, W * 0.30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    var d = W * 0.62;
    sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
    sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = W * 2.2;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.6;
    scene.add(sun);
    scene.add(sun.target);

    /* ---------- PHOTOREAL PASS ----------
       CC0 Poly Haven: image-based lighting from a real HDR sky, plus PBR ground
       maps (diffuse / normal / roughness) so the terrain is lit like a photograph. */
    var PHOTO = "../assets/photo/";
    var photoTex = new T.TextureLoader();
    var photoReady = { sky: false, ground: false };

    function setRepeat(t, n) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(n, n);
      t.anisotropy = 8;
      return t;
    }

    function loadPhotoSky() {
      var RL = window.RGBELoader || (T && T.RGBELoader);
      if (!RL) { console.warn("no RGBELoader, keeping flat sky"); return; }
      new RL().load(PHOTO + "cf_sky.hdr", function (hdr) {
        hdr.mapping = T.EquirectangularReflectionMapping;
        scene.environment = hdr;
        scene.background = hdr;
        scene.fog = null;
        photoReady.sky = true;
        if (window.CFV) CFV.photoState = photoReady;
      }, undefined, function (e) { console.warn("sky failed", e); });
    }

    function loadPhotoGround(mat) {
      function one(file, slot, srgb) {
        photoTex.load(PHOTO + file, function (t) {
          setRepeat(t, 26);
          if (srgb && T.SRGBColorSpace && "colorSpace" in t) t.colorSpace = T.SRGBColorSpace;
          else if (srgb && t.encoding !== undefined && T.sRGBEncoding !== undefined) t.encoding = T.sRGBEncoding;
          mat[slot] = t;
          mat.needsUpdate = true;
          if (slot === "map") { photoReady.ground = true; if (window.CFV) CFV.photoState = photoReady; }
        }, undefined, function () {});
      }
      one("grass_diff.jpg", "map", true);
      one("grass_nor.jpg", "normalMap", false);
      one("grass_rough.jpg", "roughnessMap", false);
      mat.roughness = 0.95;
      mat.metalness = 0;
      mat.vertexColors = false;
      /* Poly Haven scans are real-world grass, which skews dry brown.
         Keep the photographic detail, grade it toward living green. */
      mat.color = new T.Color(0.74, 1.55, 0.60);
      mat.needsUpdate = true;
    }

    /* ground: textured, gently undulating, vertex coloured */
    var seg = 110;
    var geo = new T.PlaneGeometry(W, W, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = [];
    var base = new T.Color();
    for (var i = 0; i < pos.count; i++) {
      var px = pos.getX(i), pz = pos.getZ(i);
      var h = Math.sin(px * 0.013) * Math.cos(pz * 0.011) * 0.55
            + Math.sin(px * 0.041 + 1.7) * 0.16;
      pos.setY(i, h);
      var tint = 0.82 + 0.18 * (Math.sin(px * 0.05) * 0.5 + 0.5) * (Math.cos(pz * 0.06) * 0.5 + 0.5);
      var warm = 0.5 + 0.5 * Math.sin(px * 0.021 + 2.1) * Math.cos(pz * 0.017);
      base.setRGB((0.26 + 0.05 * warm) * tint, (0.58 - 0.02 * warm) * tint, (0.20 + 0.02 * warm) * tint);
      colors.push(base.r, base.g, base.b);
    }
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var groundMat = new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0, color: 0xffffff });
    loadPhotoGround(groundMat);
    var ground = new T.Mesh(geo, groundMat);
    ground.position.set(W / 2, 0, W / 2);
    ground.receiveShadow = true;
    scene.add(ground);
    loadPhotoSky();

    /* fog of war overlay */
    fogCanvas = document.createElement("canvas");
    fogCanvas.width = CF.GRID * 2; fogCanvas.height = CF.GRID * 2;
    fogTex = new T.CanvasTexture(fogCanvas);
    fogTex.magFilter = T.LinearFilter; fogTex.minFilter = T.LinearFilter;
    fogMesh = new T.Mesh(new T.PlaneGeometry(W, W),
      new T.MeshBasicMaterial({ map: fogTex, transparent: true, depthWrite: false, opacity: 1 }));
    fogMesh.rotation.x = -Math.PI / 2;
    fogMesh.position.set(W / 2, 6, W / 2);
    scene.add(fogMesh);

    /* countryside dressing: hedgerow bushes, field stones, wildflowers */
    dressGroup = new T.Group();
    scene.add(dressGroup);
    (function scatter() {
      var rng = (function () { var q = 9137; return function () { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; }; })();
      var bushA = std(0x3f6b2e, 0.95), bushB = std(0x517f38, 0.95);
      var rock = std(0x8f8a7a, 0.95);
      var flA = std(0xd9b44a, 0.9), flB = std(0xc25b4a, 0.9);
      for (var i = 0; i < 210; i++) {
        var x = rng() * W, z = rng() * W;
        var y = terrainH(x, z);
        var k = rng(), m;
        if (k < 0.50) {
          m = new T.Mesh(new T.SphereGeometry(0.5 + rng() * 0.45, 7, 5), rng() > 0.5 ? bushA : bushB);
          m.position.set(x, y + 0.34, z); m.scale.y = 0.7;
        } else if (k < 0.82) {
          m = new T.Mesh(new T.DodecahedronGeometry(0.34 + rng() * 0.3), rock);
          m.position.set(x, y + 0.18, z);
        } else {
          m = new T.Mesh(new T.SphereGeometry(0.16 + rng() * 0.1, 6, 5), rng() > 0.5 ? flA : flB);
          m.position.set(x, y + 0.46, z);
        }
        m.castShadow = true; m.receiveShadow = true;
        dressGroup.add(m);
      }
    })();

    /* drag selection outline */
    dragBox = document.createElement("div");
    dragBox.id = "dragbox";
    dragBox.style.cssText = "position:absolute;pointer-events:none;display:none;z-index:40;" +
      "border:2px solid #ffe9a8;background:rgba(255,233,168,0.12);border-radius:3px;" +
      "box-shadow:0 0 0 1px rgba(60,40,20,0.55);" +
      "box-shadow:0 0 12px rgba(141,255,176,0.55),inset 0 0 12px rgba(141,255,176,0.18)";
    stage.appendChild(dragBox);

    bindInput();
    window.addEventListener("resize", resize);
    resize();
    return scene;
  };

  function resize() {
    if (!renderer || !stage) return;
    var w = stage.clientWidth || 360, h = stage.clientHeight || 640;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  CFV.resize = resize;

  CFV.focus = function (x, z) {
    cam.tx = x === undefined ? CF.WORLD / 2 : x;
    cam.tz = z === undefined ? CF.WORLD / 2 : z;
  };
  CFV.zoomBy = function (f) {
    cam.dist = Math.max(48, Math.min(320, cam.dist * f));
  };
  CFV.camera = function () { return camera; };
  CFV.inputMode = function () {
    return { lastPtrType: lastPtrType, coarse: !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches) };
  };
  CFV.scene = function () { return scene; };

  var followId = null, followLerp = 0.14;
  function updateCamera() {
    /* the camera rides with the followed unit, smoothed */
    if (followId) {
      var fe = null;
      try { fe = CF.byId(followId); } catch (e) { fe = null; }
      if (fe) {
        cam.tx += (fe.x - cam.tx) * followLerp;
        cam.tz += (fe.y - cam.tz) * followLerp;
      } else { followId = null; }
    }
    var cy = Math.sin(cam.pitch) * cam.dist;
    var cz = Math.cos(cam.pitch) * cam.dist;
    camera.position.set(cam.tx, cy, cam.tz + cz);
    camera.lookAt(cam.tx, 0, cam.tz);
    if (sun) {
      sun.position.set(cam.tx - CF.WORLD * 0.42, CF.WORLD * 0.72, cam.tz + CF.WORLD * 0.30);
      sun.target.position.set(cam.tx, 0, cam.tz);
      sun.target.updateMatrixWorld();
    }
  }
  CFV.updateCamera = updateCamera;


  /* ===================== RADIAL BUILD MENU (pops at the tapped spot) ===================== */
  var ringEl = null, ringState = { open: false, wx: 0, wz: 0, n: 0 };
  function svg16(inner) { return '<svg viewBox="0 0 16 16">' + inner + '</svg>'; }
  var BUILD_GLYPH = {
    house:      '<path d="M8 2.2L2.2 8.2h2V14h7.6V8.2h2z"/>',
    barracks:   '<path d="M2 14V6.4L8 3l6 3.4V14z"/><path d="M6 14V9.6h4V14"/>',
    tower:      '<path d="M5 14V4.6h6V14z"/><path d="M5 4.6V2.2h2v2.4M9 4.6V2.2h2v2.4"/>',
    lumbercamp: '<path d="M2.6 11h10.8v3H2.6z"/><path d="M3.6 7.6h8.8V11H3.6z"/>',
    miningcamp: '<path d="M2.4 13.6L10.6 5.4"/><path d="M7.8 1.8l6.4 6.4-1.8 1.8-6.4-6.4z"/>',
    wall:       '<path d="M2 6.4h12V14H2z"/><path d="M2 6.4V3.4h2v3M7 6.4V3.4h2v3M12 6.4V3.4h2v3"/>'
  };
  function ringCss() {
    if (document.getElementById("bring-style")) return;
    var st = document.createElement("style");
    st.id = "bring-style";
    st.textContent =
      "#bring{position:fixed;z-index:70;pointer-events:none;transform:translate(-50%,-50%)}" +
      "#bring .rb{position:absolute;width:50px;height:50px;margin:-25px 0 0 -25px;border-radius:50%;" +
      "background:radial-gradient(circle at 34% 28%,#2f5f9e,#16324f 62%,#0d1c2c);border:2px solid #6fa8e8;" +
      "box-shadow:0 4px 14px #000b,inset 0 1px 0 #ffffff33;display:grid;place-items:center;pointer-events:auto;" +
      "cursor:pointer;opacity:0;transform:scale(.4);transition:transform .16s cubic-bezier(.2,1.5,.4,1),opacity .16s}" +
      "#bring.in .rb{opacity:1;transform:scale(1)}" +
      "#bring .rb svg{width:21px;height:21px;fill:#cfe6ff;stroke:#cfe6ff;stroke-width:1.1;stroke-linejoin:round}" +
      "#bring .rb.poor{border-color:#8a4a4a;background:radial-gradient(circle at 34% 28%,#5a2a2a,#2a1414)}" +
      "#bring .rb.poor svg{fill:#d8a0a0;stroke:#d8a0a0}" +
      "#bring .rb b{position:absolute;bottom:-14px;left:50%;transform:translateX(-50%);font:700 8.5px/1 system-ui,sans-serif;" +
      "color:#eaf2ff;text-shadow:0 1px 3px #000;white-space:nowrap}" +
      "#bring .rb i{position:absolute;top:-12px;left:50%;transform:translateX(-50%);font:700 8px/1 system-ui,sans-serif;" +
      "color:#ffd479;text-shadow:0 1px 3px #000;white-space:nowrap;font-style:normal}" +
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
    for (var t in CF.BUILDINGS) { if (t !== "towncenter") types.push(t); }
    if (!types.length) return;
    if (types.length > 8) types = types.slice(0, 8);
    var el = document.createElement("div");
    el.id = "bring";
    el.style.left = Math.round(cx) + "px";
    el.style.top = Math.round(cy) + "px";
    var mark = document.createElement("div"); mark.className = "ringmark"; el.appendChild(mark);
    var R = Math.max(72, Math.min(90, window.innerWidth * 0.2));
    for (var i = 0; i < types.length; i++) {
      (function (type, idx) {
        var d = CF.BUILDINGS[type];
        var a = -Math.PI / 2 + (idx / types.length) * Math.PI * 2;
        var b = document.createElement("div");
        b.className = "rb";
        b.setAttribute("data-build", type);
        var afford = true;
        try { afford = CF.canAfford(d.cost); } catch (e) { afford = true; }
        if (!afford) b.className += " poor";
        b.style.left = Math.round(Math.cos(a) * R) + "px";
        b.style.top = Math.round(Math.sin(a) * R) + "px";
        var costTxt = [];
        for (var k in d.cost) costTxt.push(d.cost[k] + (k === "wood" ? "w" : k === "gold" ? "g" : "s"));
        b.innerHTML = svg16(BUILD_GLYPH[type] || BUILD_GLYPH.house) +
          "<i>" + costTxt.join(" ") + "</i><b>" + d.name + "</b>";
        b.onclick = function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          var res = CF.placeBuilding(type, wx, wz, 0);
          if (window.CFUI) CFUI.toast(res && res.msg ? res.msg : "");
          closeBuildRing();
          if (window.CFUI && CFUI.onSelectChange) CFUI.onSelectChange();
        };
        el.appendChild(b);
      })(types[i], i);
    }
    document.body.appendChild(el);
    requestAnimationFrame(function () { if (el) el.className = "in"; });
    ringState = { open: true, wx: wx, wz: wz, n: types.length };
  }
  CFV.setFollow = function (id) { followId = id || null; return followId; };
  CFV.follow = function () { return followId; };
  CFV.followTarget = function () { return { x: cam.tx, z: cam.tz }; };
  CFV.ring = function () { return { open: ringState.open, wx: ringState.wx, wz: ringState.wz, n: ringState.n }; };
  CFV.closeRing = closeBuildRing;
  CFV.openRingAt = function (x, z) {
    var v = new T.Vector3(x, 0, z).project(camera);
    openBuildRing(x, z, (v.x * 0.5 + 0.5) * window.innerWidth, (-v.y * 0.5 + 0.5) * window.innerHeight);
    return { open: ringState.open, wx: ringState.wx, wz: ringState.wz, n: ringState.n };
  };

  /* ---------- meshes ---------- */
  function teamColor(team) { return TEAM[team] || TEAM[0]; }

  function buildNode(e) {
    var g = new T.Group();
    if (e.res === "wood") {
      g.add(cylMesh(0.45, 3.0, 0x6b4a2c, 0, 1.5, 0));
      g.add(coneMesh(2.3, 3.2, 7, 0x2f6b33, 0, 3.5, 0));
      g.add(coneMesh(1.7, 2.6, 7, 0x3a7d3c, 0, 5.0, 0));
      g.add(coneMesh(1.1, 1.9, 7, 0x46904a, 0, 6.2, 0));
    } else if (e.res === "gold") {
      for (var i = 0; i < 3; i++) {
        var o = new T.Mesh(new T.OctahedronGeometry(0.95 + i * 0.16), std(0xe0b23a, 0.35, 0.65));
        o.position.set((i - 1) * 1.5, 1.0, (i % 2) * 1.1 - 0.5);
        o.rotation.y = i; o.castShadow = true; o.receiveShadow = true;
        g.add(o);
      }
      g.add(cylMesh(2.1, 0.5, 0x6f6350, 0, 0.25, 0));
    } else if (e.res === "stone") {
      for (var j = 0; j < 4; j++) {
        var r = new T.Mesh(new T.DodecahedronGeometry(1.0 + (j % 2) * 0.35), std(0x8b8f96, 0.95));
        r.position.set((j - 1.5) * 1.3, 0.8, ((j % 2) - 0.5) * 1.6);
        r.rotation.set(j, j * 1.7, 0);
        r.castShadow = true; r.receiveShadow = true;
        g.add(r);
      }
    } else {
      for (var k = 0; k < 3; k++) {
        var b = new T.Mesh(new T.SphereGeometry(0.72, 8, 6), std(0xc4433f, 0.85));
        b.position.set((k - 1) * 1.25, 0.7, (k % 2) * 1.2 - 0.6);
        b.castShadow = true; b.receiveShadow = true;
        g.add(b);
      }
      g.add(cylMesh(0.12, 0.7, 0x4a6b32, 0, 0.35, 0));
    }
    return g;
  }

  function buildBuilding(e) {
    var g = new T.Group();
    var tc = teamColor(e.team);
    var WALL = 0xdfd6bd, WALL2 = 0xc9bfa4, ROOF = e.team === 0 ? 0x2f5fb0 : 0x9e2f2a;
    var STONE = 0x9a9a95, STONE2 = 0x7d7d78, WOOD = 0x7a5636;

    switch (e.type) {
      case "towncenter":
        g.add(boxMesh(19, 2.2, 19, STONE, 0, 1.1, 0));
        g.add(boxMesh(15, 7, 15, WALL, 0, 5.6, 0));
        g.add(boxMesh(15.6, 0.7, 15.6, WALL2, 0, 9.2, 0));
        var roof = coneMesh(12.4, 6.2, 4, ROOF, 0, 12.6, 0);
        roof.rotation.y = Math.PI / 4;
        g.add(roof);
        var cx;
        for (var i = 0; i < 4; i++) {
          cx = [[-7.4, -7.4], [7.4, -7.4], [-7.4, 7.4], [7.4, 7.4]][i];
          g.add(cylMesh(1.9, 10.5, STONE2, cx[0], 5.25, cx[1]));
          g.add(coneMesh(2.6, 3.4, 8, ROOF, cx[0], 12.2, cx[1]));
        }
        g.add(boxMesh(0.4, 6, 0.4, WOOD, 0, 15, 0));
        var flag = boxMesh(3.4, 1.9, 0.14, tc, 1.8, 17.2, 0);
        g.add(flag);
        g.add(boxMesh(2.6, 4.2, 0.35, 0x5a3d22, 0, 2.6, 9.6));
        break;
      case "house":
        g.add(boxMesh(8.4, 1.0, 8.4, STONE2, 0, 0.5, 0));
        g.add(boxMesh(7.2, 4.4, 7.2, WALL, 0, 3.2, 0));
        var hr = coneMesh(5.6, 3.4, 4, ROOF, 0, 7.0, 0);
        hr.rotation.y = Math.PI / 4;
        g.add(hr);
        g.add(boxMesh(0.3, 2.6, 0.3, 0x4a3520, 1.6, 8.4, 1.2));
        g.add(boxMesh(1.4, 2.2, 0.25, 0x5a3d22, 0, 2.1, 3.65));
        break;
      case "barracks":
        g.add(boxMesh(15, 1.0, 12, STONE2, 0, 0.5, 0));
        g.add(boxMesh(13.6, 4.8, 10.6, WALL, 0, 3.4, 0));
        g.add(boxMesh(14.2, 0.6, 11.2, WALL2, 0, 6.1, 0));
        g.add(boxMesh(11.5, 3.2, 8.6, ROOF, 0, 8.0, 0));
        g.add(boxMesh(0.35, 5.5, 0.35, WOOD, -5.4, 9.6, 4.2));
        g.add(boxMesh(2.8, 1.6, 0.12, tc, -4.0, 11.4, 4.2));
        g.add(boxMesh(2.4, 3.0, 0.3, 0x5a3d22, 0, 2.5, 5.4));
        break;
      case "tower":
        g.add(cylMesh(3.4, 1.2, STONE2, 0, 0.6, 0));
        g.add(cylMesh(2.8, 9.5, STONE, 0, 5.4, 0));
        g.add(cylMesh(3.2, 0.8, STONE2, 0, 10.4, 0));
        g.add(coneMesh(3.6, 4.0, 8, ROOF, 0, 12.6, 0));
        g.add(boxMesh(0.3, 3.0, 0.3, WOOD, 0, 16.0, 0));
        g.add(boxMesh(2.2, 1.2, 0.1, tc, 1.1, 17.2, 0));
        break;
      case "wall":
        g.add(boxMesh(3.7, 2.9, 3.7, STONE, 0, 1.45, 0, 0.95));
        g.add(boxMesh(3.9, 0.5, 3.9, STONE2, 0, 3.05, 0));
        g.add(boxMesh(3.0, 0.9, 3.0, STONE2, 0, 3.7, 0));
        break;
      case "farm":
        g.add(boxMesh(7.6, 0.4, 7.6, 0x6b5334, 0, 0.2, 0));
        for (var r2 = -2; r2 <= 2; r2++) {
          g.add(boxMesh(7.0, 0.5, 0.5, 0x7fa64a, 0, 0.62, r2 * 1.4));
        }
        g.add(boxMesh(0.3, 2.2, 0.3, WOOD, 3.2, 1.1, 3.2));
        break;
      case "lumbercamp":
        g.add(boxMesh(6.4, 3.4, 5.4, WALL, 0, 2.7, 0));
        g.add(boxMesh(7.2, 1.6, 6.2, ROOF, 0, 5.0, 0));
        g.add(cylMesh(0.55, 5.0, 0x6b4a2c, -3.6, 1.0, 2.0).rotateZ(1.2) || cylMesh(0.55, 5.0, 0x6b4a2c, -3.6, 1.0, 2.0));
        g.add(cylMesh(0.5, 4.2, 0x7a5636, -4.4, 0.6, 2.4));
        break;
      case "miningcamp":
        g.add(boxMesh(6.0, 3.2, 5.2, WALL, 0, 2.6, 0));
        g.add(boxMesh(6.8, 1.5, 6.0, ROOF, 0, 4.8, 0));
        g.add(boxMesh(2.2, 1.4, 2.2, STONE2, 3.2, 0.7, 1.6));
        g.add(boxMesh(1.4, 1.0, 1.4, STONE, 3.6, 1.9, 1.2));
        break;
      default:
        g.add(boxMesh(6, 3.4, 6, WALL, 0, 1.7, 0));
        g.add(boxMesh(7, 1.6, 7, ROOF, 0, 4.2, 0));
    }

    /* construction scaffold */
    if (e.progress !== undefined && e.progress < 1) {
      g.traverse(function (o) {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.material.transparent = true;
          o.material.opacity = 0.45;
        }
      });
    }
    g.userData.team = e.team;
    return g;
  }

  function limb(w, h, d, color, x, y, z, rough) {
    var m = boxMesh(w, h, d, color, x, y, z, rough);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  function humanoid(o) {
    var g = new T.Group();
    var skin = o.skin || 0xd0a273, cloth = o.cloth;
    var legs = o.legs || 0x4a3826;
    g.add(limb(0.27, 0.88, 0.27, legs, -0.19, 0.44, 0));
    g.add(limb(0.27, 0.88, 0.27, legs, 0.19, 0.44, 0));
    var torso = new T.Mesh(new T.CylinderGeometry(0.33, 0.44, 0.98, 9), std(cloth, 0.92));
    torso.position.y = 1.34; g.add(torso);
    g.add(limb(0.8, 0.13, 0.64, 0x4a3520, 0, 0.93, 0));
    g.add(limb(0.21, 0.82, 0.21, o.sleeve || cloth, -0.43, 1.36, 0));
    g.add(limb(0.21, 0.82, 0.21, o.sleeve || cloth, 0.43, 1.36, 0));
    g.add(limb(0.19, 0.19, 0.19, skin, -0.43, 0.94, 0));
    g.add(limb(0.19, 0.19, 0.19, skin, 0.43, 0.94, 0));
    g.add(limb(0.17, 0.15, 0.17, skin, 0, 1.86, 0));
    var head = new T.Mesh(new T.SphereGeometry(0.28, 12, 10), std(skin));
    head.position.y = 2.06; g.add(head);
    if (o.helmet) {
      var hm = new T.Mesh(new T.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), std(o.helmet, 0.5, 0.45));
      hm.position.y = 2.07; g.add(hm);
    }
    if (o.crest) g.add(coneMesh(0.1, 0.44, 6, o.crest, 0, 2.44, 0));
    if (o.horns) {
      var hl = coneMesh(0.08, 0.42, 6, 0xe8dfc8, -0.22, 2.28, 0); hl.rotation.z = 0.5; g.add(hl);
      var hr = coneMesh(0.08, 0.42, 6, 0xe8dfc8, 0.22, 2.28, 0); hr.rotation.z = -0.5; g.add(hr);
    }
    if (o.cape) {
      var cp = new T.Mesh(new T.PlaneGeometry(0.82, 1.15),
        new T.MeshStandardMaterial({ color: o.cape, side: T.DoubleSide, roughness: 0.95 }));
      cp.position.set(0, 1.32, -0.35); cp.rotation.x = 0.18; g.add(cp);
    }
    if (o.shield) {
      var sh = new T.Mesh(new T.CylinderGeometry(0.44, 0.44, 0.1, 14), std(o.shield, 0.7));
      sh.rotation.x = Math.PI / 2; sh.position.set(-0.54, 1.3, 0.12); g.add(sh);
      var boss = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), std(0xb8a878, 0.4, 0.5));
      boss.position.set(-0.54, 1.3, 0.2); g.add(boss);
    }
    return g;
  }

  function creatureGriffin(e) {
    var g = new T.Group();
    var c = e.team === 0 ? 0xc9a34c : 0xb8863a;
    var body = new T.Mesh(new T.SphereGeometry(0.78, 12, 10), std(c, 0.9));
    body.scale.set(1.5, 0.86, 0.92); body.position.y = 1.55; g.add(body);
    var neck = new T.Mesh(new T.CylinderGeometry(0.24, 0.32, 0.8, 8), std(c, 0.9));
    neck.position.set(0.85, 2.0, 0); neck.rotation.z = -0.5; g.add(neck);
    var head = new T.Mesh(new T.SphereGeometry(0.3, 10, 8), std(0xe8e2d0, 0.85));
    head.position.set(1.25, 2.3, 0); g.add(head);
    g.add(coneMesh(0.1, 0.4, 6, 0xe0a33a, 1.55, 2.26, 0)).rotation.z = -Math.PI / 2;
    var wl = new T.Mesh(new T.PlaneGeometry(1.5, 1.9), new T.MeshStandardMaterial({ color: c, side: T.DoubleSide, roughness: 0.95 }));
    wl.position.set(-0.1, 2.05, -0.75); wl.rotation.set(0.4, 0.3, 0.2); g.add(wl);
    var wr = wl.clone(); wr.position.z = 0.75; wr.rotation.set(0.4, -0.3, -0.2); g.add(wr);
    g.add(limb(0.16, 0.7, 0.16, 0xd8b45a, -0.35, 0.4, -0.3));
    g.add(limb(0.16, 0.7, 0.16, 0xd8b45a, 0.35, 0.4, -0.3));
    return g;
  }

  function creatureMinotaur(e) {
    var g = new T.Group();
    var hide = e.team === 0 ? 0x6b4a2c : 0x5a3324;
    g.add(limb(0.34, 0.9, 0.34, hide, -0.26, 0.45, 0));
    g.add(limb(0.34, 0.9, 0.34, hide, 0.26, 0.45, 0));
    var torso = new T.Mesh(new T.CylinderGeometry(0.52, 0.66, 1.2, 9), std(hide, 0.95));
    torso.position.y = 1.5; g.add(torso);
    g.add(limb(0.26, 0.9, 0.26, hide, -0.6, 1.5, 0));
    g.add(limb(0.26, 0.9, 0.26, hide, 0.6, 1.5, 0));
    var head = new T.Mesh(new T.SphereGeometry(0.34, 10, 8), std(hide, 0.95));
    head.position.y = 2.34; g.add(head);
    var hl = coneMesh(0.1, 0.5, 6, 0xe8dfc8, -0.28, 2.52, 0); hl.rotation.z = 0.55; g.add(hl);
    var hr = coneMesh(0.1, 0.5, 6, 0xe8dfc8, 0.28, 2.52, 0); hr.rotation.z = -0.55; g.add(hr);
    g.add(limb(0.12, 2.6, 0.12, 0x6b4a2c, 0.72, 1.5, 0.1));
    return g;
  }

  function creatureDragon(e) {
    var g = new T.Group();
    var c = e.team === 0 ? 0x4a6b3a : 0x6b3a2a;
    var body = new T.Mesh(new T.SphereGeometry(0.9, 12, 10), std(c, 0.9));
    body.scale.set(1.6, 0.9, 1.0); body.position.y = 1.9; g.add(body);
    var neck = new T.Mesh(new T.CylinderGeometry(0.26, 0.4, 1.3, 8), std(c, 0.9));
    neck.position.set(1.05, 2.55, 0); neck.rotation.z = -0.55; g.add(neck);
    var head = new T.Mesh(new T.BoxGeometry(0.7, 0.42, 0.44), std(c, 0.9));
    head.position.set(1.62, 3.0, 0); g.add(head);
    g.add(coneMesh(0.09, 0.34, 6, 0xe8dfc8, 1.5, 3.28, -0.16)).rotation.z = 0.3;
    var tail = new T.Mesh(new T.CylinderGeometry(0.1, 0.34, 1.9, 8), std(c, 0.9));
    tail.position.set(-1.3, 1.6, 0); tail.rotation.z = 1.15; g.add(tail);
    var wl = new T.Mesh(new T.PlaneGeometry(2.0, 2.3), new T.MeshStandardMaterial({ color: c, side: T.DoubleSide, roughness: 0.92, transparent: true, opacity: 0.94 }));
    wl.position.set(-0.1, 2.5, -1.0); wl.rotation.set(0.35, 0.35, 0.25); g.add(wl);
    var wr = wl.clone(); wr.position.z = 1.0; wr.rotation.set(0.35, -0.35, -0.25); g.add(wr);
    g.add(limb(0.18, 0.85, 0.18, c, -0.4, 0.45, -0.4));
    g.add(limb(0.18, 0.85, 0.18, c, 0.4, 0.45, -0.4));
    return g;
  }

  /* ---------- KayKit adventurer models replace the box-built people ---------- */
  var CHAR_MODELS = {};
  /* Quaternius Ultimate Modular Men/Women (CC0). Human 7-head proportions
     instead of the chunky 4-head KayKit build, and enough distinct outfits
     that every unit type reads as its own character instead of four of them
     sharing one Knight model. Each entry is a list so a type can vary. */
  var CHAR_FILES = {
    villager:  ["Farmer", "WorkerW"],
    spearman:  ["Soldier", "AdventurerM"],
    archer:    ["AdventurerW", "Witch"],
    knight:    ["AdventurerM", "Medieval"],
    chieftain: ["King"],
    champion:  ["Medieval", "AdventurerM"],
    paladin:   ["Witch", "Medieval"]
  };
  var charsAsked = false;

  function normalizeChar(root, targetH) {
    var bb = new T.Box3().setFromObject(root);
    var size = new T.Vector3(); bb.getSize(size);
    var s = targetH / Math.max(0.0001, size.y);
    root.scale.setScalar(s);
    bb = new T.Box3().setFromObject(root);
    root.position.x -= (bb.min.x + bb.max.x) / 2;
    root.position.z -= (bb.min.z + bb.max.z) / 2;
    root.position.y -= bb.min.y;
    return root;
  }

  function pickChar(unitType) {
    var list = CHAR_FILES[unitType];
    if (!list) return null;
    if (typeof list === "string") list = [list];
    var have = [];
    for (var i = 0; i < list.length; i++) if (CHAR_MODELS[list[i]]) have.push(list[i]);
    if (!have.length) return null;
    return have[Math.floor(Math.random() * have.length)];
  }

  function applyCharModel(g, unitType) {
    var key = pickChar(unitType);
    var src = key ? CHAR_MODELS[key] : null;
    if (!src || !g || g.userData.charSwapped) return false;
    /* drop the procedural body, keep the team light pool under the unit */
    for (var i = g.children.length - 1; i >= 0; i--) {
      if (!g.children[i].userData.isGlow) g.remove(g.children[i]);
    }
    var c = src.clone(true);
    c.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    g.add(normalizeChar(c, 1.9));
    g.userData.charSwapped = 1;
    return true;
  }

  function applyAllCharModels() {
    if (!scene) return;
    var n = 0;
    scene.traverse(function (o) {
      if (o.userData && o.userData.unitType && !o.userData.charSwapped) {
        if (applyCharModel(o, o.userData.unitType)) n++;
      }
    });
    return n;
  }

  function loadChars() {
    if (charsAsked) return;
    charsAsked = true;
    var GL = window.GLTFLoader;
    if (!GL) { if (window.console) console.warn("char loader unavailable"); return; }
    var loader = new GL();
    var names = ["Farmer", "WorkerW", "Soldier", "AdventurerM", "AdventurerW",
                 "Witch", "King", "Medieval"];
    var left = names.length;
    function done() { if (--left === 0) applyAllCharModels(); }
    names.forEach(function (nm) {
      loader.load("assets/chars2/" + nm + ".glb", function (gltf) {
        CHAR_MODELS[nm] = gltf.scene;
        done();
      }, undefined, function (err) {
        if (window.console) console.warn("char load failed", nm, err && err.message);
        done();
      });
    });
  }
  CFV.chars = function () { return CHAR_MODELS; };
  CFV.charMap = function () { return CHAR_FILES; };

  function buildUnit(e) {
    var g = new T.Group();
    var tc = teamColor(e.team);
    var cloth = e.team === 0 ? 0x2f5fb0 : 0xb03a2e;
    /* light pool under the unit - team colour, additive so it glows on the grass */
    var glowCol = e.team === 0 ? 0x4f8cff : 0xff6a3d;
    var glow = new T.Mesh(new T.CircleGeometry(0.66, 22),
      new T.MeshBasicMaterial({ color: glowCol, transparent: true, opacity: 0.38,
        blending: T.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.03;
    glow.userData.isGlow = 1;
    g.add(glow);
    g.userData.unitType = e.type;
    if (e.type === "griffin") g.add(creatureGriffin(e));
    else if (e.type === "minotaur") g.add(creatureMinotaur(e));
    else if (e.type === "dragon") g.add(creatureDragon(e));
    else if (e.type === "villager") {
      var v = humanoid({ cloth: 0x9c7a4e, sleeve: 0x8a6a40, legs: 0x4a3826, helmet: 0 });
      g.add(v);
      var axe = limb(0.11, 1.05, 0.11, 0x6b4a2c, 0.5, 1.15, 0.12);
      axe.rotation.z = -0.35; g.add(axe);
      g.add(limb(0.34, 0.24, 0.1, 0x8a939c, 0.66, 1.6, 0.12));
    } else if (e.type === "archer") {
      g.add(humanoid({ cloth: cloth, sleeve: 0x3a5a2a, legs: 0x3f3324, helmet: 0x6b6b60, crest: 0x2f6b33 }));
      var bow = new T.Mesh(new T.TorusGeometry(0.58, 0.06, 6, 14, Math.PI * 1.3), std(0x6b4a2c));
      bow.position.set(0.52, 1.35, 0.22); bow.rotation.y = Math.PI / 2; g.add(bow);
      g.add(limb(0.05, 1.0, 0.05, 0xe8e0c8, 0.52, 1.35, 0.22));
    } else if (e.type === "knight") {
      g.add(humanoid({ cloth: cloth, sleeve: cloth, legs: 0x8a939c, helmet: 0xb9c2cc,
        crest: tc, cape: cloth, shield: cloth }));
      g.add(limb(0.13, 3.0, 0.13, 0x8a939c, 0.62, 1.9, 0.14));
      g.add(coneMesh(0.14, 0.42, 6, 0xcfd6dd, 0.62, 3.5, 0.14));
    } else if (e.type === "chieftain") {
      g.add(humanoid({ cloth: 0x6b3a2a, sleeve: 0x5a2f22, legs: 0x3f2a1c,
        helmet: 0x8a7a5a, horns: true, cape: 0x8a6a3c, shield: 0x7a5230 }));
      var ca = limb(0.13, 1.5, 0.13, 0x5a3d22, 0.6, 1.3, 0.14);
      ca.rotation.z = -0.3; g.add(ca);
      g.add(limb(0.42, 0.34, 0.12, 0x9aa3ac, 0.78, 1.85, 0.14));
    } else if (e.type === "champion") {
      g.add(humanoid({ cloth: cloth, sleeve: 0x8a939c, legs: 0x8a939c,
        helmet: 0xb9c2cc, crest: 0xe8d98a, cape: cloth, shield: 0xcfd6dd }));
      g.add(limb(0.12, 1.7, 0.12, 0xd8dde2, 0.6, 1.5, 0.14));
      g.add(limb(0.3, 0.12, 0.12, 0x8a6a3c, 0.6, 0.72, 0.14));
    } else if (e.type === "paladin") {
      g.add(humanoid({ cloth: 0xd8d2bc, sleeve: 0xb9c2cc, legs: 0x8a939c,
        helmet: 0xe8e2c8, crest: 0xc8a24a, cape: tc, shield: 0xc8a24a }));
      g.add(limb(0.14, 3.2, 0.14, 0xd8dde2, 0.64, 2.0, 0.14));
      g.add(coneMesh(0.16, 0.5, 6, 0xe8d98a, 0.64, 3.72, 0.14));
    } else {
      g.add(humanoid({ cloth: cloth, sleeve: cloth, legs: 0x4a3826, helmet: 0x8a8a80, crest: tc }));
      g.add(limb(0.12, 2.8, 0.12, 0x8a6a3c, 0.52, 1.6, 0.12));
      g.add(coneMesh(0.18, 0.5, 6, 0xcfd6dd, 0.52, 3.1, 0.12));
    }
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

    /* swap in the real character model if it has finished loading.
       applyCharModel keeps the team light pool and returns false until then. */
    applyCharModel(g, e.type);

    /* health bar */
    var bar = new T.Group();
    var bg = new T.Mesh(new T.PlaneGeometry(1.7, 0.26), new T.MeshBasicMaterial({ color: 0x2a1d12, transparent: true, opacity: 0.85 }));
    var fg = new T.Mesh(new T.PlaneGeometry(1.6, 0.17), new T.MeshBasicMaterial({ color: 0x4caf50 }));
    fg.position.z = 0.01;
    bar.add(bg); bar.add(fg);
    bar.position.y = 2.9;
    bar.visible = false;
    bar.userData.fill = fg;
    g.add(bar);
    g.userData.bar = bar;
    g.userData.team = e.team;
    return g;
  }

  /* ---------- CC0 model library (Quaternius, via poly.pizza) ---------- */
  var MODELS = {};
  var TILEW = 4;
  function buildingFromModel(e) {
    var src = MODELS[e.type];
    if (!src) return null;
    var g = new T.Group();
    var m = src.clone(true);
    var bb = new T.Box3().setFromObject(m);
    var size = new T.Vector3(); bb.getSize(size);
    var d = (CF.BUILDINGS && CF.BUILDINGS[e.type]) || { w: 2, h: 2 };
    var want = d.w * TILEW * 0.98;
    var span = Math.max(size.x, size.z) || 1;
    var sc = want / span;
    m.scale.setScalar(sc);
    bb.setFromObject(m);
    m.position.x -= (bb.min.x + bb.max.x) / 2;
    m.position.z -= (bb.min.z + bb.max.z) / 2;
    m.position.y -= bb.min.y;
    m.traverse(function (o) {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    g.add(m);
    /* team plinth so ownership reads at a glance */
    var ring = new T.Mesh(new T.CircleGeometry(want * 0.62, 18),
      new T.MeshStandardMaterial({ color: e.team === 0 ? 0x2f5fae : 0xb03a2e, roughness: 0.95 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    g.add(ring);
    return g;
  }

  var stampEl = null;
  function stamp(msg) {
    if (!stampEl) {
      stampEl = document.createElement("div");
      stampEl.id = "buildstamp";
      stampEl.style.cssText = "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      document.body.appendChild(stampEl);
    }
    stampEl.textContent = msg;
  }
  CFV.stamp = function () { return stampEl ? stampEl.textContent : ""; };

  var EXTRA = ["an_sheep","an_cow","an_horse","an_pig","tr_oak","tr_pine","tr_birch",
    "bs_bush","bs_flowerbush","gr_tall","fl_group","fe_fern"];
  /* KayKit Medieval Hexagon Pack (CC0) - stone castle and village, team coloured.
     Replaces the Quaternius Fantasy Inn set that read as an old German town. */
  var KAYKIT = {
    towncenter: "building_castle_red",
    house: "building_home_A_red",
    barracks: "building_barracks_red",
    lumbercamp: "building_lumbermill_red",
    miningcamp: "building_mine_red",
    blacksmith: "building_blacksmith_red",
    tower: "building_tower_A_red",
    farm: "building_windmill_red",
    wall: "wall_straight"
  };
  function loadModels(done) {
    if (!window.GLTFLoader) { stamp("BUILD 21 · NO MODEL LOADER"); if (done) done(0); return; }
    var loader = new window.GLTFLoader();
    var keys = Object.keys(CF.BUILDINGS || {}).concat(EXTRA);
    var pending = keys.length, loaded = 0;
    keys.forEach(function (k) {
      var src = KAYKIT[k] ? ("assets/kaykit/" + KAYKIT[k] + ".gltf") : ("assets/" + k + ".glb");
      loader.load(src, function (gltf) {
        MODELS[k] = gltf.scene;
        loaded++;
        stamp("BUILD 21 · MODELS " + loaded + "/" + keys.length);
        if (--pending === 0) { if (done) done(loaded); }
      }, undefined, function () {
        stamp("BUILD 21 · MODELS " + loaded + "/" + keys.length + " (some failed)");
        if (--pending === 0) { if (done) done(loaded); }
      });
    });
  }

  var natureGroup = null, animals = [], dressGroup = null, photoNatureAsked = false;
  function worldHalf() { return ((CF.GRID || 72) * TILEW) / 2; }

  function placeModel(key, x, z, scale, rotY) {
    var src = MODELS[key];
    if (!src) return null;
    var m = src.clone(true);
    var bb = new T.Box3().setFromObject(m);
    var sz = new T.Vector3(); bb.getSize(sz);
    var k = scale / (Math.max(sz.x, sz.y, sz.z) || 1);
    m.scale.setScalar(k);
    bb.setFromObject(m);
    m.position.set(x - (bb.min.x + bb.max.x) / 2, terrainH(x, z) - bb.min.y, z - (bb.min.z + bb.max.z) / 2);
    m.rotation.y = rotY;
    m.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return m;
  }


  /* ============================================================
     PHOTOREAL COUNTRYSIDE (CC0 Poly Haven photoscan models)
     Real scanned rocks, shrubs, ferns, grass and flowers replace the
     sphere bushes and dodecahedron stones. 1k textures, mobile weight.
     ============================================================ */
  var PHOTO_EXTRA = {
    ph_rock_01: "../assets/photo3d/moon_rock_01.gltf",
    ph_rock_02: "../assets/photo3d/moon_rock_02.gltf",
    ph_rock_03: "../assets/photo3d/moon_rock_03.gltf",
    ph_rock_04: "../assets/photo3d/moon_rock_04.gltf",
    ph_shrub_02: "../assets/photo3d/shrub_02.gltf",
    ph_shrub_03: "../assets/photo3d/shrub_03.gltf",
    ph_shrub_04: "../assets/photo3d/shrub_04.gltf",
    ph_fern_02: "../assets/photo3d/fern_02.gltf",
    ph_grass_bermuda: "../assets/photo3d/grass_bermuda_01.gltf",
    ph_grass_medium: "../assets/photo3d/grass_medium_02.gltf",
    ph_flower_ursinia: "../assets/photo3d/flower_ursinia.gltf",
    ph_crate_01: "../assets/photo3d/wooden_crate_01.gltf",
    ph_crate_02: "../assets/photo3d/wooden_crate_02.gltf",
    ph_barrel_wine: "../assets/photo3d/wine_barrel_01.gltf",
    ph_barrel_02: "../assets/photo3d/Barrel_02.gltf",
    ph_planter_box: "../assets/photo3d/planter_box_01.gltf",
    ph_wheel: "../assets/photo3d/spinning_wheel_01.gltf"
  };

  function loadPhotoNature() {
    if (photoNatureAsked) return;
    photoNatureAsked = true;
    if (!window.GLTFLoader) return;
    var loader = new window.GLTFLoader();
    var keys = Object.keys(PHOTO_EXTRA);
    var pending = keys.length, loaded = 0;
    keys.forEach(function (k) {
      loader.load(PHOTO_EXTRA[k], function (gltf) {
        MODELS[k] = gltf.scene;
        loaded++;
        if (--pending === 0) rebuildNatureWithPhoto(loaded);
      }, undefined, function () {
        if (--pending === 0) rebuildNatureWithPhoto(loaded);
      });
    });
  }

  function rebuildNatureWithPhoto(loaded) {
    if (!MODELS.ph_shrub_02 && !MODELS.ph_rock_01) return;
    if (dressGroup) dressGroup.visible = false;
    if (natureGroup) { scene.remove(natureGroup); natureGroup = null; }
    buildNature();
    window.CF_PHOTO = {
      loaded: loaded,
      props: natureGroup ? natureGroup.children.length : 0,
      dressHidden: dressGroup ? !dressGroup.visible : null
    };
    stamp("BUILD 23 · MODELS 21/21 · PHOTO " + loaded + "/17 · PROPS " +
          (natureGroup ? natureGroup.children.length : 0) + " · ANIMALS " + animals.length);
  }

  function buildNature() {
    if (natureGroup) return;
    natureGroup = new T.Group();
    scene.add(natureGroup);
    var H = worldHalf() * 0.94;
    var seed = 20261129;
    function rnd() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    var TREES = ["tr_oak", "tr_pine", "tr_birch"];
    var PHOTO = !!MODELS.ph_shrub_02;
    var BUSHES = PHOTO ? ["ph_shrub_02", "ph_shrub_03", "ph_shrub_04"] : ["bs_bush", "bs_flowerbush"];
    var UNDER = PHOTO ? ["ph_fern_02", "ph_grass_bermuda", "ph_grass_medium"] : ["fe_fern", "gr_tall"];
    var ROCKS = PHOTO ? ["ph_rock_01", "ph_rock_02", "ph_rock_03", "ph_rock_04"] : [];
    var i, x, z, m;
    for (i = 0; i < 74; i++) {
      x = (rnd() * 2 - 1) * H; z = (rnd() * 2 - 1) * H;
      if (CF.waterAt && CF.waterAt(Math.round(x / TILEW), Math.round(z / TILEW))) continue;
      m = placeModel(TREES[i % 3], x, z, 6 + rnd() * 4, rnd() * 6.28);
      if (m) natureGroup.add(m);
    }
    for (i = 0; i < 58; i++) {
      x = (rnd() * 2 - 1) * H; z = (rnd() * 2 - 1) * H;
      if (CF.waterAt && CF.waterAt(Math.round(x / TILEW), Math.round(z / TILEW))) continue;
      m = placeModel(BUSHES[Math.floor(rnd() * BUSHES.length)], x, z, 2.4 + rnd() * 1.6, rnd() * 6.28);
      if (m) natureGroup.add(m);
    }
    for (i = 0; i < 46; i++) {
      x = (rnd() * 2 - 1) * H; z = (rnd() * 2 - 1) * H;
      m = placeModel(UNDER[Math.floor(rnd() * UNDER.length)], x, z, 1.8 + rnd() * 1.2, rnd() * 6.28);
      if (m) natureGroup.add(m);
    }
    /* real scanned field stones, scattered like the reference */
    if (ROCKS.length) {
      for (i = 0; i < 44; i++) {
        x = (rnd() * 2 - 1) * H; z = (rnd() * 2 - 1) * H;
        if (CF.waterAt && CF.waterAt(Math.round(x / TILEW), Math.round(z / TILEW))) continue;
        m = placeModel(ROCKS[Math.floor(rnd() * ROCKS.length)], x, z, 1.1 + rnd() * 2.2, rnd() * 6.28);
        if (m) natureGroup.add(m);
      }
    }
    /* real village props clustered around the buildings */
    var VILLAGE = PHOTO ? ["ph_crate_01", "ph_crate_02", "ph_barrel_wine", "ph_barrel_02",
      "ph_planter_box", "ph_wheel"] : [];
    if (VILLAGE.length && CF.G && CF.G.ents) {
      for (var bi = 0; bi < CF.G.ents.length; bi++) {
        var be = CF.G.ents[bi];
        if (be.kind !== "building") continue;
        for (var q = 0; q < 6; q++) {
          if (rnd() > 0.62) continue;
          var ang = rnd() * 6.28, rad = 1.4 + rnd() * 2.6;
          var px = be.x + Math.cos(ang) * rad, pz = be.y + Math.sin(ang) * rad;
          var pm = placeModel(VILLAGE[Math.floor(rnd() * VILLAGE.length)], px, pz, 0.85 + rnd() * 0.65, rnd() * 6.28);
          if (pm) natureGroup.add(pm);
        }
      }
    }
    /* dense wildflower drifts in purple, white and gold, like the reference */
    var PETAL = [0x8e5ad6, 0x8e5ad6, 0x9d6ae0, 0xb07de8, 0xb07de8, 0xf2eef7, 0xe8c34a, 0xd96fa8];
    var MAXF = 4200;
    var fgeo = new T.ConeGeometry(0.22, 0.5, 5);
    var fmat = new T.MeshStandardMaterial({ roughness: 0.85 });
    var inst = new T.InstancedMesh(fgeo, fmat, MAXF);
    var dummy = new T.Object3D(), col = new T.Color(), placed = 0;
    for (i = 0; i < 620 && placed < MAXF; i++) {
      var cx = (rnd() * 2 - 1) * H, cz = (rnd() * 2 - 1) * H;
      var n = 5 + Math.floor(rnd() * 9);
      var driftCol = PETAL[Math.floor(rnd() * PETAL.length)];
      for (var j = 0; j < n && placed < MAXF; j++) {
        var fx = cx + (rnd() - 0.5) * 7, fz = cz + (rnd() - 0.5) * 7;
        if (CF.waterAt && CF.waterAt(Math.round(fx / TILEW), Math.round(fz / TILEW))) continue;
        dummy.position.set(fx, terrainH(fx, fz) + 0.24, fz);
        dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, 0);
        dummy.scale.setScalar(0.8 + rnd() * 0.9);
        dummy.updateMatrix();
        inst.setMatrixAt(placed, dummy.matrix);
        inst.setColorAt(placed, col.setHex(driftCol));
        placed++;
      }
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = false;
    natureGroup.add(inst);
  }

  function buildAnimals() {
    if (animals.length) return;
    var kinds = ["an_sheep", "an_sheep", "an_cow", "an_horse", "an_pig"];
    for (var i = 0; i < 12; i++) {
      var k = kinds[i % kinds.length];
      var a = 6.28 * (i / 12), r = 14 + (i % 4) * 6;
      var x = Math.cos(a) * r, z = Math.sin(a) * r;
      var m = placeModel(k, x, z, k === "an_horse" || k === "an_cow" ? 2.6 : 1.7, a);
      if (!m) continue;
      scene.add(m);
      animals.push({ mesh: m, tx: x, tz: z, speed: 0.9 + (i % 3) * 0.35, wait: i * 0.4 });
    }
    if (animals.length) {
      var lastTs = 0;
      var tickA = function (ts) {
        var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
        lastTs = ts;
        updateAnimals(dt);
        requestAnimationFrame(tickA);
      };
      requestAnimationFrame(tickA);
    }
  }

  function updateAnimals(dt) {
    for (var i = 0; i < animals.length; i++) {
      var a = animals[i], m = a.mesh;
      if (a.wait > 0) { a.wait -= dt; continue; }
      var dx = a.tx - m.position.x, dz = a.tz - m.position.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < 0.6) {
        var ang = Math.random() * 6.28, rad = 8 + Math.random() * 16;
        a.tx = Math.cos(ang) * rad; a.tz = Math.sin(ang) * rad;
        a.wait = 0.5 + Math.random() * 3;
        continue;
      }
      var sp = a.speed * dt;
      m.position.x += (dx / d) * sp;
      m.position.z += (dz / d) * sp;
      m.position.y = terrainH(m.position.x, m.position.z);
      m.rotation.y = Math.atan2(dx, dz);
    }
  }

  function buildMesh(e) {
    var g;
    if (e.kind === "building" && MODELS[e.type]) g = buildingFromModel(e);
    else if (e.kind === "unit") g = buildUnit(e);
    else if (e.kind === "building") g = buildBuilding(e);
    else g = buildNode(e);
    g.userData.kind = e.kind;
    g.userData.eid = e.id;
    g.position.set(e.x, 0, e.y);
    scene.add(g);
    meshes[e.id] = g;
    return g;
  }

  /* ---------- sync ---------- */
  var waterBuilt = false;
  var modelsAsked = false;
  var lastAnimT = 0;
  function buildWater() {
    if (!CF.waterPockets) return;
    var pockets = CF.waterPockets() || [];
    for (var i = 0; i < pockets.length; i++) {
      var p = pockets[i];
      var w = new T.Mesh(new T.CircleGeometry(p.r, 24),
        new T.MeshStandardMaterial({ color: 0x2f6d8a, roughness: 0.22, metalness: 0.12,
          transparent: true, opacity: 0.88 }));
      w.rotation.x = -Math.PI / 2;
      w.position.set(p.x, 0.16, p.y);
      w.receiveShadow = true;
      scene.add(w);
      var rim = new T.Mesh(new T.RingGeometry(p.r * 0.95, p.r * 1.08, 24),
        new T.MeshStandardMaterial({ color: 0x6b5a3a, roughness: 1 }));
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(p.x, 0.21, p.y);
      scene.add(rim);
    }
  }

  CFV.models = function () { return MODELS; };
  CFV.animals = function () { return animals; };
  CFV.nature = function () { return natureGroup; };
  CFV.syncMeshes = function () {
    var nowMs = (window.performance && performance.now) ? performance.now() : Date.now();
    if (lastAnimT) updateAnimals(Math.min(0.05, (nowMs - lastAnimT) / 1000));
    lastAnimT = nowMs;
    if (!waterBuilt && CF.G) { buildWater(); waterBuilt = true; }
    if (!charsAsked) loadChars();
    if (!modelsAsked && CF.G) {
      modelsAsked = true;
      loadModels(function (n) {
        for (var mid in meshes) { scene.remove(meshes[mid]); delete meshes[mid]; }
        buildNature();
        buildAnimals();
        loadPhotoNature();
        stamp("BUILD 21 · MODELS " + n + "/21 · PROPS " + (natureGroup ? natureGroup.children.length : 0) +
              " · ANIMALS " + animals.length);
      });
    }
    var G = CF.G;
    if (!G || !scene) return;
    var seen = {}, i, e, g;
    for (i = 0; i < G.ents.length; i++) {
      e = G.ents[i];
      seen[e.id] = 1;
      if (!meshes[e.id]) buildMesh(e);
      g = meshes[e.id];
      g.position.x = e.x;
      g.position.z = e.y;

      if (e.team === 1 && CF.isVisible) g.visible = CF.isVisible(e.x, e.y);
      else g.visible = true;

      if (e.kind === "unit") {
        var ud = g.userData;
        var dx = e.x - (ud.px === undefined ? e.x : ud.px);
        var dz = e.y - (ud.pz === undefined ? e.y : ud.pz);
        var moved = dx * dx + dz * dz > 0.0004;
        if (moved) {
          ud.face = Math.atan2(dx, dz);
          ud.bob = (ud.bob || 0) + 0.35;
        }
        ud.px = e.x; ud.pz = e.y;
        g.rotation.y = ud.face || 0;
        var bobY = moved ? Math.abs(Math.sin(ud.bob || 0)) * 0.16 : 0;
        g.position.y = bobY;
        if (ud.bar) {
          var ratio = Math.max(0, Math.min(1, e.hp / (e.maxHp || 1)));
          ud.bar.visible = ratio < 0.999;
          ud.bar.userData.fill.scale.x = ratio;
          ud.bar.userData.fill.position.x = -(1 - ratio) * 0.8;
          ud.bar.rotation.y = Math.atan2(
            camera.position.x - e.x, camera.position.z - e.y);
        }
      }
    }
    for (var id in meshes) {
      if (!seen[id]) { scene.remove(meshes[id]); delete meshes[id]; }
    }

    /* selection rings */
    for (i = 0; i < selRings.length; i++) scene.remove(selRings[i]);
    selRings = [];
    var sel = CF.selected();
    for (i = 0; i < sel.length; i++) {
      e = sel[i];
      var rr = new T.Mesh(new T.RingGeometry(1.5, 2.15, 22),
        new T.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.95, side: T.DoubleSide }));
      rr.rotation.x = -Math.PI / 2;
      rr.position.set(e.x, 0.16, e.y);
      scene.add(rr); selRings.push(rr);
    }

    /* placement ghost */
    if (CF.G.placing && CF.G.ghost) {
      showGhost(CF.G.placing, CF.G.ghost.x, CF.G.ghost.y);
    } else if (ghost) {
      scene.remove(ghost); ghost = null;
    }

    /* fog repaint */
    fogAcc += 0.016;
    if (fogAcc > 0.25) { fogAcc = 0; paintFog(); }
  };

  function paintFog() {
    if (!fogCanvas || !CF.fogAt) return;
    var ctx = fogCanvas.getContext("2d");
    var n = fogCanvas.width, cell = n / CF.GRID, tx, ty, f;
    ctx.clearRect(0, 0, n, n);
    for (ty = 0; ty < CF.GRID; ty++) {
      for (tx = 0; tx < CF.GRID; tx++) {
        f = CF.fogAt(tx, ty);
        if (f === 2) continue;
        ctx.fillStyle = f === 1 ? "rgba(26,20,12,0.60)" : "rgba(16,12,8,0.96)";
        ctx.fillRect(tx * cell, ty * cell, cell + 0.6, cell + 0.6);
      }
    }
    fogTex.needsUpdate = true;
  }

  function showGhost(type, x, y) {
    var d = CF.BUILDINGS[type];
    if (!d) return;
    var w = d.w * 4, h = d.h * 4;
    if (!ghost) {
      ghost = new T.Group();
      var solid = new T.Mesh(new T.BoxGeometry(1, 1, 1),
        new T.MeshBasicMaterial({ color: 0x4caf50, transparent: true, opacity: 0.28, depthWrite: false }));
      solid.name = "solid";
      ghost.add(solid);
      var edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)),
        new T.LineBasicMaterial({ color: 0x2e7d32 }));
      edges.name = "edges";
      ghost.add(edges);
      scene.add(ghost);
    }
    ghostOk = CF.canPlace(type, x, y);
    ghost.position.set(x, 1.2, y);
    ghost.scale.set(w, 2.4, h);
    var col = ghostOk ? 0x4caf50 : 0xd32f2f;
    ghost.getObjectByName("solid").material.color.setHex(col);
    ghost.getObjectByName("edges").material.color.setHex(ghostOk ? 0x66bb6a : 0xe57373);
  }

  /* ---------- picking ---------- */
  var ray = new T.Raycaster();
  var ndc = new T.Vector2();
  function groundAt(clientX, clientY) {
    var r = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    var p = new T.Vector3();
    var hit = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p);
    return hit ? { x: p.x, y: p.z } : null;
  }
  CFV.groundAt = groundAt;

  function pickEntity(clientX, clientY) {
    var r = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    var list = [];
    for (var id in meshes) if (meshes[id].visible) list.push(meshes[id]);
    var hits = ray.intersectObjects(list, true);
    if (!hits.length) return null;
    var o = hits[0].object;
    while (o && !o.userData.eid) o = o.parent;
    if (!o) return null;
    var e = CF.byId(o.userData.eid);
    if (!e || e.dead) return null;
    if (e.team === 1 && CF.isVisible && !CF.isVisible(e.x, e.y)) return null;
    return e;
  }

  /* ---------- input ---------- */
  function bindInput() {
    var el = renderer.domElement;
    el.style.touchAction = "none";

    el.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });

    el.addEventListener("pointerdown", function (ev) {
      lastPtrType = ev.pointerType || "mouse";
      el.setPointerCapture && el.setPointerCapture(ev.pointerId);
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var n = Object.keys(pointers).length;
      if (n === 2) { panning = false; dragging = false; hideDrag(); return; }
      if (ev.button === 2 || ev.button === 1) {
        panning = true; panLast = { x: ev.clientX, y: ev.clientY };
        return;
      }
      dragStart = { x: ev.clientX, y: ev.clientY };
      dragNow = { x: ev.clientX, y: ev.clientY };
      dragging = false;
    });

    el.addEventListener("pointermove", function (ev) {
      if (pointers[ev.pointerId]) { pointers[ev.pointerId].x = ev.clientX; pointers[ev.pointerId].y = ev.clientY; }
      var n = Object.keys(pointers).length;
      if (n >= 2) {
        var ids = Object.keys(pointers);
        var a = pointers[ids[0]], b = pointers[ids[1]];
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchPrev) CFV.zoomBy(pinchPrev / Math.max(1, d));
        pinchPrev = d;
        return;
      }
      pinchPrev = 0;

      if (panning && panLast) {
        var dx = ev.clientX - panLast.x, dy = ev.clientY - panLast.y;
        var scale = cam.dist * 0.0016;
        cam.tx -= dx * scale;
        cam.tz -= dy * scale * 1.15;
        panLast = { x: ev.clientX, y: ev.clientY };
        return;
      }

      if (dragStart) {
        dragNow = { x: ev.clientX, y: ev.clientY };
        var mx = Math.abs(dragNow.x - dragStart.x), my = Math.abs(dragNow.y - dragStart.y);
        if (mx > 6 || my > 6) dragging = true;
        if (dragging) drawDrag();
        return;
      }

      if (CF.G && CF.G.placing) {
        var g2 = groundAt(ev.clientX, ev.clientY);
        if (g2) { CF.G.ghost = { x: g2.x, y: g2.y }; }
      }
    });

    function endPointer(ev) {
      delete pointers[ev.pointerId];
      if (Object.keys(pointers).length === 0) pinchPrev = 0;
      if (panning) { panning = false; panLast = null; return; }

      if (dragStart && dragging) {
        var r = renderer.domElement.getBoundingClientRect();
        var x0 = Math.min(dragStart.x, dragNow.x), x1 = Math.max(dragStart.x, dragNow.x);
        var y0 = Math.min(dragStart.y, dragNow.y), y1 = Math.max(dragStart.y, dragNow.y);
        var ids2 = [];
        var G = CF.G;
        for (var i = 0; i < G.ents.length; i++) {
          var e = G.ents[i];
          if (e.kind !== "unit" || e.team !== 0) continue;
          if (CF.isVisible && !CF.isVisible(e.x, e.y)) continue;
          var p = new T.Vector3(e.x, 1, e.y).project(camera);
          var sx = r.left + (p.x * 0.5 + 0.5) * r.width;
          var sy = r.top + (-p.y * 0.5 + 0.5) * r.height;
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) ids2.push(e.id);
        }
        if (CF.select) CF.select(ids2);
        hideDrag();
        dragStart = null; dragging = false;
        if (window.CFUI) CFUI.onSelectChange();
        return;
      }

      dragStart = null; dragging = false; hideDrag();

      var clicked = pickEntity(ev.clientX, ev.clientY);
      if (CF.G && CF.G.placing) {
        var gp = groundAt(ev.clientX, ev.clientY);
        if (gp) {
          var res = CF.placeBuilding(CF.G.placing, gp.x, gp.y, 0);
          if (window.CFUI) CFUI.toast(res && res.msg ? res.msg : "");
          if (res && res.ok) {
            CF.G.placing = null;
            CF.G.ghost = null;
            if (window.CFUI) CFUI.onSelectChange();
          }
        }
        return;
      }
      /* Trust the device, not the event: some browsers report a finger as a mouse.
         A coarse pointer means a touch-first screen, so taps must be able to give orders. */
      var coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
      var isTouch = (lastPtrType === "touch" || lastPtrType === "pen") || coarse;
      var selNow = CF.selected ? CF.selected() : [];
      if (isTouch && selNow.length) {
        /* A phone has no right click, so a tap with units selected is the order.
           Tap a friendly unit to re-select, tap anything else to send them there. */
        if (clicked && clicked.team === 0) {
          var soleId = (selNow.length === 1) ? (selNow[0] && selNow[0].id !== undefined ? selNow[0].id : selNow[0]) : null;
          if (clicked.kind === "unit" && soleId === clicked.id) {
            if (CF.select) CF.select([]);
            if (window.CFUI) CFUI.onSelectChange();
            return;
          }
          if (CF.select) CF.select([clicked.id]);
          if (window.CFUI) CFUI.onSelectChange();
          return;
        }
        issueCommandAt(ev.clientX, ev.clientY, clicked);
        return;
      }
      if (clicked) {
        if (CF.select) CF.select([clicked.id]);
        if (window.CFUI) CFUI.onSelectChange();
      } else {
        var hadSel = (CF.selected ? CF.selected() : []).length > 0;
        if (CF.select) CF.select([]);
        if (window.CFUI) CFUI.onSelectChange();
        if (!hadSel) {
          var g0 = groundAt(ev.clientX, ev.clientY);
          if (g0) openBuildRing(g0.x, g0.y, ev.clientX, ev.clientY);
        } else closeBuildRing();
      }
    }
    function issueCommandAt(cx, cy, target) {
      var t = target || pickEntity(cx, cy);
      var g = groundAt(cx, cy);
      if (t && t.team === 1) {
        CF.command({ kind: "attack", targetId: t.id });
      } else if (t && t.kind === "node") {
        CF.command({ kind: "gather", targetId: t.id });
      } else if (t && t.kind === "building" && t.team === 0 && t.progress < 1) {
        CF.command({ kind: "build", targetId: t.id });
      } else if (g) {
        CF.command({ kind: "move", x: g.x, y: g.y });
        if (window.CFUI && CFUI.ping) CFUI.ping(g.x, g.y);
      }
      return true;
    }
    el.addEventListener("pointerup", endPointer);
    el.addEventListener("pointercancel", function (ev) { delete pointers[ev.pointerId]; hideDrag(); dragStart = null; panning = false; });

    /* right click command */
    el.addEventListener("pointerup", function (ev) {
      if (ev.button !== 2) return;
      var sel = CF.selected();
      if (!sel.length) return;
      issueCommandAt(ev.clientX, ev.clientY, null);
    });

    el.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      CFV.zoomBy(ev.deltaY > 0 ? 1.12 : 0.89);
    }, { passive: false });

    window.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        if (CF.G) { CF.G.placing = null; CF.G.ghost = null; }
        if (window.CFUI) CFUI.closePanel();
      }
      if (ev.key === "h" || ev.key === "H") {
        var tc = null, G = CF.G;
        for (var i = 0; G && i < G.ents.length; i++) {
          if (G.ents[i].type === "towncenter" && G.ents[i].team === 0) tc = G.ents[i];
        }
        if (tc) CFV.focus(tc.x, tc.y);
      }
      if (ev.key === "ArrowLeft") cam.tx -= 14;
      if (ev.key === "ArrowRight") cam.tx += 14;
      if (ev.key === "ArrowUp") cam.tz -= 14;
      if (ev.key === "ArrowDown") cam.tz += 14;
    });
  }

  var pinchPrev = 0;

  function drawDrag() {
    var r = renderer.domElement.getBoundingClientRect();
    var x0 = Math.min(dragStart.x, dragNow.x) - r.left;
    var y0 = Math.min(dragStart.y, dragNow.y) - r.top;
    var w = Math.abs(dragNow.x - dragStart.x);
    var h = Math.abs(dragNow.y - dragStart.y);
    dragBox.style.display = "block";
    dragBox.style.left = x0 + "px";
    dragBox.style.top = y0 + "px";
    dragBox.style.width = w + "px";
    dragBox.style.height = h + "px";
  }
  function hideDrag() { if (dragBox) dragBox.style.display = "none"; }

  CFV.ping = function (x, z) {
    var ring = new T.Mesh(new T.RingGeometry(1.2, 1.9, 20),
      new T.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.9, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.3, z);
    scene.add(ring);
    var t0 = performance.now();
    (function anim() {
      var k = (performance.now() - t0) / 520;
      if (k >= 1) { scene.remove(ring); return; }
      ring.scale.setScalar(1 + k * 1.6);
      ring.material.opacity = 0.9 * (1 - k);
      requestAnimationFrame(anim);
    })();
  };

  CFV.render = function () {
    if (renderer && scene && camera) renderer.render(scene, camera);
  };
})();
