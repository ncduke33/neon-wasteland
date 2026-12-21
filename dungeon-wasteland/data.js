/* =========================================================================
   DUNGEON WASTELAND — COMPILED GAME DATA
   Produced by the Berry Bots production seats, 21 December 2026.
   This file is the single source of truth. The game reads it, it does not
   hardcode rosters. If a seat produces better content, it lands here and the
   game changes. That is how seat quality survives into the build.

   SEATS COMPILED HERE:
     STORYLINE   -> premise, 6 floors with palettes, 6 bosses, 8 NPCs
     ENEMIES     -> 12 enemies across 3 tiers, 6 bosses with telegraphs
     PROPS       -> 14 weapons with buildable shapes, 10 special features
     TREND SCOUT -> pacing numbers (rooms, boss cadence, telegraph windows)
   ========================================================================= */
window.DWDATA = {

  premise: "Marrowgate is a cheerful market town built on a dwarven mint, and the mint still pays out - loot keeps surfacing in the cellars under the square, so the town simply built a stairwell and started charging admission. You are a licensed Delver here to get rich, but every chest you crack rings a bell further down, so the deeper you go the better the loot and the less anything down there wants you to leave.",

  /* ---------- STORYLINE SEAT: six floors, bright to strange ---------- */
  floors: [
    { n:"Marrowgate Market",    ground:"#D9C3A5", wall:"#F2E6D0", accent:"#C4622D", torch:"#FFC86A",
      lore:"The mint's top floor is the town itself; shopkeepers built over the first cellar and never looked down.", town:true },
    { n:"The Tithe Cellar",     ground:"#8A6E4B", wall:"#C9A227", accent:"#4E6E58", torch:"#FFD06A",
      lore:"The counting house where Marrowgate has dumped three centuries of unpaid debt." },
    { n:"The Lamplight Groves", ground:"#2E4A3A", wall:"#9FD46B", accent:"#E8B04B", torch:"#A8FF7A",
      lore:"Fungus gardens the town's cast-iron lamps are tapped into; here the light is grown, not burned." },
    { n:"The Sunken Arcade",    ground:"#1F4E5F", wall:"#4FA3A8", accent:"#F0C96B", torch:"#8AE0FF",
      lore:"A flooded copy of the market square, stalls still open, stallholders still smiling." },
    { n:"The Painted Ward",     ground:"#6B4A6E", wall:"#E0A6C8", accent:"#2B2233", torch:"#E0A6FF",
      lore:"Something studied Marrowgate and rebuilt it from memory; the faces are wrong." },
    { n:"The Lucky Mint",       ground:"#2A1E1A", wall:"#D4AF37", accent:"#FF5B3C", torch:"#FF6A4A",
      lore:"Where the town's luck is pressed into coin, and where it is owed." }
  ],

  /* ---------- STORYLINE + ENEMIES SEAT: six bosses ---------- */
  bosses: [
    { n:"Constable Bramblewick", identity:"A haystack-sized town constable who has decided you are the crime.",
      heavy:"raises his ledger overhead, then slams it flat - a shockwave down one straight line.",
      denial:"paperwork piles erupt in a moving grid.", hpMult:40, colour:"#C4622D", scale:1.85 },
    { n:"Interest, the Counting Worm", identity:"A coin-sorting worm grown fat on unpaid tithes.",
      heavy:"spits a widening cone of counterfeit coins.",
      denial:"coin stacks drop from the ceiling in marked squares.", hpMult:60, colour:"#C9A227", scale:1.95 },
    { n:"Mother Morel", identity:"The grove's first mushroom, still growing, still hungry.",
      heavy:"rears up and slams her cap down.",
      denial:"spore rings pulse outward from her cap.", hpMult:75, colour:"#9FD46B", scale:2.0 },
    { n:"The Drowned Auctioneer", identity:"Still auctioning a square that drowned a century ago.",
      heavy:"gavel slam floods the arena one ring at a time.",
      denial:"water rises in rings, safe ground shrinks.", hpMult:90, colour:"#4FA3A8", scale:2.1 },
    { n:"The Understudy", identity:"A puppet wearing the mayor's face, built by something that wanted a town.",
      heavy:"winds up, then repeats your last attack back at you.",
      denial:"puppet strings lash across the floor.", hpMult:110, colour:"#E0A6C8", scale:2.2 },
    { n:"The Mint-Mother", identity:"The press itself, alive, stamping luck into coin and taking yours as the fee.",
      heavy:"stamps the floor; coin shadows show where the strike will land.",
      denial:"coin shadows spread across the arena before each stamp.", hpMult:140, colour:"#D4AF37", scale:2.35 }
  ],

  /* ---------- ENEMIES SEAT: three tiers ---------- */
  /* tier: trash / mid / elite. col drives the emissive accent. */
  enemies: [
    { n:"Rot Grub",       tier:"trash", vis:"pale segmented maggot, wet sheen", hp:12, atk:2, spd:3, col:"#9BE564", ai:"swarm" },
    { n:"Bone Skitter",   tier:"trash", vis:"tiny four-legged bone crab", hp:10, atk:3, spd:3, col:"#E8F1F2", ai:"fleeLow" },
    { n:"Ash Wisp",       tier:"trash", vis:"floating ember skull, smoke trail", hp:8, atk:4, spd:2, col:"#FF8C42", ai:"hover" },
    { n:"Sewer Imp",      tier:"trash", vis:"hunched green goblin, rusty shiv", hp:16, atk:3, spd:3, col:"#7CE0A1", ai:"flank" },
    { n:"Husk Crawler",   tier:"trash", vis:"skinless torso, dragging arms", hp:14, atk:3, spd:2, col:"#C9A227", ai:"slow" },

    { n:"Bone Archer",    tier:"mid", vis:"ribcage torso, spine-strung bow", hp:45, atk:8, spd:2, col:"#D8E1E8", ai:"kite", tell:"telegraphed three-arrow volley" },
    { n:"Blight Hound",   tier:"mid", vis:"matted black hound, glowing maw", hp:55, atk:12, spd:3, col:"#8A2BE2", ai:"charge", tell:"line charge, stunned on wall impact" },
    { n:"Shield Acolyte", tier:"mid", vis:"robed cultist, heavy tower shield", hp:70, atk:7, spd:1, col:"#FFD166", ai:"block", tell:"frontal block; must flank or dash-break" },
    { n:"Spore Mother",   tier:"mid", vis:"bloated fungal sac, drifting spores", hp:60, atk:5, spd:1, col:"#B388EB", ai:"split", tell:"slowing clouds, splits in two on death" },

    { n:"Iron Gaoler",    tier:"elite", vis:"fat armored jailer, chain flail", hp:220, atk:28, spd:1, col:"#FF4D4D", ai:"slam", tell:"1.2s wind-up overhead slam, shockwave ring" },
    { n:"Grave Colossus", tier:"elite", vis:"stitched giant, tombstone club", hp:300, atk:34, spd:1, col:"#A0A0A0", ai:"stomp", tell:"ground-pound stomp, telegraphed by raised foot" },
    { n:"Censer Priest",  tier:"elite", vis:"blind robed priest, swinging censer", hp:180, atk:22, spd:2, col:"#FFB703", ai:"sweep", tell:"wide censer sweep, burning trail" }
  ],

  /* ---------- PROPS SEAT: 14 weapons, five rarities ---------- */
  weapons: [
    { n:"Rusted Falchion",        rar:0, hand:"right", shape:"short curved blade, cloth-wrapped grip" },
    { n:"Woodcutter's Axe",       rar:0, hand:"right", shape:"wedge head, long ash haft" },
    { n:"Chipped Dirk",           rar:0, hand:"either",shape:"stubby flat blade, bare tang" },
    { n:"Militia Spear",          rar:1, hand:"right", shape:"long shaft, leaf iron point" },
    { n:"Banded Mace",            rar:1, hand:"right", shape:"cylindrical head, four iron bands" },
    { n:"Buckler of Ash",         rar:1, hand:"left",  shape:"small round shield, domed boss" },
    { n:"Twin Hook Daggers",      rar:2, hand:"either",shape:"paired short daggers, back hooks" },
    { n:"Gravekeeper's Maul",     rar:2, hand:"right", shape:"boxy head, two square faces" },
    { n:"Boar Hunter's Pike",     rar:2, hand:"right", shape:"long shaft, crossbar below point" },
    { n:"Serrated Greatsword",    rar:3, hand:"right", shape:"long straight blade, cross guard, round pommel" },
    { n:"Butcher's Cleaver Axe",  rar:3, hand:"right", shape:"broad rectangular head, short haft" },
    { n:"Sporewood Glaive",       rar:3, hand:"right", shape:"curved blade on long pole" },
    { n:"Cinder Fang",            rar:4, hand:"either",shape:"jagged obsidian blade, ember pommel" },
    { n:"Bellhammer of Ostrel",   rar:4, hand:"right", shape:"bell-shaped head, chain-wrapped haft" }
  ],

  /* ---------- PROPS SEAT: ten interactable features ---------- */
  features: [
    { n:"Spike Plate",        does:"plate fires 3x3 spike burst",                  risk:true },
    { n:"Sump Fountain",      does:"restores 15% HP and one skill charge, once per floor", risk:false },
    { n:"Mimic Coffer",       does:"gilded chest bites when opened",               risk:true },
    { n:"Tithe Shrine",       does:"pay gold for +1 damage this run",              risk:false },
    { n:"Collapsing Ceiling", does:"rocks drop in a marked square",                risk:true },
    { n:"Whisper Door",       does:"fake wall opens only when dash-slammed",       risk:false },
    { n:"Cursed Brazier",     does:"reveals the floor map, spawns three wisps",    risk:true },
    { n:"Banded Cache",       does:"trapped chest, free weapon roll",              risk:false },
    { n:"Acid Seep",          does:"green pool, damages over time, hides weapon",  risk:true },
    { n:"Bell Rope",          does:"summons a mini-boss for double loot",          risk:true }
  ],

  /* ---------- STORYLINE SEAT: eight friendly NPCs, town floor only ---------- */
  npcs: [
    { n:"Pell the Fruitmonger",   role:"vendor",      line:"Apples, pears, and a rumour for a copper.",       col:"#C4622D" },
    { n:"Hesta Coalhand",         role:"blacksmith",  line:"Bring me steel, not excuses.",                    col:"#8A5A30" },
    { n:"Guildmaster Odile Fenn", role:"quest giver", line:"Contract's signed. Bell's rung. Off you go.",     col:"#4E6E58" },
    { n:"Sable of the Bazaar",    role:"jeweller",    line:"That's worth more than you paid. Don't ask why.", col:"#C9A227" },
    { n:"Bram Lampwick",          role:"lamplighter", line:"Floors one to three are lit. After that, mind yourself.", col:"#FFC86A" },
    { n:"Mother Yarrow",          role:"innkeeper",   line:"Your letters are safe. Come back for them.",      col:"#A06A8A" },
    { n:"Nib",                    role:"map seller",  line:"It's a map. Mostly. That bit's my house.",         col:"#7CE0A1" },
    { n:"Tobin Pieman",           role:"town crier",  line:"News and prices! Both bad!",                      col:"#E8B04B" }
  ],

  /* ---------- TREND SCOUT SEAT: pacing numbers ---------- */
  pacing: {
    roomsPerFloor: 6,
    bossEveryFloor: true,
    telegraphMs: 1200,
    heavyTelegraphMs: 1200,
    hitstopLightMs: 55,
    hitstopHeavyMs: 90,
    roomMix: { combat:0.55, elite:0.12, treasure:0.10, shop:0.08, shrine:0.08, gamble:0.07 }
  }
};
