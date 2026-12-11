/* Gear and buff icons as inline SVG. One silhouette per item, filled with a
   vertical gradient in the rarity colour plus a dark outline and a highlight,
   so the paperdoll slots read as objects rather than letters. 64x64 viewBox. */
(function (g) {
  "use strict";
  var P = {
    /* weapon */
    w_hammer:  '<rect x="30" y="26" width="5" height="32" rx="2"/><rect x="14" y="8" width="36" height="20" rx="4"/><rect x="10" y="13" width="6" height="10" rx="2"/><rect x="48" y="13" width="6" height="10" rx="2"/>',
    w_maul:    '<rect x="30" y="24" width="5" height="34" rx="2"/><path d="M12 10h40l-4 18H16z"/><path d="M32 2l5 8H27z"/><path d="M8 18l4-5v10zM56 18l-4-5v10z"/>',
    w_sword:   '<path d="M32 3l5 10v28H27V13z"/><rect x="19" y="41" width="26" height="5" rx="2"/><rect x="29" y="46" width="6" height="12" rx="2"/><circle cx="32" cy="60" r="3"/>',
    w_sun:     '<path d="M32 2l7 12v28H25V14z"/><rect x="16" y="42" width="32" height="6" rx="3"/><rect x="29" y="48" width="6" height="11" rx="2"/><circle cx="32" cy="28" r="4" fill-opacity=".35"/>',
    w_staff:   '<rect x="30" y="20" width="4" height="40" rx="2"/><circle cx="32" cy="13" r="10"/><circle cx="32" cy="13" r="4" fill-opacity=".4"/><path d="M22 8l-5-4M42 8l5-4"/>',
    /* offhand */
    o_kite:    '<path d="M32 4l22 8v18c0 14-10 24-22 30C20 54 10 44 10 30V12z"/><path d="M32 4v56" stroke-opacity=".35" fill="none"/>',
    o_tower:   '<rect x="12" y="6" width="40" height="52" rx="8"/><rect x="28" y="6" width="8" height="52" fill-opacity=".3"/><rect x="12" y="28" width="40" height="8" fill-opacity=".3"/>',
    o_tome:    '<path d="M10 10h40a4 4 0 014 4v38H14a4 4 0 01-4-4z"/><rect x="14" y="52" width="40" height="6" rx="2"/><circle cx="32" cy="30" r="9" fill-opacity=".4"/>',
    /* head */
    h_helm:    '<path d="M12 36a20 20 0 0140 0v14H12z"/><rect x="22" y="34" width="20" height="6" fill-opacity=".35"/>',
    h_great:   '<path d="M10 30a22 22 0 0144 0v24H10z"/><rect x="18" y="32" width="28" height="5" fill-opacity=".4"/><rect x="30" y="38" width="4" height="16" fill-opacity=".4"/><path d="M32 4l4 10H28z"/>',
    h_crown:   '<path d="M8 44l5-24 12 14 7-20 7 20 12-14 5 24z"/><rect x="8" y="44" width="48" height="9" rx="2"/><circle cx="32" cy="48" r="3" fill-opacity=".4"/>',
    /* neck */
    n_charm:   '<path d="M14 8c0 24 10 30 18 30s18-6 18-30" fill="none" stroke-width="4"/><path d="M32 38l9 8-9 14-9-14z"/>',
    n_amulet:  '<path d="M14 8c0 24 10 30 18 30s18-6 18-30" fill="none" stroke-width="4"/><circle cx="32" cy="48" r="11"/><circle cx="32" cy="48" r="5" fill-opacity=".45"/>',
    /* shoulders */
    s_pauld:   '<path d="M6 40C6 22 20 12 32 12s26 10 26 28z"/><path d="M14 22l-4-10 8 6zM50 22l4-10-8 6z"/><rect x="6" y="40" width="52" height="8" rx="3"/>',
    s_mantle:  '<path d="M6 44C6 24 18 14 32 14s26 10 26 30c-6 6-14-4-26 4C20 40 12 50 6 44z"/>',
    /* chest */
    c_plate:   '<path d="M14 8h36l8 12-6 6v30H12V26l-6-6z"/><rect x="28" y="12" width="8" height="44" fill-opacity=".3"/><rect x="14" y="34" width="36" height="5" fill-opacity=".3"/>',
    c_leather: '<path d="M16 8h32l10 12-8 6v30H14V26l-8-6z"/><path d="M32 8v48" fill="none" stroke-opacity=".4"/>',
    c_robe:    '<path d="M20 6h24l10 14-6 4 8 34H8l8-34-6-4z"/><rect x="26" y="6" width="12" height="52" fill-opacity=".25"/>',
    /* wrists */
    r_brace:   '<rect x="14" y="14" width="36" height="38" rx="6"/><path d="M20 14l-3-9 6 7zM32 14l0-9 4 8zM44 14l3-9-6 7z"/>',
    r_wrap:    '<rect x="14" y="14" width="36" height="38" rx="6"/><path d="M14 24h36M14 34h36M14 44h36" stroke-opacity=".4" fill="none"/>',
    /* hands */
    g_gaunt:   '<path d="M16 28h30l6 6v14H16z"/><rect x="18" y="8" width="7" height="22" rx="3"/><rect x="27" y="4" width="7" height="26" rx="3"/><rect x="36" y="8" width="7" height="22" rx="3"/><rect x="14" y="46" width="38" height="10" rx="3"/>',
    g_grip:    '<path d="M16 28h30l6 6v14H16z"/><rect x="18" y="10" width="7" height="20" rx="3"/><rect x="27" y="6" width="7" height="24" rx="3"/><rect x="36" y="10" width="7" height="20" rx="3"/>',
    /* back */
    b_cloak:   '<path d="M20 6h24l12 52H8z"/><path d="M32 6v52" stroke-opacity=".35" fill="none"/>',
    b_wings:   '<path d="M32 10c-8-10-26-8-28 6 6-2 12 2 14 8-6 0-10 4-10 10 8-2 14 2 16 10 2-8 6-12 16-10 0-6-4-10-10-10 2-6 8-10 14-8-2-14-20-16-28-6z"/>',
    /* waist */
    t_belt:    '<rect x="4" y="22" width="56" height="18" rx="4"/><rect x="26" y="19" width="12" height="24" rx="2" fill-opacity=".4"/><circle cx="32" cy="31" r="3"/>',
    t_girdle:  '<rect x="4" y="20" width="56" height="22" rx="5"/><path d="M32 16l9 15-9 15-9-15z" fill-opacity=".45"/>',
    /* legs */
    l_greave:  '<path d="M16 4h32l-2 28 4 28H14l4-28z"/><rect x="16" y="28" width="30" height="6" fill-opacity=".35"/>',
    l_pants:   '<path d="M16 4h32l4 54H36l-4-30-4 30H12z"/>',
    /* feet */
    f_boots:   '<path d="M20 4h20v30l16 10v14H12V44z"/><path d="M20 12l10-8 10 8" fill-opacity=".4"/><rect x="20" y="20" width="20" height="5" fill-opacity=".3"/>',
    f_sabat:   '<path d="M18 6h22v30l16 10v12H10V46z"/><rect x="18" y="22" width="22" height="5" fill-opacity=".3"/>',
    /* ring */
    rg_gold:   '<circle cx="32" cy="38" r="18" fill="none" stroke-width="8"/><rect x="24" y="8" width="16" height="12" rx="3"/>',
    rg_blood:  '<circle cx="32" cy="38" r="18" fill="none" stroke-width="8"/><path d="M32 4l9 10-9 12-9-12z"/><path d="M32 8l5 6-5 7-5-7z" fill-opacity=".5"/>',
    /* trinket */
    tr_horn:   '<path d="M8 34C8 16 24 8 52 12c-2 14-14 22-26 22l-6 18c-4-2-12-6-12-18z"/><circle cx="46" cy="18" r="3" fill-opacity=".4"/>',
    tr_shard:  '<path d="M32 2l16 18-8 40H24L16 20z"/><path d="M32 2v58" stroke-opacity=".4" fill="none"/>',
    /* charm */
    ch_feather:'<path d="M50 4C28 8 14 24 12 54l6-2c2-10 10-16 18-20-6 10-8 16-8 22 18-6 26-26 22-50z"/>',
    ch_tooth:  '<path d="M16 8h32c2 22-6 38-16 52-10-14-18-30-16-52z"/><path d="M32 12v40" stroke-opacity=".35" fill="none"/>'
  };

  /* fallback glyph per slot so a new item without art never shows blank */
  var SLOT_FALLBACK = {
    weapon: "w_sword", offhand: "o_kite", head: "h_helm", neck: "n_charm", shoulders: "s_pauld",
    chest: "c_plate", wrists: "r_brace", hands: "g_gaunt", back: "b_cloak", waist: "t_belt",
    legs: "l_greave", feet: "f_boots", ring: "rg_gold", trinket: "tr_horn", charm: "ch_feather"
  };

  var uid = 0;
  function svg(id, colour, slot) {
    var body = P[id] || P[SLOT_FALLBACK[slot]] || P.w_sword;
    var gid = "gg" + (uid++);
    var c = colour || "#9aa3ab";
    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="' + c + '"/>' +
      '<stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient></defs>' +
      '<g fill="url(#' + gid + ')" stroke="#0a0705" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">' + body + '</g></svg>';
  }

  /* buff glyphs: a bold shape in a green disc */
  var B = {
    atk:  '<path d="M32 6l6 22 20 4-20 4-6 22-6-22-20-4 20-4z"/>',
    def:  '<path d="M32 6l20 7v16c0 14-9 22-20 28C21 51 12 43 12 29V13z"/>',
    hp:   '<path d="M32 56S8 40 8 24c0-8 6-14 13-14 5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 6 13 14 0 16-24 32-24 32z"/>',
    spd:  '<path d="M38 4L14 36h14l-4 24 26-34H36z"/>',
    crit: '<circle cx="32" cy="32" r="22" fill="none" stroke-width="5"/><circle cx="32" cy="32" r="8"/><path d="M32 2v12M32 50v12M2 32h12M50 32h12" stroke-width="4"/>',
    mag:  '<path d="M32 4C16 22 14 34 22 44c3 4 8 6 10 6s7-2 10-6c8-10 6-22-10-40z"/>',
    loot: '<circle cx="32" cy="34" r="22"/><path d="M32 20v28M24 28h12a5 5 0 010 10H24" stroke-width="4" fill="none" stroke="#0a0705"/>'
  };
  function buff(kind) {
    return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><g fill="#8ff0b4" stroke="#07140b" stroke-width="2.4" stroke-linejoin="round">' + (B[kind] || B.atk) + '</g></svg>';
  }

  g.DHI = { svg: svg, buff: buff, has: function (id) { return !!P[id]; }, ids: Object.keys(P) };
})(window);
