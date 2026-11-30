/* CASTLE FORGER :: UI layer
   dock, panels, selection card, minimap, toasts, banner and the frame loop. */
(function () {
  var CFUI = window.CFUI = {};
  var el = function (id) { return document.getElementById(id); };
  var running = false, lastT = 0, ended = false;
  var panelKind = null;

  function money(n) { return Math.round(n).toLocaleString("en-US"); }
  function clock(s) {
    s = Math.max(0, Math.floor(s));
    var m = Math.floor(s / 60), r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }
  function sv(inner, color, size) {
    var z = size || 12;
    return '<svg viewBox="0 0 16 16" width="' + z + '" height="' + z +
      '" style="vertical-align:-2px;fill:' + color + '">' + inner + '</svg>';
  }
  var RES_ICON = {
    food:  { g: sv('<path d="M8 1c2.2 3.2 2.2 6.4 0 9.4C5.8 7.4 5.8 4.2 8 1z"/><rect x="7.3" y="8" width="1.4" height="7"/>', "#8ed05a") },
    wood:  { g: sv('<rect x="1.5" y="5" width="13" height="6" rx="3" fill="#a9743f"/><circle cx="4" cy="8" r="1.5" fill="#6b4423"/>', "#c08a4f") },
    gold:  { g: sv('<circle cx="8" cy="8" r="6.4" fill="#e0b23a"/><circle cx="8" cy="8" r="2.8" fill="#9c7418"/>', "#e0b23a") },
    stone: { g: sv('<path d="M2.6 12.4l2.2-5.2 4.2-2 4.4 4.2-1.2 3z" fill="#a9a49a"/><path d="M4.8 7.2l4.2-2 4.4 4.2" fill="#c3bfb4"/>', "#a9a49a") }
  };
  var BLD_SHAPE = {
    towncenter: '<path d="M1.5 14V6.5L8 2l6.5 4.5V14z"/><rect x="6" y="9.5" width="4" height="4.5" fill="#00000055"/>',
    house: '<path d="M2 14V8l6-4.4L14 8v6z"/>',
    barracks: '<rect x="2" y="7" width="12" height="7"/><path d="M1.4 7L8 3l6.6 4z"/>',
    tower: '<rect x="5" y="5.5" width="6" height="8.5"/><path d="M4 5.5h8L8 2z"/>',
    wall: '<rect x="1.5" y="8" width="13" height="6"/><rect x="6" y="5.5" width="4" height="2.5"/>',
    farm: '<rect x="1.5" y="9.5" width="13" height="4.5"/><path d="M4 9.5V5M8 9.5V5M12 9.5V5" stroke="#00000066" stroke-width="1.2" fill="none"/>',
    lumbercamp: '<rect x="2.5" y="8" width="11" height="6"/><path d="M2.5 8L8 4.5 13.5 8z"/>',
    miningcamp: '<rect x="2.5" y="8" width="11" height="6"/><path d="M2.5 8L8 4.5 13.5 8z"/>',
    blacksmith: '<rect x="2" y="8.5" width="12" height="5.5"/><path d="M1.4 8.5L8 4l6.6 4.5z"/>'
  };
  function bldIcon(id, size) {
    return sv(BLD_SHAPE[id] || BLD_SHAPE.house, "#f0e2b0", size || 14);
  }
  function btn(cls, html) {
    var b = document.createElement("button");
    b.className = cls;
    b.innerHTML = html;
    return b;
  }
  function costText(c) {
    var parts = [];
    for (var k in RES_ICON) {
      if (!c[k]) continue;
      parts.push('<i style="font-style:normal">' + RES_ICON[k].g + "</i>" + money(c[k]));
    }
    return parts.length ? '<span class="cost">' + parts.join(" ") + "</span>" : "free";
  }

  CFUI.toast = function (msg) {
    if (!msg) return;
    var t = el("toasts");
    if (!t) return;
    var d = document.createElement("div");
    d.className = "toast";
    d.textContent = msg;
    t.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2100);
  };

  CFUI.ping = function (x, z) { if (window.CFV) CFV.ping(x, z); };

  /* ---------------- top bar ---------------- */
  function refreshTop() {
    var G = CF.G;
    if (!G) return;
    el("rFood").textContent = money(G.res.food);
    el("rWood").textContent = money(G.res.wood);
    el("rGold").textContent = money(G.res.gold);
    el("rStone").textContent = money(G.res.stone);
    el("rPop").textContent = Math.floor(G.pop) + "/" + Math.floor(G.popCap);
    el("ageTag").textContent = (CF.AGES[G.age] || { name: "DARK AGE" }).name;
    el("clock").textContent = clock(G.t);
  }

  /* ---------------- minimap ---------------- */
  function drawMinimap() {
    var c = el("minimap"), G = CF.G;
    if (!c || !G) return;
    var ctx = c.getContext("2d");
    var w = c.width, h = c.height;
    var k = w / CF.WORLD;
    ctx.fillStyle = "#0d1a12";
    ctx.fillRect(0, 0, w, h);
    var i, e;
    for (i = 0; i < G.ents.length; i++) {
      e = G.ents[i];
      if (CF.isVisible && e.team === 1 && !CF.isVisible(e.x, e.y)) continue;
      if (CF.fogAt && !CF.fogAt(Math.round(e.x / 4), Math.round(e.y / 4))) continue;
      if (e.kind === "node") {
        ctx.fillStyle = e.res === "wood" ? "#2f6b33" : e.res === "gold" ? "#d4a72c" : e.res === "stone" ? "#8b8f96" : "#c4433f";
        ctx.fillRect(e.x * k - 1, e.y * k - 1, 2, 2);
      } else if (e.kind === "building") {
        ctx.fillStyle = e.team === 0 ? "#4a90ff" : "#ff5a4a";
        var d = CF.BUILDINGS[e.type];
        var s = Math.max(3, (d ? d.w : 2) * 4 * k);
        ctx.fillRect(e.x * k - s / 2, e.y * k - s / 2, s, s);
      } else {
        ctx.fillStyle = e.team === 0 ? "#8fd6ff" : "#ffb3a8";
        ctx.fillRect(e.x * k - 1, e.y * k - 1, 2, 2);
      }
    }
    var cam = CFV.camera();
    if (cam) {
      var cx = cam.position.x * k, cz = cam.position.z * k;
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - w * 0.16, cz - h * 0.16, w * 0.32, h * 0.32);
    }
  }

  /* ---------------- panels ---------------- */
  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function card(body, title, sub, desc) {
    var c = node("div", "card");
    var h = node("div", "cardh");
    h.appendChild(node("b", "", title));
    if (sub) h.appendChild(node("span", "sub", sub));
    c.appendChild(h);
    if (desc) c.appendChild(node("p", "desc", desc));
    body.appendChild(c);
    return c;
  }

  var PANELS = {};

  PANELS.build = function (body) {
    Object.keys(CF.BUILDINGS).forEach(function (k) {
      var d = CF.BUILDINGS[k];
      var c = card(body, d.name, d.w + "x" + d.h, d.desc);
      var b = btn("act", bldIcon(k) + " PLACE " + costText(d.cost));
      if (!CF.canAfford(d.cost)) b.classList.add("off");
      b.onclick = function () {
        CF.G.placing = k;
        CFUI.toast("Tap the ground to place " + d.name);
        closePanel();
      };
      c.appendChild(b);
    });
  };

  PANELS.army = function (body) {
    var G = CF.G;
    var builders = [];
    for (var i = 0; i < G.ents.length; i++) {
      var e = G.ents[i];
      if (e.kind === "building" && e.team === 0 && e.progress >= 1 && CF.BUILDINGS[e.type].trains) builders.push(e);
    }
    if (!builders.length) {
      var w = card(body, "No trainer yet", "", "Build a Town Center or Barracks and finish it before you can train anything.");
      return;
    }
    Object.keys(CF.UNITS).forEach(function (u) {
      var d = CF.UNITS[u];
      var host = null;
      for (var j = 0; j < builders.length; j++) {
        if (CF.BUILDINGS[builders[j].type].trains.indexOf(u) >= 0) { host = builders[j]; break; }
      }
      if (!host) return;
      var c = card(body, d.name, "from " + CF.BUILDINGS[host.type].name, "HP " + d.hp + "  ATK " + d.atk + (d.range > 2 ? "  ranged" : "  melee"));
      var b = btn("act", sv('<path d="M3 2l9 6-9 6z"/>', "#f0e2b0", 12) + " TRAIN " + costText(d.cost));
      if (!CF.canAfford(d.cost)) b.classList.add("off");
      b.onclick = function () {
        var r = CF.train(host.id, u);
        CFUI.toast(r && r.msg ? r.msg : "Training");
        refreshTop();
      };
      c.appendChild(b);
    });
  };

  PANELS.tech = function (body) {
    var G = CF.G;
    for (var i = 1; i < CF.AGES.length; i++) {
      (function (idx) {
        var a = CF.AGES[idx];
        var done = G.age >= idx;
        var c = card(body, a.name, done ? "reached" : "", done ? "" : "Unlocks new buildings and units.");
        var b = btn("act", done ? "DONE" : sv('<path d="M8 1l2 4.6 5 .6-3.7 3.4 1 4.9L8 12.1 3.7 14.5l1-4.9L1 6.2l5-.6z"/>', "#f0e2b0", 12) + " ADVANCE " + costText(a.cost));
        if (done) b.classList.add("off");
        b.onclick = function () {
          var r = CF.advanceAge();
          CFUI.toast(r && r.msg ? r.msg : "");
          refreshTop();
          if (panelKind === "tech") openPanel("tech");
        };
        c.appendChild(b);
      })(i);
    }
    Object.keys(CF.TECHS || {}).forEach(function (k) {
      var t = CF.TECHS[k];
      var have = CF.hasTech(k);
      var c = card(body, t.name, have ? "researched" : "", t.effect);
      var b = btn("act", have ? "DONE" : sv('<path d="M8 1l2 4.6 5 .6-3.7 3.4 1 4.9L8 12.1 3.7 14.5l1-4.9L1 6.2l5-.6z"/>', "#9fd4ff", 12) + " RESEARCH " + costText(t.cost));
      if (have) b.classList.add("off");
      b.onclick = function () {
        var r = CF.research(k);
        CFUI.toast(r && r.msg ? r.msg : "");
        refreshTop();
        if (panelKind === "tech") openPanel("tech");
      };
      c.appendChild(b);
    });
  };

  PANELS.map = function (body) {
    var c1 = card(body, "Centre on base", "", "Jump the camera back to your Town Center.");
    var b1 = node("button", "act", "CENTRE");
    b1.onclick = function () { focusBase(); closePanel(); };
    c1.appendChild(b1);

    var c2 = card(body, "Zoom", "", "Or pinch, or use the mouse wheel.");
    var row = node("div", "row2");
    var zin = node("button", "act half", "ZOOM IN");
    zin.onclick = function () { CFV.zoomBy(0.82); };
    var zout = node("button", "act half", "ZOOM OUT");
    zout.onclick = function () { CFV.zoomBy(1.22); };
    row.appendChild(zin); row.appendChild(zout);
    c2.appendChild(row);

    var c3 = card(body, "Objective", "", "Destroy the enemy Town Center. Lose yours and it is over.");
  };

  function civCards(body) {
    if (!CF.CIVS) return;
    var head = node("div", "card");
    head.innerHTML = '<div class="cardh"><b>CIVILIZATION</b><span class="sub">' +
      (CF.G && CF.G.civ ? CF.G.civ.toUpperCase() : "NONE") + '</span></div>' +
      '<p class="desc">Pick a people. The trait reshapes your whole army for the match.</p>';
    body.appendChild(head);
    for (var id in CF.CIVS) {
      var c = CF.CIVS[id];
      var card = node("div", "card");
      card.innerHTML = '<div class="cardh"><b>' + c.name.toUpperCase() + '</b><span class="sub">' +
        c.trait + '</span></div><p class="desc">' + c.desc + '</p>';
      var b = node("button", "act", (CF.G && CF.G.civ === id) ? "CHOSEN" : "CHOOSE");
      b.onclick = (function (cid) {
        return function () { var r = CF.setCiv(cid); toast(r.msg); openPanel("menu"); };
      })(id);
      card.appendChild(b);
      body.appendChild(card);
    }
  }

  PANELS.menu = function (body) {
    civCards(body);
    var c1 = card(body, "How to play", "", "Tap a villager, then tap a tree or rock to gather. Right click to move, gather or attack. Drag on the ground to box select. Two fingers or the wheel to zoom.");
    var c2 = card(body, "Restart", "", "Wipes this match and starts a fresh map.");
    var b2 = node("button", "act", "RESTART MATCH");
    b2.onclick = function () {
      closePanel();
      CF.boot();
      buildControls();
      afterBoot();
    };
    c2.appendChild(b2);
  };

  /* ---------- on screen controls ---------- */
  function panStep(dx, dz) {
    if (!CFV.groundAt) return;
    var c = CFV.groundAt(0.5, 0.5);
    if (!c) return;
    CFV.focus(c.x + dx, c.z + dz);
  }
  function selectAllArmy() {
    var G = CF.G; if (!G) return 0;
    var ids = [];
    for (var i = 0; i < G.ents.length; i++) {
      var e = G.ents[i];
      if (e.team === 0 && e.kind === "unit" && e.type !== "villager") ids.push(e.id);
    }
    CF.select(ids); if (CFUI.onSelectChange) CFUI.onSelectChange(); return ids.length;
  }
  function selectIdleVillagers() {
    var G = CF.G; if (!G) return 0;
    var ids = [];
    for (var i = 0; i < G.ents.length; i++) {
      var e = G.ents[i];
      if (e.team === 0 && e.kind === "unit" && e.type === "villager" && e.state === "idle") ids.push(e.id);
    }
    CF.select(ids); if (CFUI.onSelectChange) CFUI.onSelectChange(); return ids.length;
  }
  function buildControls() {
    if (document.getElementById("ctrl")) return;
    var st = document.createElement("style");
    st.textContent =
      "#ctrl{position:fixed;right:8px;top:50%;transform:translateY(-50%);z-index:29;display:flex;" +
      "flex-direction:column;gap:6px;align-items:flex-end}" +
      "#ctrl .grp{display:flex;gap:5px}" +
      "#ctrl button{width:42px;height:42px;border-radius:10px;border:1px solid #7a5f34;" +
      "background:linear-gradient(#3a2f18,#241c10);color:#e8cf8a;font:800 12px/1 ui-monospace,monospace;" +
      "cursor:pointer;box-shadow:0 2px 0 #1a1409,0 0 0 1px rgba(0,0,0,.4)}" +
      "#ctrl button:active{transform:translateY(1px);box-shadow:0 1px 0 #1a1409}" +
      "#ctrl button.wide{width:auto;padding:0 9px}" +
      "#ctrl .cam{display:grid;grid-template-columns:repeat(3,42px);grid-template-rows:repeat(3,42px);gap:4px}" +
      "#ctrl .cam b{visibility:hidden}" +
      ".cost{font:800 10px/1 ui-monospace,monospace;color:#cbb887}" +
      ".cost i{margin-right:2px}";
    document.head.appendChild(st);

    var box = document.createElement("div");
    box.id = "ctrl";

    function mk(label, title, fn, cls) {
      var b = document.createElement("button");
      b.textContent = label; b.title = title || label;
      if (cls) b.className = cls;
      b.onclick = function (ev) { ev.preventDefault(); fn(); };
      return b;
    }

    var g1 = document.createElement("div"); g1.className = "grp";
    g1.appendChild(mk("ALL", "Select all soldiers", selectAllArmy));
    g1.appendChild(mk("IDLE", "Select idle villagers", selectIdleVillagers));
    g1.appendChild(mk("STOP", "Stop the selected units", function () {
      if (CF.command) CF.command({ kind: "stop" });
      CFUI.toast("Halted");
    }));
    g1.appendChild(mk("HOME", "Jump to your Town Center", function () {
      var G = CF.G; if (!G) return;
      for (var i = 0; i < G.ents.length; i++) {
        var e = G.ents[i];
        if (e.team === 0 && e.kind === "building" && e.type === "towncenter") { CFV.focus(e.x, e.y); return; }
      }
    }));
    box.appendChild(g1);

    var cam = document.createElement("div"); cam.className = "cam";
    cam.appendChild(document.createElement("b"));
    cam.appendChild(mk("\u25B2", "Pan up", function () { panStep(0, -26); }));
    cam.appendChild(document.createElement("b"));
    cam.appendChild(mk("\u25C0", "Pan left", function () { panStep(-26, 0); }));
    cam.appendChild(mk("\u2295", "Re-centre", function () {
      var G = CF.G; if (!G) return;
      for (var i = 0; i < G.ents.length; i++) {
        var e = G.ents[i];
        if (e.team === 0 && e.kind === "building" && e.type === "towncenter") { CFV.focus(e.x, e.y); return; }
      }
    }));
    cam.appendChild(mk("\u25B6", "Pan right", function () { panStep(26, 0); }));
    cam.appendChild(document.createElement("b"));
    cam.appendChild(mk("\u25BC", "Pan down", function () { panStep(0, 26); }));
    cam.appendChild(document.createElement("b"));
    box.appendChild(cam);

    var g2 = document.createElement("div"); g2.className = "grp";
    g2.appendChild(mk("\u2212", "Zoom out", function () { CFV.zoomBy(1.18); }));
    g2.appendChild(mk("+", "Zoom in", function () { CFV.zoomBy(0.85); }));
    box.appendChild(g2);

    document.body.appendChild(box);
  }

  function openPanel(kind) {
    panelKind = kind;
    el("ptitle").textContent = kind.toUpperCase();
    var body = el("pbody");
    body.innerHTML = "";
    if (PANELS[kind]) PANELS[kind](body);
    el("panel").classList.add("on");
  }
  CFUI.closePanel = function () { closePanel(); };
  function closePanel() {
    panelKind = null;
    el("panel").classList.remove("on");
  }

  /* ---------------- selection ---------------- */
  CFUI.onSelectChange = function () { renderSel(); };

  function renderSel() {
    var sel = CF.selected();
    var card = el("selcard");
    if (!sel.length) { card.style.display = "none"; return; }
    card.style.display = "block";
    var e = sel[0];
    var label = e.kind === "unit" ? (CF.UNITS[e.type] || {}).name
      : e.kind === "building" ? (CF.BUILDINGS[e.type] || {}).name
        : (e.res === "wood" ? "WOOD" : e.res === "gold" ? "GOLD" : e.res === "stone" ? "STONE" : "FOOD");
    el("selName").textContent = (sel.length > 1 ? sel.length + "x " : "") + label;
    var meta, desc;
    if (e.kind === "node") {
      meta = "Resource node.";
      desc = Math.round(e.amount) + " left";
      el("selHp").style.width = "100%";
    } else {
      meta = e.kind === "building"
        ? (e.progress >= 1 ? "Building" : "Under construction")
        : "Unit";
      desc = "";
      var ratio = Math.max(0, Math.min(1, e.hp / (e.maxHp || 1)));
      el("selHp").style.width = (ratio * 100) + "%";
      el("selHp").style.background = ratio > 0.5 ? "#4ade80" : ratio > 0.25 ? "#facc15" : "#ef4444";
      meta = "HP " + Math.ceil(e.hp) + " / " + Math.ceil(e.maxHp);
      if (e.kind === "building" && e.progress < 1) desc = Math.round(e.progress * 100) + "% built";
    }
    el("selMeta").textContent = meta;
    el("selDesc").textContent = desc;

    var btns = el("selBtns");
    btns.innerHTML = "";
    if (e.kind === "unit" && e.team === 0 && e.type === "villager") {
      var b = node("button", "act", "SEND TO NEAREST TREE");
      b.onclick = function () { sendVillagersTo("wood"); };
      btns.appendChild(b);
      var b2 = node("button", "act", "SEND TO FOOD");
      b2.onclick = function () { sendVillagersTo("food"); };
      btns.appendChild(b2);
    }
    if (e.kind === "building" && e.team === 0 && CF.BUILDINGS[e.type].trains && e.progress >= 1) {
      var b3 = node("button", "act", "TRAIN");
      b3.onclick = function () { openPanel("army"); };
      btns.appendChild(b3);
    }
  }

  function sendVillagersTo(res) {
    var G = CF.G, best = null, bd = 1e9;
    for (var i = 0; i < G.ents.length; i++) {
      var n = G.ents[i];
      if (n.kind !== "node" || n.res !== res || n.amount <= 0) continue;
      var d = Math.hypot(n.x - CF.WORLD / 2, n.y - CF.WORLD / 2);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best) { CFUI.toast("No " + res + " left"); return; }
    CF.command({ kind: "gather", targetId: best.id });
    CFUI.toast("Villagers heading to " + res);
  }

  /* ---------------- boot / loop ---------------- */
  function focusBase() {
    var G = CF.G;
    if (!G) return;
    for (var i = 0; i < G.ents.length; i++) {
      if (G.ents[i].type === "towncenter" && G.ents[i].team === 0) {
        CFV.focus(G.ents[i].x, G.ents[i].y);
        return;
      }
    }
  }

  function afterBoot() {
    focusBase();
    CFV.focus(CF.WORLD * 0.3, CF.WORLD * 0.5);
    CFV.zoomBy(1);
    refreshTop();
    CF.select([]);
    renderSel();
    el("banner").classList.remove("on");
    running = true;
    ended = false;
  }

  CFUI.start = function () {
    CF.boot();
    afterBoot();
  };

  function endGame(which) {
    if (ended) return;
    ended = true;
    running = false;
    var b = el("banner");
    el("bannerText").textContent = which === "win"
      ? "VICTORY. The enemy Town Center is rubble."
      : "DEFEAT. Your Town Center has fallen.";
    el("bannerBtn").textContent = "PLAY AGAIN";
    b.classList.add("on");
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    var dt = Math.min(0.1, (ts - lastT) / 1000);
    lastT = ts;
    if (running && CF.G) {
      CF.tick(dt);
      if (window.CFV) CFV.syncMeshes();
      refreshTop();
      drawMinimap();
      if (CF.G.over) endGame(CF.G.over);
    }
    if (window.CFV) { CFV.updateCamera(); CFV.render(); }
  }

  /* ---------------- wiring ---------------- */
  function main() {
    var stage = el("stage");
    if (window.CFV) CFV.init(stage);

    function labelResources() {
    var map = { rFood: "FOOD", rWood: "WOOD", rGold: "GOLD", rStone: "STONE", rPop: "POP" };
    for (var id in map) {
      var n = el(id);
      if (!n || !n.parentNode) continue;
      if (n.parentNode.querySelector("small")) continue;
      var sm = document.createElement("small");
      sm.textContent = map[id];
      sm.style.cssText = "display:block;font-size:7px;letter-spacing:.6px;opacity:.6;margin-top:1px";
      n.parentNode.appendChild(sm);
    }
  }

  el("bannerBtn").onclick = function () { buildControls(); labelResources(); CFUI.start(); };
    el("pclose").onclick = function () { closePanel(); };

    var dockBtns = el("dock").querySelectorAll("[data-k]");
    for (var i = 0; i < dockBtns.length; i++) {
      (function (btn) {
        btn.onclick = function () {
          var k = btn.getAttribute("data-k");
          if (panelKind === k) { closePanel(); return; }
          openPanel(k);
        };
      })(dockBtns[i]);
    }

    el("minimap").addEventListener("pointerdown", function (ev) {
      var r = ev.currentTarget.getBoundingClientRect();
      var fx = (ev.clientX - r.left) / r.width;
      var fy = (ev.clientY - r.top) / r.height;
      CFV.focus(fx * CF.WORLD, fy * CF.WORLD);
    });

    el("crest").onclick = function () { focusBase(); };

    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main);
  else main();
})();
