/* ===== Farm Legends card system =====
   Card look after Blair's Marvel SNAP reference: blue cost circle top-left,
   orange power hexagon top-right, art filling the frame, name plate at the bottom.
   Pack select -> animation -> cards populate. Same card is used in the card book. */

(function () {
  "use strict";

  var CARDS = (window.CARD_DATA && window.CARD_DATA.cards) || [];
  var ICONS = window.CARD_ICONS || {};

  /* element identity: bed gradient + glow */
  var ELEMENT = {
    Dark:    { a: "#3a2159", b: "#0d0a16", g: "#8b5cf6" },
    Earth:   { a: "#5d4526", b: "#171009", g: "#c08a3e" },
    Fire:    { a: "#6b2415", b: "#180a06", g: "#f2711c" },
    Light:   { a: "#6b5a20", b: "#1a160a", g: "#ffd75e" },
    Magic:   { a: "#4a2160", b: "#130a1a", g: "#c05fd6" },
    Metal:   { a: "#38414d", b: "#0d1014", g: "#9fb0c2" },
    Nature:  { a: "#1f4a2a", b: "#08130c", g: "#4caf50" },
    Special: { a: "#144a52", b: "#06151a", g: "#29b6c4" },
    Thunder: { a: "#4a4114", b: "#141204", g: "#ffe02e" },
    Water:   { a: "#123a63", b: "#06101c", g: "#2f7fd6" }
  };

  /* creature keyword -> CC0 game-icons.net icon */
  var ART_RULES = [
    ["kitten", "cat"], ["cat", "cat"], ["feline", "cat"],
    ["direwolf", "direwolf"], ["werewolf", "werewolf"], ["wolf", "wolf-head"], ["howl", "wolf-howl"],
    ["stag", "deer-head"], ["deer", "deer"], ["antler", "deer-head"],
    ["fox", "fox"], ["boar", "boar"], ["pig", "boar"],
    ["bear", "bear-head"], ["lion", "lion"],
    ["serpent", "sea-serpent"], ["snake", "sand-snake"], ["viper", "rattlesnake"], ["venom", "snake-bite"],
    ["ghost", "floating-ghost"], ["spirit", "ghost"], ["phantom", "ghost-ally"], ["wraith", "floating-ghost"],
    ["scorpion", "scorpion"], ["mantis", "praying-mantis"], ["beetle", "beetle-shell"],
    ["golem", "golem-head"], ["imp", "imp"], ["troll", "troll"],
    ["turtle", "sea-turtle"], ["crab", "crab"],
    ["raven", "raven"], ["crow", "crow-dive"], ["owl", "barn-owl"],
    ["spider", "spider-face"], ["thunderbird", "eagle-head"], ["phoenix", "eagle-head"],
    ["bird", "desert-eagle"], ["eagle", "desert-eagle"], ["hawk", "hawk-emblem"],
    ["dragon", "dragon-head"], ["drake", "dragon-head"], ["wyrm", "dragon-breath"],
    ["bat", "bat"], ["skull", "skull"], ["skeleton", "skull"],
    ["reaper", "skull"], ["bone", "skull"],
    ["tower", "tower"], ["spire", "tower"], ["castle", "castle"], ["vault", "castle"],
    ["mirror", "mirror"], ["shield", "shield"], ["sword", "sword"], ["blade", "sword"],
    ["crown", "crown"], ["crystal", "crystal"], ["gem", "gem"],
    ["potion", "potion"], ["book", "book"], ["clock", "clock"], ["time", "clock"],
    ["portal", "portal"], ["rift", "portal"], ["orb", "orb"],
    ["flame", "flame"], ["fire", "flame"], ["inferno", "flame"],
    ["ice", "snowflake"], ["frost", "snowflake"],
    ["leaf", "leaf"], ["forest", "leaf"], ["vine", "leaf"],
    ["water", "droplet"], ["wave", "droplet"], ["tide", "droplet"],
    ["mountain", "mountain"], ["rock", "mountain"], ["stone", "mountain"],
    ["wind", "wind"], ["gust", "tornado"], ["storm", "tornado"],
    ["light", "sun"], ["sun", "sun"], ["moon", "moon"], ["star", "star"],
    ["chain", "chain"], ["key", "key"], ["lock", "lock"],
    ["hammer", "hammer"], ["anvil", "anvil"], ["forge", "anvil"],
    ["bow", "bow"], ["arrow", "bow"], ["spear", "spear"], ["axe", "axe"],
    ["claw", "claw"], ["fang", "claw"], ["eye", "beast-eye"], ["watcher", "beast-eye"]
  ];

  var FALLBACK = { Dark: "skull", Light: "sun", Fire: "flame", Water: "droplet",
    Nature: "leaf", Earth: "mountain", Thunder: "tornado", Magic: "orb",
    Metal: "shield", Special: "beast-eye" };

  function artFor(card) {
    var hay = (card.name + " " + card.prompt).toLowerCase();
    for (var i = 0; i < ART_RULES.length; i++) {
      if (hay.indexOf(ART_RULES[i][0]) !== -1 && ICONS[ART_RULES[i][1]]) return ART_RULES[i][1];
    }
    var fb = FALLBACK[card.element] || "beast-eye";
    return ICONS[fb] ? fb : "skull";
  }

  function costOf(card) {
    return { Common: 1, Uncommon: 2, Rare: 3, Epic: 4, Legendary: 5, Mythic: 6 }[card.tier] || 1;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------- the card, one component used everywhere ---------- */
  function cardHTML(card, opts) {
    opts = opts || {};
    var el = ELEMENT[card.element] || ELEMENT.Special;
    var icon = artFor(card);
    var src = ICONS[icon] || "";
    var art = card.art
      ? '<img class="photo" src="' + esc(card.art) + '" alt="">'
      : '<div class="glyph" style="--m:url(\'' + src + '\');--g1:' + el.g + ';--g2:' + el.a + '"></div>';
    var bed = "radial-gradient(circle at 50% 34%," + el.a + " 0%," + el.b + " 76%)";
    var floor = card.art ? "" : '<div class="floor"></div>';
    return '<div class="fc" data-r="' + (card.stars || 1) + '" data-id="' + esc(card.id) + '">' +
      '<div class="fc-art"><div class="bed" style="--bed:' + bed + '"></div>' +
      '<div class="spot"></div>' + floor + art + '</div>' +
      (opts.noFoil ? "" : '<div class="fc-foil"></div>') +
      '<div class="fc-cost">' + costOf(card) + '</div>' +
      '<div class="fc-power">' + (card.atk != null ? card.atk : "?") + '</div>' +
      '<div class="fc-name">' + esc(card.name) + '</div>' +
      '</div>';
  }

  function backHTML() {
    return '<div class="fc-back"><span>FARM<br>LEGENDS</span></div>';
  }

  /* ---------- state ---------- */
  var state = {
    tab: "book",
    owned: {},
    current: null,
    revealed: 0,
    dealing: false
  };
  CARDS.forEach(function (c) { state.owned[c.id] = true; });

  /* ---------- packs ---------- */
  var PACK_DEFS = [
    { key: "Dark", name: "Dark Pack", desc: "Shadow creatures. Absorb, hex and drain.", color: "#8b5cf6", count: 5 },
    { key: "Thunder", name: "Thunder Pack", desc: "Storm beasts that strike from above.", color: "#ffe02e", count: 5 },
    { key: "Fire", name: "Fire Pack", desc: "Burn, veil and inferno creatures.", color: "#f2711c", count: 5 },
    { key: "Water", name: "Water Pack", desc: "Tide and frost specialists.", color: "#2f7fd6", count: 5 },
    { key: "Nature", name: "Nature Pack", desc: "Grove dwellers and wild growth.", color: "#4caf50", count: 5 },
    { key: "Special", name: "Special Pack", desc: "Elementless and one of a kind.", color: "#29b6c4", count: 5 }
  ];

  function poolFor(key) {
    var pool = CARDS.filter(function (c) { return c.element === key; });
    return pool.length ? pool : CARDS;
  }

  /* weighted rarity draw, so a pack feels like a pack */
  var WEIGHTS = { 1: 50, 2: 26, 3: 15, 4: 7, 5: 2, 6: 1 };
  function drawCard(pool) {
    var bag = [];
    pool.forEach(function (c) {
      var w = WEIGHTS[c.stars] || 10;
      for (var i = 0; i < w; i++) bag.push(c);
    });
    if (!bag.length) return pool[0];
    return bag[Math.floor(Math.random() * bag.length)];
  }

  function openPack(key) {
    var def = PACK_DEFS.filter(function (p) { return p.key === key; })[0];
    if (!def) return null;
    var pool = poolFor(key);
    var drawn = [];
    var seen = {};
    while (drawn.length < def.count) {
      var c = drawCard(pool);
      if (seen[c.id]) continue;
      seen[c.id] = true;
      drawn.push(c);
    }
    drawn.sort(function (a, b) { return (a.stars || 1) - (b.stars || 1); });
    drawn.forEach(function (c) { state.owned[c.id] = true; });
    return { pack: def, cards: drawn };
  }

  /* ---------- reveal sequence ---------- */
  var revealEl, flashEl, packWrap, dealtEl, revealBar, revealTimer = [];

  function clearTimers() {
    revealTimer.forEach(clearTimeout);
    revealTimer = [];
  }
  function later(fn, ms) { revealTimer.push(setTimeout(fn, ms)); }

  function playReveal(result) {
    clearTimers();
    state.dealing = true;
    state.revealed = 0;
    revealEl.classList.add("on");
    dealtEl.innerHTML = "";
    revealBar.textContent = "OPENING";
    packWrap.className = "";
    packWrap.style.display = "flex";
    var seal = document.getElementById("packSeal");
    if (seal) seal.textContent = result.pack.name.toUpperCase();

    later(function () { packWrap.classList.add("shake"); }, 120);
    later(function () {
      packWrap.classList.remove("shake");
      packWrap.classList.add("burst");
      flashEl.classList.remove("go");
      void flashEl.offsetWidth;
      flashEl.classList.add("go");
    }, 1500);
    later(function () {
      packWrap.style.display = "none";
      buildDealt(result.cards);
    }, 2000);
  }

  function buildDealt(cards) {
    dealtEl.innerHTML = "";
    cards.forEach(function (c, i) {
      var d = document.createElement("div");
      d.className = "deal";
      d.innerHTML = '<div class="flipper">' + cardHTML(c, { noFoil: false }) + backHTML() + '</div>' +
        '<div class="newtag">NEW</div>';
      dealtEl.appendChild(d);
      later(function () { d.classList.add("in"); }, 60 * i);
      later(function () {
        d.classList.add("flipped");
        state.revealed++;
        revealBar.textContent = state.revealed + " / " + cards.length + "  TAP TO CONTINUE";
      }, 420 + 260 * i);
    });
    later(function () {
      state.dealing = false;
      revealBar.textContent = "TAP TO COLLECT";
    }, 460 + 260 * cards.length);
  }

  function closeReveal() {
    clearTimers();
    revealEl.classList.remove("on");
    packWrap.style.display = "none";
    dealtEl.innerHTML = "";
    state.dealing = false;
    render();
  }

  /* ---------- rendering ---------- */
  function render() {
    var grid = document.getElementById("grid");
    var packs = document.getElementById("packs");
    var bookView = document.getElementById("bookView");
    var packView = document.getElementById("packView");

    bookView.style.display = state.tab === "book" ? "block" : "none";
    packView.style.display = state.tab === "packs" ? "block" : "none";
    document.getElementById("count").textContent = CARDS.length + " CARDS";

    if (state.tab === "book") {
      grid.innerHTML = CARDS.map(function (c) {
        return '<div class="cell" data-open="' + esc(c.id) + '">' + cardHTML(c, { noFoil: true }) + '</div>';
      }).join("");
    } else {
      packs.innerHTML = PACK_DEFS.map(function (p) {
        var n = poolFor(p.key).length;
        return '<div class="pack" data-pack="' + p.key + '" style="--pc:' + p.color + '">' +
          '<div class="glow"></div>' +
          '<h3>' + p.name + '</h3>' +
          '<p>' + p.desc + '</p>' +
          '<div class="meta"><span class="pill">' + p.count + ' CARDS</span>' +
          '<span class="pill">' + n + ' IN SET</span></div>' +
          '</div>';
      }).join("");
    }
  }

  /* ---------- card viewer ---------- */
  function openCard(id) {
    var c = CARDS.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    state.current = c;
    document.getElementById("bigCard").innerHTML = cardHTML(c);
    document.getElementById("vName").textContent = c.name;
    document.getElementById("vSub").innerHTML =
      '<span class="chip">' + esc(c.element).toUpperCase() + '</span>' +
      '<span class="chip">' + esc(c.tier).toUpperCase() + '</span>' +
      '<span class="chip">' + "★".repeat(c.stars || 1) + '</span>';
    document.getElementById("vStats").innerHTML =
      stat(c.hp, "HP") + stat(c.atk, "ATK") + stat(c.def, "DEF") + stat(c.spd, "SPD");
    document.getElementById("vStory").textContent = c.story || "";
    document.getElementById("vSkill").innerHTML =
      '<span>SKILL</span><b>' + esc(c.skill || "None") + '</b>';
    document.getElementById("viewer").classList.add("on");
  }

  function stat(v, label) {
    return '<div class="stat"><b>' + (v == null ? "?" : v) + '</b><span>' + label + '</span></div>';
  }

  function closeCard() {
    document.getElementById("viewer").classList.remove("on");
    state.current = null;
  }

  /* ---------- wiring ---------- */
  function boot() {
    revealEl = document.getElementById("reveal");
    flashEl = document.getElementById("flash");
    packWrap = document.getElementById("packWrap");
    dealtEl = document.getElementById("dealt");
    revealBar = document.getElementById("revealBar");

    document.getElementById("tabBook").onclick = function () { state.tab = "book"; syncTabs(); render(); };
    document.getElementById("tabPacks").onclick = function () { state.tab = "packs"; syncTabs(); render(); };

    document.getElementById("grid").addEventListener("click", function (ev) {
      var cell = ev.target.closest("[data-open]");
      if (cell) openCard(cell.getAttribute("data-open"));
    });

    document.getElementById("packs").addEventListener("click", function (ev) {
      var p = ev.target.closest("[data-pack]");
      if (!p) return;
      var res = openPack(p.getAttribute("data-pack"));
      if (res) playReveal(res);
    });

    document.getElementById("vClose").onclick = closeCard;
    document.getElementById("viewer").addEventListener("click", function (ev) {
      if (ev.target.id === "viewer") closeCard();
    });

    revealEl.addEventListener("click", function () {
      if (state.dealing) return;
      closeReveal();
    });

    syncTabs();
    render();
  }

  function syncTabs() {
    document.getElementById("tabBook").classList.toggle("on", state.tab === "book");
    document.getElementById("tabPacks").classList.toggle("on", state.tab === "packs");
  }

  /* ---------- public surface, used by tests ---------- */
  window.CARDS = {
    cards: CARDS,
    icons: ICONS,
    state: state,
    cardHTML: cardHTML,
    artFor: artFor,
    costOf: costOf,
    packs: PACK_DEFS,
    openPack: openPack,
    playReveal: playReveal,
    closeReveal: closeReveal,
    openCard: openCard,
    closeCard: closeCard,
    render: render
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
