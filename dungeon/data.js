/* DUNGEON HUNTERS data. Plain script, no modules. Everything the game and the
   hero menu read lives here so balance is one file.

   ART: KayKit Adventurers (heroes) + KayKit Skeletons (enemies), CC0, one
   family with one rig and one animation set, per Blair's one-family rule.
   Icons are drawn as inline SVG so no extra downloads are needed. */
(function (g) {
  "use strict";

  /* ---------- the 11 gear slots of the Mini Legion paperdoll ---------- */
  /* Left column top to bottom, right column top to bottom, as in the reference. */
  var SLOTS = {
    left:  ["head", "neck", "shoulders", "chest", "wrists", "hands"],
    right: ["back", "waist", "legs", "feet", "ring", "trinket"],
    bottom: ["weapon", "offhand", "charm"]
  };
  var SLOT_LABEL = {
    head: "Helm", neck: "Amulet", shoulders: "Shoulders", chest: "Chest",
    wrists: "Bracers", hands: "Gauntlets", back: "Cloak", waist: "Belt",
    legs: "Greaves", feet: "Boots", ring: "Ring", trinket: "Trinket",
    weapon: "Weapon", offhand: "Off-hand", charm: "Charm"
  };

  /* ---------- rarity: colour is the frame, as in the reference ---------- */
  var RARITY = {
    common:    { name: "Common",    col: "#9aa3ab", mult: 1.00 },
    uncommon:  { name: "Uncommon",  col: "#5fc98a", mult: 1.25 },
    rare:      { name: "Rare",      col: "#4fa3e3", mult: 1.55 },
    epic:      { name: "Epic",      col: "#c35cf0", mult: 1.95 },   /* the magenta frame */
    legendary: { name: "Legendary", col: "#f0a93f", mult: 2.50 }
  };
  var RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary"];

  /* ---------- heroes ---------- */
  /* model = KayKit Adventurers file. weaponMount tells the hand which gear
     piece to show. Stats follow the reference attribute block:
     Strength / Agility / Stamina / Intellect / Spirit. */
  var HEROES = [
    {
      id: "barb", name: "Gorrak", cls: "Barbarian", role: "Bruiser",
      model: "Barbarian", level: 1, hammer: true,
      colour: "#d9763a", blurb: "Two-handed war hammer. Hits hard, takes hits harder.",
      attrs: { str: 14, agi: 8, sta: 14, int: 2, spi: 4 },
      base: { hp: 120, mp: 20 },
      skills: ["smash", "warcry", "whirl"], atkClip: "2H_Melee_Attack_Chop"
    },
    {
      id: "knight", name: "Seraphine", cls: "Knight", role: "Tank",
      model: "Knight", level: 1,
      colour: "#4f8cff", blurb: "Shield wall. Draws fire so the squad survives.",
      attrs: { str: 11, agi: 5, sta: 16, int: 4, spi: 8 },
      base: { hp: 140, mp: 24 },
      skills: ["bash", "guard", "rally"], atkClip: "1H_Melee_Attack_Slice_Diagonal"
    },
    {
      id: "mage", name: "Veyla", cls: "Mage", role: "Caster",
      model: "Mage", level: 1,
      colour: "#b266ff", blurb: "Glass cannon. Burns whole rooms, folds if touched.",
      attrs: { str: 3, agi: 7, sta: 7, int: 16, spi: 11 },
      base: { hp: 80, mp: 70 },
      skills: ["firebolt", "frost", "heal"], atkClip: "Throw"
    }
  ];

  /* ---------- skills ---------- */
  /* kind: dmg | aoe | heal | buff | guard.  clip = KayKit animation. */
  var SKILLS = {
    smash:    { name: "Hammer Smash", kind: "dmg",  cost: 0,  pow: 1.5, clip: "2H_Melee_Attack_Spin",  desc: "A crushing overhead blow." },
    warcry:   { name: "War Cry",      kind: "buff", cost: 8,  stat: "atk", amt: 0.30, turns: 3, clip: "2H_Ranged_Aiming", desc: "+30% attack for 3 turns." },
    whirl:    { name: "Whirlwind",    kind: "aoe",  cost: 14, pow: 0.9, clip: "2H_Melee_Attack_Spinning", desc: "Hits every enemy." },
    bash:     { name: "Shield Bash",  kind: "dmg",  cost: 0,  pow: 1.0, clip: "1H_Melee_Attack_Stab",  desc: "Stuns nothing yet, but it stings." },
    guard:    { name: "Guard",        kind: "guard",cost: 6,  amt: 0.55, turns: 2, clip: "Blocking", desc: "Take 55% less damage for 2 turns." },
    rally:    { name: "Rally",        kind: "buff", cost: 10, stat: "def", amt: 0.30, turns: 3, clip: "Cheer", desc: "+30% defence for 3 turns." },
    firebolt: { name: "Firebolt",     kind: "dmg",  cost: 8,  pow: 1.9, clip: "Spellcast_Shoot",      desc: "A bolt of flame.", magic: true },
    frost:    { name: "Frost Nova",   kind: "aoe",  cost: 18, pow: 1.0, clip: "Spellcasting",      desc: "Ice on every enemy.", magic: true },
    heal:     { name: "Mend",         kind: "heal", cost: 12, pow: 1.4, clip: "Spellcast_Raise",       desc: "Restores one ally." }
  };

  /* ---------- gear ---------- */
  /* One stat bundle per item, scaled by rarity. Each carries the same fields
     the Part 7 item card needs: level, score, stars, base and subs. */
  function G(id, slot, name, rarity, lvl, stats, flavour) {
    return { id: id, slot: slot, name: name, rarity: rarity, level: lvl, stats: stats, flavour: flavour };
  }
  var GEAR = [
    /* weapons */
    G("w_hammer",  "weapon", "Ironbreaker Hammer", "rare",      6, { atk: 26, crit: 4 }, "Heavy enough to dent a door."),
    G("w_maul",    "weapon", "Rune-Etched Maul",   "epic",     10, { atk: 44, crit: 7 }, "The runes hum before it lands."),
    G("w_sword",   "weapon", "Arming Sword",       "uncommon",  3, { atk: 16, crit: 3 }, "Honest steel."),
    G("w_staff",   "weapon", "Ember Staff",        "rare",      6, { atk: 12, mag: 28 }, "Warm to the touch."),
    G("w_sun",     "weapon", "Sunforged Blade",    "legendary",14, { atk: 62, crit: 12 }, "Forged at the bottom of the dungeon."),
    /* offhand */
    G("o_kite",    "offhand","Kite Shield",        "uncommon",  3, { def: 18, hp: 20 }, "Dented, dependable."),
    G("o_tower",   "offhand","Tower Shield",       "epic",     10, { def: 40, hp: 55 }, "A wall you carry."),
    G("o_tome",    "offhand","Cinder Tome",        "rare",      6, { mag: 20, mp: 18 }, "The pages are still warm."),
    /* head */
    G("h_helm",    "head",   "Iron Helm",          "common",    1, { def: 8,  hp: 14 }, "Standard issue."),
    G("h_great",   "head",   "Great Helm",         "rare",      6, { def: 22, hp: 34 }, "Visor slit, no peripheral vision."),
    G("h_crown",   "head",   "Dungeon King's Crown","legendary",14, { def: 30, hp: 60, atk: 12 }, "It was waiting for you."),
    /* neck */
    G("n_charm",   "neck",   "Bone Talisman",      "uncommon",  3, { hp: 24, mag: 8 }, "Rattles when something's near."),
    G("n_amulet",  "neck",   "Ruby Amulet",        "epic",     10, { hp: 70, atk: 14 }, "Pulses like a slow heartbeat."),
    /* shoulders */
    G("s_pauld",   "shoulders","Steel Pauldrons",  "rare",      6, { def: 20, hp: 26 }, "Spiked, because why not."),
    G("s_mantle",  "shoulders","Fur Mantle",       "uncommon",  3, { def: 10, hp: 30 }, "Smells like a wet dog."),
    /* chest */
    G("c_plate",   "chest",  "Plate Cuirass",      "epic",     10, { def: 46, hp: 80 }, "Cold and very heavy."),
    G("c_leather", "chest",  "Leather Jerkin",     "common",    1, { def: 12, hp: 22 }, "Light, quiet, forgiving."),
    G("c_robe",    "chest",  "Ember Robes",        "rare",      6, { def: 12, mag: 18, mp: 20 }, "Singed at the hem."),
    /* wrists */
    G("r_brace",   "wrists", "Spiked Bracers",     "rare",      6, { atk: 10, def: 8 }, "Elbows become weapons."),
    G("r_wrap",    "wrists", "Cloth Wraps",        "common",    1, { def: 4 }, "Better than nothing."),
    /* hands */
    G("g_gaunt",   "hands",  "Gilded Gauntlets",   "epic",     10, { atk: 22, def: 20 }, "Gold plating, steel core."),
    G("g_grip",    "hands",  "Work Gloves",        "common",    1, { atk: 4, def: 3 }, "Callus insurance."),
    /* back */
    G("b_cloak",   "back",   "Traveller's Cloak",  "uncommon",  3, { def: 8, spd: 4 }, "Hood up, mouth shut."),
    G("b_wings",   "back",   "Ashen Mantle",       "epic",     10, { def: 20, spd: 10 }, "Trails smoke."),
    /* waist */
    G("t_belt",    "waist",  "Sword Belt",         "common",    1, { atk: 5, hp: 10 }, "Holds more than a sword."),
    G("t_girdle",  "waist",  "Girdle of Might",    "rare",      6, { atk: 14, hp: 30 }, "Cinches tight."),
    /* legs */
    G("l_greave",  "legs",   "Steel Greaves",      "rare",      6, { def: 26, hp: 28 }, "Clanks on stairs."),
    G("l_pants",   "legs",   "Padded Leggings",    "common",    1, { def: 8, hp: 12 }, "Soft where it counts."),
    /* feet */
    G("f_boots",   "feet",   "Wildrunner Boots",   "epic",     10, { spd: 16, atk: 18 }, "Finishes off low-health enemies."),
    G("f_sabat",   "feet",   "Iron Sabatons",      "uncommon",  3, { def: 12, spd: 2 }, "Stomp."),
    /* ring */
    G("rg_gold",   "ring",   "Gold Signet",        "uncommon",  3, { crit: 5 }, "Someone else's initials."),
    G("rg_blood",  "ring",   "Bloodstone Ring",    "epic",     10, { crit: 12, atk: 12 }, "Warm, a little too warm."),
    /* trinket */
    G("tr_horn",   "trinket","Gnarled Horn",       "rare",      6, { hp: 40, atk: 8 }, "Do not blow it indoors."),
    G("tr_shard",  "trinket","Void Shard",         "legendary",14, { atk: 24, mag: 24, crit: 8 }, "It hums at night."),
    /* charm */
    G("ch_feather","charm",  "Raven Feather",      "uncommon",  3, { spd: 6 }, "Black, glossy, lucky."),
    G("ch_tooth",  "charm",  "Dragon Tooth",       "epic",     10, { atk: 18, hp: 40 }, "Still sharp.")
  ];
  var GEAR_BY_ID = {};
  GEAR.forEach(function (x) { GEAR_BY_ID[x.id] = x; });

  /* ---------- enemies (KayKit Skeletons) ---------- */
  var ENEMIES = {
    minion:  { name: "Skeleton Minion",  model: "Skeleton_Warrior", scale: 0.92, hp: 150, atk: 58,  def: 14, spd: 5,  xp: 14, tint: 0xb9c2a8 },
    rogue:   { name: "Skeleton Rogue",   model: "Skeleton_Rogue",   scale: 1.0,  hp: 170, atk: 84,  def: 16, spd: 13, xp: 20, tint: 0xa9c2d4 },
    warrior: { name: "Skeleton Warrior", model: "Skeleton_Warrior", scale: 1.08, hp: 300, atk: 92,  def: 34, spd: 6,  xp: 30, tint: 0xd4b79a },
    mage:    { name: "Skeleton Mage",    model: "Skeleton_Mage",    scale: 1.0,  hp: 150, atk: 118, def: 10, spd: 9,  xp: 28, tint: 0xb89cf0, magic: true },
    boss:    { name: "The Bone Warden",  model: "Skeleton_Warrior", scale: 1.75, hp: 1050, atk: 96, def: 36, spd: 8, xp: 160, tint: 0xff7a4a, boss: true }
  };


  /* ---------- dungeons ---------- */
  var DUNGEONS = [
    {
      id: "crypt", name: "The Sunken Crypt", tier: 1, level: 1,
      blurb: "Three fights and a warden. The easy one.",
      encounters: [
        ["minion", "minion"],
        ["minion", "rogue", "minion"],
        ["warrior", "mage"],
        ["boss"]
      ]
    },
    {
      id: "vault", name: "The Ashen Vault", tier: 2, level: 4,
      blurb: "Tougher bones, bigger loot.",
      encounters: [
        ["rogue", "rogue", "minion"],
        ["warrior", "mage", "minion"],
        ["warrior", "warrior", "mage"],
        ["boss", "rogue"]
      ]
    }
  ];

  /* ---------- clear rewards ---------- */
  /* After the dungeon falls the player picks ONE buff to carry into the next
     delve, and every hero rolls a gear drop. Buffs persist for the next run. */
  var BUFFS = [
    { id: "b_might",  name: "Hunter's Might",   icon: "atk",  desc: "+15% attack for the next dungeon.",       stat: "atk", amt: 0.15 },
    { id: "b_iron",   name: "Ironhide",         icon: "def",  desc: "+20% defence for the next dungeon.",      stat: "def", amt: 0.20 },
    { id: "b_vigor",  name: "Second Wind",      icon: "hp",   desc: "+25% max HP for the next dungeon.",       stat: "hp",  amt: 0.25 },
    { id: "b_swift",  name: "Quick Feet",       icon: "spd",  desc: "+4 speed for the next dungeon.",          stat: "spd", amt: 4,   flat: true },
    { id: "b_crit",   name: "Killer's Eye",     icon: "crit", desc: "+10% crit chance for the next dungeon.",  stat: "crit",amt: 10,  flat: true },
    { id: "b_focus",  name: "Arcane Focus",     icon: "mag",  desc: "+20% spell power for the next dungeon.",  stat: "mag", amt: 0.20 },
    { id: "b_loot",   name: "Plunderer's Luck", icon: "loot", desc: "Better rarity on the next drops.",        stat: "loot",amt: 1,   flat: true }
  ];

  /* drop weights by dungeon tier. The boss adds a guaranteed floor. */
  var DROP_WEIGHTS = {
    1: { common: 46, uncommon: 34, rare: 16, epic: 4,  legendary: 0 },
    2: { common: 24, uncommon: 34, rare: 28, epic: 12, legendary: 2 }
  };

  g.DH = {
    SLOTS: SLOTS, SLOT_LABEL: SLOT_LABEL, RARITY: RARITY, RARITY_ORDER: RARITY_ORDER,
    HEROES: HEROES, SKILLS: SKILLS, GEAR: GEAR, GEAR_BY_ID: GEAR_BY_ID,
    ENEMIES: ENEMIES, DUNGEONS: DUNGEONS, BUFFS: BUFFS, DROP_WEIGHTS: DROP_WEIGHTS
  };
})(window);
