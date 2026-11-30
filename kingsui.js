/* NEON WASTELAND :: KINGDOM UI SHELL v2
   Frame modelled on the two reference screens:
   - top: hero portrait with level + energy bar, resource pills
   - left rail: flag and map shortcuts
   - bottom build dock: BUILD / WORKERS / PRODUCTION / STORAGE / UPGRADES
   - floating status labels over buildings, slide-out info cards
   - inventory panel
   All numbers come from the game's own save through NW_GAME.api. */
(function () {
  "use strict";
  var KEY = "nw_siege_v2";
  var built = false;
  var panel = null;

  function api() { return (window.NW_GAME && window.NW_GAME.api) || null; }
  function save() {
    var A = api();
    if (A && A.G) { try { return A.G() || {}; } catch (e) {} }
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; }
  }
  function clock(sec) {
    sec = Math.max(0, Math.round(sec));
    if (sec < 60) return sec + "s";
    var m = Math.floor(sec / 60), h = Math.floor(m / 60);
    if (h > 0) return h + "h " + ("0" + (m % 60)).slice(-2) + "m";
    return m + "m " + ("0" + (sec % 60)).slice(-2) + "s";
  }
  /* keep every visible countdown ticking once a second */
  setInterval(function () {
    var nodes = document.querySelectorAll("[data-tm]");
    if (!nodes.length) return;
    var A = api();
    if (!A || !A.timers) return;
    var ts = A.timers(), now = Date.now();
    for (var i = 0; i < nodes.length; i++) {
      var id = nodes[i].getAttribute("data-tm");
      var t = ts[id];
      if (!t) { nodes[i].textContent = "READY"; continue; }
      var left = Math.max(0, Math.ceil((t.end - now) / 1000));
      nodes[i].textContent = clock(left);
      var bar = document.querySelector('[data-tb="' + id + '"]');
      if (bar) bar.style.width = Math.round((1 - left / t.dur) * 100) + "%";
    }
  }, 1000);

  function money(n) {
    n = Math.round(n || 0);
    if (n >= 1000000) return (n / 1000000).toFixed(2) + "M";
    if (n >= 10000) return (n / 1000).toFixed(1) + "K";
    return n.toLocaleString("en-US");
  }
  function pad(n) { n = Math.floor(n || 0); return n < 10 ? "0" + n : String(n); }
  function go(scr) {
    if (window.NW_GAME && window.NW_GAME.go) window.NW_GAME.go(scr);
  }
  function node(tag, cls, html) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html !== undefined) d.innerHTML = html;
    return d;
  }
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function toast(msg) {
    var t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("on");
    setTimeout(function () { t.classList.remove("on"); }, 1500);
  }

  var CSS = [
    "body{padding-top:62px!important;padding-bottom:84px!important}",
    "#nav{display:none!important}",
    "#kx-top,#kx-dock,#kx-left,#kx-panel,#kx-scrim{font-family:ui-monospace,'SF Mono',Menlo,monospace}",

    /* ---------- top: hero + resources ---------- */
    "#kx-top{position:fixed;top:0;left:0;right:0;height:62px;z-index:60;display:flex;align-items:center;gap:7px;",
    "padding:0 8px;background:linear-gradient(180deg,rgba(26,18,10,.96),rgba(14,10,6,.9));",
    "border-bottom:2px solid #6b4a24;box-shadow:0 2px 14px rgba(0,0,0,.55)}",
    "#kx-hero{position:relative;flex:0 0 auto;display:flex;align-items:center;gap:6px;cursor:pointer;",
    "background:linear-gradient(180deg,#3a2813,#241709);border:2px solid #8a6330;border-radius:10px;",
    "padding:3px 8px 3px 3px;min-width:92px}",
    "#kx-hero img{width:36px;height:36px;border-radius:7px;background:#0d1a20;border:1px solid #c8a05a;",
    "object-fit:contain;padding:3px}",
    "#kx-hero .lv{position:absolute;left:2px;bottom:-5px;font-size:9px;font-weight:800;color:#ffe9b8;",
    "background:#5a3a14;border:1px solid #c8a05a;border-radius:6px;padding:0 5px;line-height:13px}",
    "#kx-hero .tx{display:flex;flex-direction:column;gap:3px;min-width:0}",
    "#kx-hero .pw{font-size:10px;font-weight:800;color:#fff;line-height:1}",
    "#kx-hero .en{height:9px;width:48px;border-radius:5px;background:#10200f;border:1px solid #3d5e2b;overflow:hidden;position:relative}",
    "#kx-hero .en i{display:block;height:100%;background:linear-gradient(180deg,#9bff6a,#4fb02b)}",
    "#kx-pills{display:flex;gap:4px;flex:1 1 auto;min-width:0;overflow-x:auto;scrollbar-width:none}",
    "#kx-pills::-webkit-scrollbar{display:none}",
    ".kx-pill{display:flex;align-items:center;gap:5px;flex:0 0 auto;padding:4px 8px 4px 5px;border-radius:12px;",
    "background:linear-gradient(180deg,#2a1d0e,#1a1208);border:1px solid #6b4a24;font-size:10px;color:#e8d3a8}",
    ".kx-pill b{font-size:11px;font-weight:800;color:#fff}",
    ".kx-pill u{width:13px;height:13px;border-radius:50%;display:inline-block;text-decoration:none;",
    "border:1px solid rgba(255,255,255,.35)}",

    /* ---------- left shortcuts ---------- */
    "#kx-left{position:fixed;left:7px;top:44%;z-index:58;display:flex;flex-direction:column;gap:8px}",
    ".kx-sq{width:40px;height:40px;border-radius:10px;border:2px solid #8a6330;color:#f2dba8;font-size:17px;",
    "background:linear-gradient(180deg,#3a2813,#201508);display:flex;align-items:center;justify-content:center;",
    "cursor:pointer;padding:0;box-shadow:0 3px 8px rgba(0,0,0,.5);position:relative}",
    ".kx-sq b{position:absolute;top:-6px;right:-6px;min-width:16px;height:16px;border-radius:8px;background:#e5353f;",
    "color:#fff;font-size:9px;line-height:16px;text-align:center;font-weight:800;border:1px solid #fff;padding:0 3px}",

    /* ---------- bottom dock (BUILD WORKERS PRODUCTION STORAGE UPGRADES) ---------- */
    "#kx-dock{position:fixed;left:0;right:0;bottom:0;z-index:62;display:flex;gap:5px;justify-content:center;",
    "padding:7px 8px calc(8px + env(safe-area-inset-bottom));",
    "background:linear-gradient(0deg,rgba(18,12,6,.98),rgba(30,20,10,.9));border-top:2px solid #6b4a24}",
    ".kx-d{flex:1 1 0;max-width:86px;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;",
    "padding:6px 2px 5px;border-radius:10px;border:2px solid #7a5628;color:#f2dba8;font-size:9px;letter-spacing:.3px;",
    "background:linear-gradient(180deg,#4a3318,#2a1b0b);font-family:inherit;font-weight:700}",
    ".kx-d em{font-style:normal;font-size:20px;line-height:1}",
    ".kx-d.on{border-color:#4de2ff;color:#bff3ff;background:linear-gradient(180deg,#16404a,#0d242b);",
    "box-shadow:0 0 14px rgba(77,226,255,.35)}",
    ".kx-d:active{transform:translateY(1px)}",

    /* ---------- slide-out panels ---------- */
    "#kx-scrim{position:fixed;left:0;right:0;top:0;bottom:var(--kxd,84px);z-index:60;background:rgba(0,0,0,.45);display:none}",
    "#kx-scrim.on{display:block}",
    "#kx-panel{position:fixed;left:0;right:0;bottom:var(--kxd,84px);z-index:61;max-height:calc(100vh - 62px - var(--kxd,84px) - 14px);transform:translateY(130%);",
    "transition:transform .22s ease;background:linear-gradient(180deg,#2a1d0e,#150e06);border-top:3px solid #8a6330;",
    "border-radius:16px 16px 0 0;display:flex;flex-direction:column;box-shadow:0 -10px 30px rgba(0,0,0,.6);visibility:hidden}",
    "#kx-panel.on{visibility:visible}",
    "#kx-panel.on{transform:translateY(0)}",
    "#kx-panel .ph{display:flex;align-items:center;gap:8px;padding:11px 14px 9px;border-bottom:1px solid #4a3418}",
    "#kx-panel .ph b{flex:1;font-size:12px;letter-spacing:1.4px;color:#ffe9b8}",
    "#kx-panel .ph button{width:30px;height:30px;border-radius:8px;border:1px solid #8a6330;background:#3a2813;",
    "color:#f2dba8;font-size:14px;cursor:pointer;padding:0}",
    "#kx-panel .pb{overflow-y:auto;padding:10px 12px 18px;-webkit-overflow-scrolling:touch}",

    /* info cards like the Lumber Mill / Barracks cards */
    ".kx-card{background:linear-gradient(180deg,#33240f,#1e1409);border:2px solid #6b4a24;border-radius:11px;",
    "padding:10px 11px;margin-bottom:9px}",
    ".kx-card h4{margin:0 0 7px;font-size:11px;letter-spacing:1px;color:#ffe9b8;display:flex;align-items:center;gap:6px}",
    ".kx-card h4 small{margin-left:auto;color:#9fd4ff;font-size:9px;letter-spacing:.6px}",
    ".kx-row{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:10px;color:#dcc79c}",
    ".kx-row .nm{flex:0 0 38%;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".kx-bar{flex:1;height:10px;border-radius:5px;background:#120b05;border:1px solid #4a3418;overflow:hidden}",
    ".kx-bar i{display:block;height:100%;background:linear-gradient(180deg,#ffc15a,#e0852b)}",
    ".kx-bar.g i{background:linear-gradient(180deg,#9bff6a,#4fb02b)}",
    ".kx-bar.c i{background:linear-gradient(180deg,#6aeaff,#2b9bb0)}",
    ".kx-row .vl{flex:0 0 auto;color:#fff;font-weight:800;font-size:10px}",
    ".kx-act{margin-top:8px;width:100%;padding:10px;border-radius:9px;border:2px solid #4de2ff;",
    "background:linear-gradient(180deg,#16404a,#0d242b);color:#bff3ff;font-family:inherit;font-weight:800;",
    "font-size:11px;letter-spacing:1px;cursor:pointer}",
    ".kx-act.off{border-color:#4a3a28;background:#1c140a;color:#76624a}",
    ".kx-desc{font-size:10px;color:#b9a47c;line-height:1.45;margin:0 0 4px}",

    /* inventory grid */
    ".kx-inv{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}",
    ".kx-slot{aspect-ratio:1;border-radius:8px;border:2px solid #5a4020;background:#120b05;display:flex;",
    "flex-direction:column;align-items:center;justify-content:center;font-size:8px;color:#bfa77a;text-align:center;",
    "padding:2px;line-height:1.15;overflow:hidden}",
    ".kx-slot img{width:60%;height:60%;object-fit:contain}",
    ".kx-slot.full{border-color:#c8a05a;background:linear-gradient(180deg,#3a2813,#1c1208);color:#ffe9b8}",

    /* floating labels over base */
    "#basevis{position:relative!important}",
    "#kx-labels{position:absolute;inset:0;pointer-events:none;z-index:3}",
    ".kx-lab{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:3px}",
    ".kx-lab b{font-size:9px;font-weight:800;padding:3px 8px;border-radius:7px;white-space:nowrap;",
    "background:linear-gradient(180deg,#e9dcc0,#c9b88f);color:#2b1d0b;border:2px solid #7a5628;",
    "box-shadow:0 3px 8px rgba(0,0,0,.5);letter-spacing:.4px}",
    ".kx-lab .tr{width:64px;height:6px;border-radius:3px;background:#2b1d0b;border:1px solid #7a5628;overflow:hidden}",
    ".kx-lab .tr i{display:block;height:100%;background:linear-gradient(180deg,#9bff6a,#4fb02b)}",
    ".kx-lab span{font-size:8.5px;letter-spacing:.7px;color:#fff;text-shadow:0 1px 3px #000;white-space:nowrap}",
    ".kx-lab.max b{background:linear-gradient(180deg,#bff3ff,#7fd0e0)}"
  ].join("\n");

  function style() {
    if (document.getElementById("kx-style")) return;
    var s = document.createElement("style");
    s.id = "kx-style";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------- top bar ---------- */
  function topbar() {
    if (document.getElementById("kx-top")) return;
    var bar = node("div", "");
    bar.id = "kx-top";
    var hero = node("div", "");
    hero.id = "kx-hero";
    hero.innerHTML = '<img alt=""><span class="lv">1</span><div class="tx"><span class="pw">0</span>' +
      '<div class="en"><i style="width:0%"></i></div></div>';
    hero.onclick = function () { go("squad"); };
    bar.appendChild(hero);

    var pills = node("div", "");
    pills.id = "kx-pills";
    [
      ["kx-cr", "#ffcf4d"], ["kx-au", "#4de2ff"], ["kx-wv", "#ff5db1"],
      ["kx-bs", "#7dff9b"], ["kx-kl", "#ff8f4d"]
    ].forEach(function (d) {
      var p = node("div", "kx-pill");
      p.id = d[0];
      p.innerHTML = '<u style="background:' + d[1] + '"></u><b>0</b>';
      pills.appendChild(p);
    });
    bar.appendChild(pills);
    document.body.appendChild(bar);
  }

  /* ---------- left shortcuts ---------- */
  function left() {
    if (document.getElementById("kx-left")) return;
    var l = node("div", "");
    l.id = "kx-left";
    var a = node("button", "kx-sq", "\u2691");
    a.title = "Launch wave";
    var bd = node("b", "", "1");
    bd.id = "kx-wavebadge";
    a.appendChild(bd);
    a.onclick = function () { go("battle"); };
    var m = node("button", "kx-sq", "\u25A6");
    m.title = "Battlegrounds";
    m.onclick = function () { go("maps"); };
    var h = node("button", "kx-sq", "\u2302");
    h.title = "Home";
    h.onclick = function () { go("dash"); };
    l.appendChild(a); l.appendChild(m); l.appendChild(h);
    document.body.appendChild(l);
  }

  /* ---------- panel plumbing ---------- */
  function ensurePanel() {
    if (panel) return;
    var sc = node("div", "");
    sc.id = "kx-scrim";
    sc.onclick = closePanel;
    document.body.appendChild(sc);
    panel = node("div", "");
    panel.id = "kx-panel";
    panel.innerHTML = '<div class="ph"><b id="kx-pt"></b><button id="kx-px">\u2715</button></div>' +
      '<div class="pb" id="kx-pbody"></div>';
    document.body.appendChild(panel);
    document.getElementById("kx-px").onclick = closePanel;
  }
  var panelKind = null;
  function openPanel(kind, title, builder) {
    ensurePanel();
    panelKind = kind;
    document.getElementById("kx-pt").textContent = title;
    var body = document.getElementById("kx-pbody");
    body.innerHTML = "";
    builder(body);
    panel.classList.add("on");
    document.getElementById("kx-scrim").classList.add("on");
    syncDock();
  }
  function closePanel() {
    if (!panel) return;
    panel.classList.remove("on");
    document.getElementById("kx-scrim").classList.remove("on");
    panelKind = null;
    syncDock();
  }
  function rerender() {
    if (panelKind && PANELS[panelKind]) PANELS[panelKind](true);
  }

  /* ---------- panels ---------- */
  var PANELS = {};

  PANELS.build = function (again) {
    var A = api();
    if (!A) return;
    var go2 = function (body) {
      A.buildings().forEach(function (b) {
        var lv = A.level(b.building_id);
        var max = lv >= b.max_level;
        var cost = A.cost(b);
        var card = node("div", "kx-card");
        card.innerHTML = '<h4>' + esc(b.name.toUpperCase()) + '<small>L' + lv + ' / ' + b.max_level + '</small></h4>' +
          '<p class="kx-desc">' + esc(b.description || b.effect || "") + '</p>' +
          '<div class="kx-row"><span class="nm">Level</span><div class="kx-bar g"><i style="width:' +
          Math.round(lv / b.max_level * 100) + '%"></i></div><span class="vl">' + lv + '/' + b.max_level + '</span></div>' +
          '<div class="kx-row"><span class="nm">Effect</span><span class="vl" style="color:#9fd4ff">' + esc(b.effect || "") + '</span></div>';
        var tm = A.timer ? A.timer(b.building_id) : null;
        var btn;
        if (tm) {
          var left = Math.max(0, Math.ceil((tm.end - Date.now()) / 1000));
          card.innerHTML += '<div class="kx-row"><span class="nm">Upgrading</span>' +
            '<div class="kx-bar g"><i data-tb="' + b.building_id + '" style="width:' +
            Math.round((1 - left / tm.dur) * 100) + '%"></i></div>' +
            '<span class="vl" data-tm="' + b.building_id + '">' + clock(left) + '</span></div>';
          btn = node("button", "kx-act", "RUSH \u00B7 " + money(Math.max(10, Math.ceil(left * 2))) + " CR");
          btn.onclick = function () {
            var r = A.rush(b.building_id);
            toast(r.msg);
            refresh(); rerender();
          };
        } else {
          btn = node("button", "kx-act" + (max ? " off" : ""), max ? "MAXED" : "UPGRADE \u00B7 " + money(cost) + " CR");
          btn.onclick = function () {
            var r = A.upgrade(b.building_id);
            toast(r.msg);
            if (r.ok) { refresh(); rerender(); }
          };
        }
        card.appendChild(btn);
        body.appendChild(card);
      });
    };
    var body = document.getElementById("kx-pbody");
    if (again) { body.innerHTML = ""; go2(body); }
    else openPanel("build", "BUILD \u00B7 BASE STRUCTURES", go2);
  };

  PANELS.workers = function (again) {
    var A = api();
    if (!A) return;
    var go2 = function (body) {
      var G = A.G();
      var units = A.units();
      var card = node("div", "kx-card");
      card.innerHTML = '<h4>SQUAD ROSTER<small>' + units.length + ' unit types</small></h4>' +
        '<p class="kx-desc">Your deployable crew. Levels come from the Upgrade Portal.</p>';
      units.slice(0, 18).forEach(function (u) {
        var lv = A.unitLevel(u.name);
        var row = node("div", "kx-row");
        row.innerHTML = '<span class="nm">' + esc(u.name) + '</span><div class="kx-bar c"><i style="width:' +
          Math.round(lv / 5 * 100) + '%"></i></div><span class="vl">L' + lv + '</span>';
        card.appendChild(row);
      });
      var b = node("button", "kx-act", "OPEN UPGRADE PORTAL");
      b.onclick = function () { closePanel(); go("upgrade"); };
      card.appendChild(b);
      body.appendChild(card);
    };
    var body = document.getElementById("kx-pbody");
    if (again) { body.innerHTML = ""; go2(body); }
    else openPanel("workers", "WORKERS \u00B7 SQUAD", go2);
  };

  PANELS.production = function (again) {
    var A = api();
    if (!A) return;
    var go2 = function (body) {
      var G = A.G();
      var perWave = Math.round(160 + (G.wave || 1) * 22);
      var mint = A.level("mint") || A.level("credit_mint") || 0;
      var card = node("div", "kx-card");
      card.innerHTML = '<h4>PRODUCTION<small>per wave</small></h4>' +
        '<div class="kx-row"><span class="nm">Credits</span><div class="kx-bar"><i style="width:' +
        Math.min(100, perWave / 12) + '%"></i></div><span class="vl">+' + money(perWave) + '</span></div>' +
        '<div class="kx-row"><span class="nm">Kill bounty</span><div class="kx-bar g"><i style="width:' +
        Math.min(100, (G.kills || 0) / 20) + '%"></i></div><span class="vl">' + money(G.kills || 0) + ' kills</span></div>' +
        '<div class="kx-row"><span class="nm">Runs</span><div class="kx-bar c"><i style="width:' +
        Math.min(100, (G.runs || 0) * 10) + '%"></i></div><span class="vl">' + (G.runs || 0) + '</span></div>' +
        '<p class="kx-desc" style="margin-top:8px">Clear waves to earn credits. Combos raise the bounty on every kill.</p>';
      var b = node("button", "kx-act", "LAUNCH WAVE " + pad(G.wave || 1));
      b.onclick = function () { closePanel(); go("battle"); };
      card.appendChild(b);
      body.appendChild(card);
    };
    var body = document.getElementById("kx-pbody");
    if (again) { body.innerHTML = ""; go2(body); }
    else openPanel("production", "PRODUCTION", go2);
  };

  PANELS.storage = function (again) {
    var A = api();
    if (!A) return;
    var go2 = function (body) {
      var G = A.G();
      var card = node("div", "kx-card");
      card.innerHTML = '<h4>STORAGE<small>vault</small></h4>' +
        '<div class="kx-row"><span class="nm">Credits</span><span class="vl">' + money(G.coins) + '</span></div>' +
        '<div class="kx-row"><span class="nm">Aura</span><span class="vl">' + money(G.aura) + '</span></div>' +
        '<div class="kx-row"><span class="nm">Best wave</span><span class="vl">' + pad(G.best) + '</span></div>';
      body.appendChild(card);

      var inv = node("div", "kx-card");
      inv.innerHTML = '<h4>INVENTORY<small>abilities + gear</small></h4>';
      var grid = node("div", "kx-inv");
      var owned = (G.abUnlocked || []).slice(0, 15);
      var total = 20;
      for (var i = 0; i < total; i++) {
        var s = node("div", "kx-slot" + (owned[i] ? " full" : ""));
        s.innerHTML = owned[i] ? esc(String(owned[i]).replace(/_/g, " ")) : "";
        grid.appendChild(s);
      }
      inv.appendChild(grid);
      var b = node("button", "kx-act", "OPEN CHARACTER INVENTORY");
      b.onclick = function () { closePanel(); go("squad"); };
      inv.appendChild(b);
      body.appendChild(inv);
    };
    var body = document.getElementById("kx-pbody");
    if (again) { body.innerHTML = ""; go2(body); }
    else openPanel("storage", "STORAGE \u00B7 INVENTORY", go2);
  };

  PANELS.upgrades = function (again) {
    var A = api();
    if (!A) return;
    var go2 = function (body) {
      A.shop().forEach(function (it) {
        var rank = A.shopRank(it.id);
        var max = rank >= it.cost.length;
        var card = node("div", "kx-card");
        card.innerHTML = '<h4>' + esc(it.name.toUpperCase()) + '<small>RANK ' + rank + ' / ' + it.cost.length + '</small></h4>' +
          '<p class="kx-desc">' + esc(it.desc) + '</p>' +
          '<div class="kx-row"><span class="nm">Rank</span><div class="kx-bar g"><i style="width:' +
          Math.round(rank / it.cost.length * 100) + '%"></i></div><span class="vl">' + rank + '/' + it.cost.length + '</span></div>';
        var btn = node("button", "kx-act" + (max ? " off" : ""), max ? "MAXED" : "BUY \u00B7 " + money(it.cost[rank]) + " CR");
        btn.onclick = function () {
          var r = A.buyShop(it.id);
          toast(r.msg);
          if (r.ok) { refresh(); rerender(); }
        };
        card.appendChild(btn);
        body.appendChild(card);
      });
      var more = node("button", "kx-act", "FULL UPGRADE PORTAL");
      more.onclick = function () { closePanel(); go("upgrade"); };
      body.appendChild(more);
    };
    var body = document.getElementById("kx-pbody");
    if (again) { body.innerHTML = ""; go2(body); }
    else openPanel("upgrades", "UPGRADES \u00B7 FORTIFY", go2);
  };

  /* ---------- bottom dock ---------- */
  function dock() {
    if (document.getElementById("kx-dock")) return;
    var d = node("div", "");
    d.id = "kx-dock";
    [
      ["build", "\u2692", "BUILD"],
      ["workers", "\u263A", "WORKERS"],
      ["production", "\u2699", "PRODUCTION"],
      ["storage", "\u25A4", "STORAGE"],
      ["upgrades", "\u2B06", "UPGRADES"]
    ].forEach(function (t) {
      var b = node("button", "kx-d");
      b.dataset.k = t[0];
      b.innerHTML = "<em>" + t[1] + "</em>" + t[2];
      b.onclick = function () {
        if (panelKind === t[0]) { closePanel(); return; }
        PANELS[t[0]]();
      };
      d.appendChild(b);
    });
    document.body.appendChild(d);
  }
  function syncDock() {
    document.querySelectorAll(".kx-d").forEach(function (b) {
      b.classList.toggle("on", b.dataset.k === panelKind);
    });
  }

  /* ---------- live refresh ---------- */
  function refresh() {
    var s = save();
    var set = function (id, v) {
      var e = document.querySelector("#" + id + " b");
      if (e) e.textContent = v;
    };
    set("kx-cr", money(s.coins));
    set("kx-au", money(s.aura));
    set("kx-wv", pad(s.wave || 1));
    set("kx-bs", pad(s.best || 1));
    set("kx-kl", money(s.kills || 0));
    var wb = document.getElementById("kx-wavebadge");
    if (wb) wb.textContent = pad(s.wave || 1);

    var A = api();
    var h = document.getElementById("kx-hero");
    if (h && A) {
      try {
        var img = h.querySelector("img");
        var src = A.heroIcon();
        if (src && img.getAttribute("src") !== src) img.setAttribute("src", src);
      } catch (e) {}
      var lvl = Math.max(1, Math.floor(((s.best || 1) + (s.runs || 0)) / 2));
      h.querySelector(".lv").textContent = lvl;
      var power = 0;
      try {
        A.buildings().forEach(function (b) { power += A.level(b.building_id) * 120; });
        var shop = A.shop();
        shop.forEach(function (it) { power += A.shopRank(it.id) * 180; });
      } catch (e) {}
      power += (s.best || 1) * 90;
      h.querySelector(".pw").textContent = money(power);
      var pct = Math.min(100, Math.round(((s.kills || 0) % 200) / 2));
      h.querySelector(".en i").style.width = pct + "%";
    }

    var active = document.querySelector(".scr.on");
    var key = active ? active.id.replace("scr-", "") : "dash";
    var show = key !== "battle";
    ["kx-left"].forEach(function (id) {
      var e = document.getElementById(id);
      if (e) e.style.display = show ? "flex" : "none";
    });
    labels();
  }

  /* floating status labels over the 3D base */
  function labels() {
    var camp = document.getElementById("scr-camp");
    if (!camp || !camp.classList.contains("on")) return;
    var vis = document.getElementById("basevis");
    var A = api();
    if (!vis || !A) return;
    var box = document.getElementById("kx-labels");
    if (!box) {
      box = node("div", "");
      box.id = "kx-labels";
      vis.appendChild(box);
    }
    var spots = [[24, 22], [70, 26], [30, 66], [72, 70], [50, 46]];
    var list = A.buildings();
    for (var i = 0; i < Math.min(list.length, spots.length); i++) {
      var b = list[i];
      var lv = A.level(b.building_id);
      var max = lv >= b.max_level;
      var el = box.children[i];
      if (!el) {
        el = node("div", "kx-lab");
        el.innerHTML = "<b></b><div class='tr'><i></i></div><span></span>";
        box.appendChild(el);
      }
      el.style.left = spots[i][0] + "%";
      el.style.top = spots[i][1] + "%";
      el.className = "kx-lab" + (max ? " max" : "");
      el.children[0].textContent = (max ? "MAXED" : "L" + lv + " \u2192 L" + (lv + 1));
      el.children[1].firstChild.style.width = Math.round(lv / b.max_level * 100) + "%";
      el.children[2].textContent = b.name.toUpperCase();
    }
  }

  function measure() {
    var d = document.getElementById("kx-dock");
    if (!d) return;
    document.documentElement.style.setProperty("--kxd", Math.ceil(d.getBoundingClientRect().height) + "px");
  }
  function boot() {
    if (built) return;
    built = true;
    style();
    topbar();
    left();
    dock();
    measure();
    window.addEventListener("resize", measure);
    refresh();
    setInterval(refresh, 900);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 300); });
  } else {
    setTimeout(boot, 300);
  }
})();
