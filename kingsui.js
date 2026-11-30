/* NEON WASTELAND :: KINGDOM UI SHELL
   Adds a mobile kingdom-builder frame over the existing game:
   fixed resource bar up top, five-tab dock at the bottom, action rail
   on the right, and floating building status labels over the base view.
   Reads live values from the game's own save, so nothing is faked. */
(function () {
  "use strict";
  var KEY = "nw_siege_v2";
  var built = false;

  function g() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; }
  }
  function money(n) {
    n = Math.round(n || 0);
    if (n >= 1000000) return (n / 1000000).toFixed(2) + "M";
    if (n >= 1000) return (n / 1000).toFixed(2) + "K";
    return String(n);
  }
  function pad(n) { n = Math.floor(n || 0); return n < 10 ? "0" + n : String(n); }
  function go(scr) {
    if (window.NW_GAME && window.NW_GAME.go) { window.NW_GAME.go(scr); return; }
    var b = document.querySelector('#nav button[data-go="' + scr + '"]');
    if (b) b.click();
  }
  function node(tag, cls, html) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html !== undefined) d.innerHTML = html;
    return d;
  }

  var CSS = [
    /* frame padding so the fixed bars never cover content */
    "body{padding-top:56px!important;padding-bottom:76px!important}",
    "#nav{display:none!important}",

    /* ---------- top resource bar ---------- */
    "#kx-top{position:fixed;top:0;left:0;right:0;height:56px;z-index:60;display:flex;align-items:center;gap:6px;",
    "padding:0 8px;background:linear-gradient(180deg,rgba(10,14,22,.97),rgba(8,11,18,.92));",
    "border-bottom:1px solid rgba(80,220,255,.18);backdrop-filter:blur(8px);",
    "font-family:ui-monospace,'SF Mono',Menlo,monospace}",
    "#kx-av{width:38px;height:38px;border-radius:11px;flex:0 0 auto;display:flex;align-items:center;justify-content:center;",
    "background:linear-gradient(160deg,#12303a,#0a1620);border:1px solid rgba(80,220,255,.4);",
    "color:#4de2ff;font-size:11px;font-weight:800;letter-spacing:.5px;position:relative}",
    "#kx-av i{position:absolute;right:-3px;bottom:-3px;width:13px;height:13px;border-radius:50%;background:#7dff9b;",
    "border:2px solid #080b12;font-style:normal}",
    "#kx-pills{display:flex;gap:4px;flex:1 1 auto;min-width:0;overflow-x:auto;scrollbar-width:none}",
    "#kx-pills::-webkit-scrollbar{display:none}",
    ".kx-pill{display:flex;align-items:center;gap:4px;flex:0 0 auto;padding:4px 7px;border-radius:9px;",
    "background:rgba(20,28,40,.9);border:1px solid rgba(90,120,160,.28);font-size:10px;line-height:1;color:#cfe6ff}",
    ".kx-pill b{font-size:11px;color:#fff;font-weight:800}",
    ".kx-pill u{width:9px;height:9px;border-radius:2px;display:inline-block;text-decoration:none}",
    "#kx-tools{display:flex;gap:4px;flex:0 0 auto}",
    ".kx-ico{width:32px;height:32px;border-radius:9px;border:1px solid rgba(90,120,160,.28);",
    "background:rgba(20,28,40,.9);color:#9fd4ff;font-size:13px;display:flex;align-items:center;justify-content:center;",
    "cursor:pointer;padding:0}",

    /* ---------- right action rail ---------- */
    "#kx-rail{position:fixed;right:7px;top:50%;transform:translateY(-50%);z-index:58;display:flex;",
    "flex-direction:column;gap:7px}",
    ".kx-rb{width:38px;height:38px;border-radius:11px;border:1px solid rgba(90,120,160,.3);",
    "background:rgba(14,20,30,.92);color:#9fd4ff;font-size:15px;display:flex;align-items:center;",
    "justify-content:center;cursor:pointer;padding:0;position:relative}",
    ".kx-rb b{position:absolute;top:-5px;right:-5px;min-width:15px;height:15px;border-radius:8px;",
    "background:#ff4d6a;color:#fff;font-size:9px;line-height:15px;text-align:center;padding:0 3px;font-weight:800}",

    /* ---------- left combat ---------- */
    "#kx-combat{position:fixed;left:7px;top:56%;transform:translateY(-50%);z-index:58;width:42px;height:42px;",
    "border-radius:12px;border:1px solid rgba(255,90,120,.45);background:rgba(40,12,20,.92);",
    "color:#ff8fa3;font-size:17px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}",
    "#kx-combat b{position:absolute;top:-5px;right:-5px;min-width:15px;height:15px;border-radius:8px;",
    "background:#ff4d6a;color:#fff;font-size:9px;line-height:15px;text-align:center;font-weight:800}",

    /* ---------- bottom dock ---------- */
    "#kx-nav{position:fixed;left:0;right:0;bottom:0;height:70px;z-index:60;display:flex;",
    "background:linear-gradient(0deg,rgba(8,11,18,.99),rgba(12,17,26,.94));",
    "border-top:1px solid rgba(80,220,255,.18);backdrop-filter:blur(8px);",
    "font-family:ui-monospace,'SF Mono',Menlo,monospace;padding-bottom:env(safe-area-inset-bottom)}",
    ".kx-tab{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;",
    "background:none;border:0;color:#6f8aa6;font-size:8.5px;letter-spacing:.6px;cursor:pointer;",
    "padding:6px 0 0;position:relative;font-family:inherit}",
    ".kx-tab em{font-size:17px;font-style:normal;line-height:1}",
    ".kx-tab.on{color:#4de2ff}",
    ".kx-tab.on::before{content:'';position:absolute;top:0;left:18%;right:18%;height:2px;",
    "background:#4de2ff;border-radius:0 0 3px 3px;box-shadow:0 0 10px #4de2ff}",
    ".kx-tab b{position:absolute;top:4px;right:calc(50% - 20px);min-width:14px;height:14px;border-radius:7px;",
    "background:#ff4d6a;color:#fff;font-size:9px;line-height:14px;text-align:center;font-weight:800;padding:0 3px}",

    /* ---------- floating building labels ---------- */
    "#basevis{position:relative!important}",
    "#kx-labels{position:absolute;inset:0;pointer-events:none;z-index:3}",
    ".kx-lab{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;",
    "align-items:center;gap:2px;font-family:ui-monospace,'SF Mono',Menlo,monospace}",
    ".kx-lab span{font-size:8.5px;letter-spacing:.7px;color:#bcd7ea;text-shadow:0 1px 3px #000;white-space:nowrap}",
    ".kx-lab b{font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px;white-space:nowrap;",
    "background:rgba(8,14,20,.86);border:1px solid rgba(80,220,255,.35);color:#7dff9b;",
    "box-shadow:0 0 12px rgba(80,220,255,.18)}",
    ".kx-lab.warn b{color:#ffcf4d;border-color:rgba(255,207,77,.45)}",
    ".kx-lab.idle b{color:#8fb0c6;border-color:rgba(120,150,175,.3)}",
    "#kx-status{position:absolute;left:50%;top:8px;transform:translateX(-50%);z-index:4;",
    "font-family:ui-monospace,'SF Mono',Menlo,monospace;font-size:9px;letter-spacing:1.2px;",
    "color:#8fd6ff;background:rgba(8,14,20,.78);border:1px solid rgba(80,220,255,.25);",
    "padding:4px 10px;border-radius:20px;white-space:nowrap;pointer-events:none}"
  ].join("\n");

  function style() {
    if (document.getElementById("kx-style")) return;
    var s = document.createElement("style");
    s.id = "kx-style";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function topbar() {
    if (document.getElementById("kx-top")) return;
    var bar = node("div", "");
    bar.id = "kx-top";

    var av = node("div", "", "HQ");
    av.id = "kx-av";
    av.appendChild(node("i", ""));

    var pills = node("div", "");
    pills.id = "kx-pills";
    var defs = [
      { id: "kx-credits", c: "#ffcf4d", t: "CR" },
      { id: "kx-aura", c: "#4de2ff", t: "AU" },
      { id: "kx-wave", c: "#ff5db1", t: "W" },
      { id: "kx-best", c: "#7dff9b", t: "B" },
      { id: "kx-kills", c: "#ff8f4d", t: "K" }
    ];
    defs.forEach(function (d) {
      var p = node("div", "kx-pill");
      p.id = d.id;
      p.innerHTML = '<u style="background:' + d.c + '"></u><b>0</b>';
      pills.appendChild(p);
    });

    var tools = node("div", "");
    tools.id = "kx-tools";
    var t1 = node("button", "kx-ico", "\u2699");
    t1.title = "Upgrades";
    t1.onclick = function () { go("upgrade"); };
    var t2 = node("button", "kx-ico", "\u26A1");
    t2.title = "Squad";
    t2.onclick = function () { go("squad"); };
    tools.appendChild(t1);
    tools.appendChild(t2);

    bar.appendChild(av);
    bar.appendChild(pills);
    bar.appendChild(tools);
    document.body.appendChild(bar);
  }

  function rail() {
    if (document.getElementById("kx-rail")) return;
    var r = node("div", "");
    r.id = "kx-rail";
    var items = [
      { i: "\u2302", t: "Base camp", go: "camp" },
      { i: "\u2694", t: "Upgrade portal", go: "upgrade" },
      { i: "\u25C8", t: "Character inventory", go: "squad" },
      { i: "\u25A6", t: "Battlegrounds", go: "maps" }
    ];
    items.forEach(function (it) {
      var b = node("button", "kx-rb", it.i);
      b.title = it.t;
      b.onclick = function () { go(it.go); };
      r.appendChild(b);
    });
    document.body.appendChild(r);

    var c = node("button", "", "\u2694");
    c.id = "kx-combat";
    c.title = "Launch wave";
    c.appendChild(node("b", "", "1"));
    c.onclick = function () { go("battle"); };
    document.body.appendChild(c);
  }

  function dock() {
    if (document.getElementById("kx-nav")) return;
    var d = node("div", "");
    d.id = "kx-nav";
    var tabs = [
      { k: "dash", i: "\u25CF", t: "BASE" },
      { k: "camp", i: "\u25A3", t: "CAMP" },
      { k: "upgrade", i: "\u2692", t: "FORGE" },
      { k: "squad", i: "\u25D0", t: "SQUAD" },
      { k: "maps", i: "\u25A6", t: "WORLD" }
    ];
    tabs.forEach(function (t) {
      var b = node("button", "kx-tab");
      b.dataset.k = t.k;
      b.innerHTML = "<em>" + t.i + "</em>" + t.t;
      b.onclick = function () { go(t.k); };
      d.appendChild(b);
    });
    document.body.appendChild(d);
  }

  var lastWave = null;
  function refresh() {
    var s = g();
    var set = function (id, v) {
      var e = document.querySelector("#" + id + " b");
      if (e) e.textContent = v;
    };
    set("kx-credits", money(s.coins));
    set("kx-aura", money(s.aura));
    set("kx-wave", pad(s.wave || 1));
    set("kx-best", pad(s.best || 1));
    set("kx-kills", money(s.kills || 0));

    var cb = document.querySelector("#kx-combat b");
    if (cb) cb.textContent = pad(s.wave || 1);

    var active = document.querySelector(".scr.on");
    var key = active ? active.id.replace("scr-", "") : "dash";
    document.querySelectorAll(".kx-tab").forEach(function (b) {
      b.classList.toggle("on", b.dataset.k === key);
    });
    lastWave = s.wave;
    labels();
  }

  /* floating building labels over the 3D base view */
  function labels() {
    var camp = document.getElementById("scr-camp");
    if (!camp || !camp.classList.contains("on")) return;
    var vis = document.getElementById("basevis");
    if (!vis) return;
    var box = document.getElementById("kx-labels");
    if (!box) {
      box = node("div", "");
      box.id = "kx-labels";
      vis.appendChild(box);
    }
    var rows = document.querySelectorAll("#plots .plot");
    if (!rows.length) return;
    var spots = [
      [26, 20], [66, 26], [34, 60], [70, 68]
    ];
    var have = box.children.length;
    for (var i = 0; i < Math.min(rows.length, spots.length); i++) {
      var name = rows[i].querySelector(".m b");
      if (!name) continue;
      var txt = name.textContent.replace(/\s*·\s*L(\d+)\/(\d+)/, function (m, lv, mx) { return " L" + lv; });
      var lvNow = (name.textContent.match(/L(\d+)\/(\d+)/) || [])[1];
      var lvMax = (name.textContent.match(/L(\d+)\/(\d+)/) || [])[2];
      var full = lvNow && lvMax && lvNow === lvMax;
      var el;
      if (i < have) el = box.children[i];
      else {
        el = node("div", "kx-lab");
        el.innerHTML = "<span></span><b></b>";
        box.appendChild(el);
      }
      el.style.left = spots[i][0] + "%";
      el.style.top = spots[i][1] + "%";
      el.className = "kx-lab" + (full ? " idle" : "");
      el.children[0].textContent = txt.replace(/ L\d+$/, "").toUpperCase();
      el.children[1].textContent = full ? "MAXED" : "L" + lvNow + " \u00B7 UPGRADE";
    }
    var st = document.getElementById("kx-status");
    if (!st) {
      st = node("div", "");
      st.id = "kx-status";
      vis.appendChild(st);
    }
    var s = g();
    st.textContent = "BASE ONLINE \u00B7 WAVE " + pad(s.wave || 1) + " \u00B7 BEST " + pad(s.best || 1);
  }

  function boot() {
    if (built) return;
    built = true;
    style();
    topbar();
    rail();
    dock();
    refresh();
    setInterval(refresh, 900);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 260); });
  } else {
    setTimeout(boot, 260);
  }
})();
