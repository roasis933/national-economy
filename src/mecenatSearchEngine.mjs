// Generated from glory-rl 2ad5873 with scripts/import-mecenat-search.mjs.
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// mecenat/match.ts
import { INVALID_MOVE as INVALID_MOVE2 } from "boardgame.io/core";

// mecenat/web/game.ts
import { INVALID_MOVE, Stage } from "boardgame.io/core";

// mecenat/web/base_cards.ts
var BASE_CARD_DEFS = [
  // ===== コスト 1 =====
  {
    id: "farm",
    name: "\u8FB2\u5834",
    cost: 1,
    vp: 6,
    copies: 8,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA1\u30922\u679A\u5F15\u304F",
    image: "/cards/progress/prog_farm.png"
  },
  {
    id: "slash_burn",
    name: "\u713C\u7551",
    cost: 1,
    vp: 0,
    copies: 2,
    tags: ["farm"],
    unsellable: true,
    consumeOnUse: true,
    effectText: "\u6D88\u8CBB\u8CA1\u30925\u679A\u5F15\u304F\u3002\u4F7F\u7528\u5F8C\u6368\u3066\u672D\u3002",
    image: "/cards/progress/prog_slash_burn.png"
  },
  {
    id: "coffee_shop",
    name: "\u73C8\u7432\u5E97",
    cost: 1,
    vp: 8,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5BB6\u8A08\u304B\u3089$5\u3092\u5F97\u308B",
    image: "/cards/progress/prog_coffee_shop.png"
  },
  {
    id: "design_office",
    name: "\u8A2D\u8A08\u4E8B\u52D9\u6240",
    cost: 1,
    vp: 8,
    copies: 4,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5C71\u672D\u304B\u30895\u679A\u516C\u958B\u3057\u30011\u679A\u3092\u624B\u672D\u306B\u52A0\u3048\u6B8B\u308A\u3092\u6368\u3066\u308B",
    image: "/cards/progress/prog_design_office.png"
  },
  // ===== コスト 2 =====
  {
    id: "factory",
    name: "\u5DE5\u5834",
    cost: 2,
    vp: 12,
    copies: 8,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D2\u679A\u6368\u3066\u3066\u30014\u679A\u5F15\u304F",
    image: "/cards/progress/prog_factory.png"
  },
  {
    id: "construction_co",
    name: "\u5EFA\u8A2D\u4F1A\u793E",
    cost: 2,
    vp: 10,
    copies: 4,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30921\u3064\u4F5C\u308B\uFF08\u30B3\u30B9\u30C8-1\uFF09",
    image: "/cards/progress/prog_construction_co.png"
  },
  {
    id: "warehouse",
    name: "\u5009\u5EAB",
    cost: 2,
    vp: 10,
    copies: 3,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u4E0A\u9650+4",
    image: "/cards/progress/prog_warehouse.png"
  },
  {
    id: "law_office",
    name: "\u6CD5\u5F8B\u4E8B\u52D9\u6240",
    cost: 2,
    vp: 8,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u8CA0\u50B5\u30C8\u30FC\u30AF\u30F35\u679A\u307E\u3067\u3092\u514D\u9664",
    image: "/cards/progress/prog_law_office.png"
  },
  {
    id: "orchard",
    name: "\u679C\u6A39\u5712",
    cost: 2,
    vp: 10,
    copies: 3,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u304C4\u679A\u306B\u306A\u308B\u307E\u3067\u6D88\u8CBB\u8CA1\u3092\u5F15\u304F",
    image: "/cards/progress/prog_orchard.png"
  },
  {
    id: "company_housing",
    name: "\u793E\u5B85",
    cost: 2,
    vp: 8,
    copies: 2,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u52B4\u50CD\u8005\u4E0A\u9650+1",
    image: "/cards/progress/prog_company_housing.png"
  },
  // ===== コスト 3 =====
  {
    id: "real_estate",
    name: "\u4E0D\u52D5\u7523\u5C4B",
    cost: 3,
    vp: 10,
    copies: 2,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u6240\u6709\u5EFA\u72691\u3064\u306B\u3064\u304D+3VP",
    image: "/cards/progress/prog_real_estate.png"
  },
  {
    id: "pioneer",
    name: "\u958B\u62D3\u6C11",
    cost: 3,
    vp: 14,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u306B\u3042\u308B[\u8FB2\u5712\u30DE\u30FC\u30AF]\u4ED8\u304D\u5EFA\u7269\u30921\u3064\u7121\u6599\u3067\u5EFA\u8A2D\u3059\u308B",
    image: "/cards/progress/prog_pioneer.png"
  },
  {
    id: "restaurant",
    name: "\u30EC\u30B9\u30C8\u30E9\u30F3",
    cost: 3,
    vp: 16,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D1\u679A\u6368\u3066\u3066\u3001\u5BB6\u8A08\u304B\u3089$15\u3092\u5F97\u308B",
    image: "/cards/progress/prog_restaurant.png"
  },
  {
    id: "large_farm",
    name: "\u5927\u8FB2\u5712",
    cost: 3,
    vp: 12,
    copies: 3,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA1\u30923\u679A\u5F15\u304F",
    image: "/cards/progress/prog_large_farm.png"
  },
  {
    id: "agri_coop",
    name: "\u8FB2\u5354",
    cost: 3,
    vp: 12,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u624B\u672D\u306E\u6D88\u8CBB\u8CA11\u679A\u306B\u3064\u304D+3VP",
    image: "/cards/progress/prog_agri_coop.png"
  },
  // ===== コスト 4 =====
  {
    id: "general_contractor",
    name: "\u30BC\u30CD\u30B3\u30F3",
    cost: 4,
    vp: 18,
    copies: 3,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30921\u3064\u4F5C\u308A\u3001\u305D\u306E\u5F8C\u30AB\u30FC\u30C9\u30922\u679A\u5F15\u304F",
    image: "/cards/progress/prog_general_contractor.png"
  },
  {
    id: "steel_mill",
    name: "\u88FD\u9244\u6240",
    cost: 4,
    vp: 20,
    copies: 3,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u30AB\u30FC\u30C9\u30923\u679A\u5F15\u304F",
    image: "/cards/progress/prog_steel_mill.png"
  },
  {
    id: "mansion",
    name: "\u90B8\u5B85",
    cost: 4,
    vp: 28,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u52B9\u679C\u306A\u3057\uFF08VP\u306E\u307F\uFF09",
    image: "/cards/progress/prog_mansion.png"
  },
  {
    id: "chemical_plant",
    name: "\u5316\u5B66\u5DE5\u5834",
    cost: 4,
    vp: 18,
    copies: 2,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u30AB\u30FC\u30C9\u30922\u679A\u5F15\u304F\uFF08\u624B\u672D0\u679A\u306A\u30894\u679A\u5F15\u304F\uFF09",
    image: "/cards/progress/prog_chemical_plant.png"
  },
  {
    id: "labor_union",
    name: "\u52B4\u50CD\u7D44\u5408",
    cost: 4,
    vp: 0,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u52B4\u50CD\u80051\u4EBA\u306B\u3064\u304D+6VP",
    image: "/cards/progress/prog_labor_union.png"
  },
  // ===== コスト 5 =====
  {
    id: "auto_factory",
    name: "\u81EA\u52D5\u8ECA\u5DE5\u5834",
    cost: 5,
    vp: 24,
    copies: 3,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D3\u679A\u6368\u3066\u3066\u30017\u679A\u5F15\u304F",
    image: "/cards/progress/prog_auto_factory.png"
  },
  {
    id: "headquarters",
    name: "\u672C\u793E\u30D3\u30EB",
    cost: 5,
    vp: 20,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u6240\u6709\u3059\u308B[\u58F2\u5374\u4E0D\u53EF\u30DE\u30FC\u30AF]\u306B\u3064\u304D+6VP",
    image: "/cards/progress/prog_headquarters.png"
  },
  {
    id: "dual_construction",
    name: "\u4E8C\u80E1\u5E02\u5EFA\u8A2D",
    cost: 5,
    vp: 20,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u540C\u3058\u30B3\u30B9\u30C8\u306E\u5EFA\u7269\u30922\u3064\u540C\u6642\u306B\u4F5C\u308B\uFF08\u30B3\u30B9\u30C8\u306F1\u3064\u5206\u306E\u307F\u652F\u6255\u3046\uFF09",
    image: "/cards/progress/prog_dual_construction.png"
  },
  {
    id: "railroad",
    name: "\u9244\u9053",
    cost: 5,
    vp: 18,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u6240\u6709\u3059\u308B[\u5DE5\u5834\u30DE\u30FC\u30AF]\u306B\u3064\u304D+8VP",
    image: "/cards/progress/prog_railroad.png"
  }
];

// mecenat/web/glory_cards.ts
var GLORY_CARD_DEFS = [
  // ============================================================
  // コスト 0 (計3枚)
  // ============================================================
  {
    id: "gl_relic",
    name: "\u907A\u7269",
    cost: 0,
    vp: 0,
    copies: 3,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u5EFA\u8A2D\u6642\u306B\u52DD\u5229\u70B9\u30AB\u30FC\u30C9\u30922\u679A\u5F97\u308B\u3002\u52B4\u50CD\u8005\u306F\u914D\u7F6E\u3067\u304D\u306A\u3044",
    image: "/cards/glory/relic.png"
  },
  // ============================================================
  // コスト 1 (計16枚)
  // ============================================================
  {
    id: "gl_village",
    name: "\u8FB2\u6751",
    cost: 1,
    vp: 6,
    copies: 6,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA12\u679A\u5F15\u304F OR \u6D88\u8CBB\u8CA12\u679A\u6368\u3066\u3066\u5EFA\u7269\u30AB\u30FC\u30C93\u679A\u5F15\u304F",
    image: "/cards/glory/rural_village.png"
  },
  {
    id: "gl_colonist",
    name: "\u690D\u6C11\u56E3",
    cost: 1,
    vp: 6,
    copies: 5,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30921\u3064\u5EFA\u3066\u308B\u3002\u305D\u306E\u5F8C\u3001\u6D88\u8CBB\u8CA11\u679A\u5F15\u304F",
    image: "/cards/glory/colonial_group.png"
  },
  {
    id: "gl_studio",
    name: "\u5DE5\u623F",
    cost: 1,
    vp: 8,
    copies: 5,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30AB\u30FC\u30C91\u679A\u5F15\u304F\uFF0BVP\u30C8\u30FC\u30AF\u30F31\u679A\u3092\u5F97\u308B",
    image: "/cards/glory/workshop.png"
  },
  // ============================================================
  // コスト 2 (計18枚)
  // ============================================================
  {
    id: "gl_steam_factory",
    name: "\u84B8\u6C17\u5DE5\u5834",
    cost: 2,
    vp: 10,
    copies: 8,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D2\u679A\u6368\u3066\u2192\u5EFA\u7269\u30AB\u30FC\u30C94\u679A\u5F15\u304F",
    variableCostType: "vp_token",
    variableCostParam: 2,
    // VPトークン2枚以上でコスト-1
    image: "/cards/glory/steam_factory.png"
  },
  {
    id: "gl_poultry_farm",
    name: "\u990A\u9D8F\u5834",
    cost: 2,
    vp: 12,
    copies: 4,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA12\u679A\u5F15\u304F\uFF08\u624B\u672D\u679A\u6570\u304C\u5947\u6570\u306A\u30893\u679A\u5F15\u304F\uFF09",
    variableCostType: "hand_odd",
    // 変動コストに使用するフィールドだが条件分岐用にも流用可能か？ -> effectTextで処理する
    image: "/cards/glory/poultry_farm.png"
  },
  {
    id: "gl_skyscraper",
    name: "\u6469\u5929\u5EFA\u8A2D",
    cost: 2,
    vp: 10,
    copies: 3,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30921\u3064\u5EFA\u3066\u308B\uFF08\u305D\u306E\u5F8C\u624B\u672D\u304C0\u679A\u306A\u3089\u5EFA\u7269\u30AB\u30FC\u30C92\u679A\u5F15\u304F\uFF09",
    image: "/cards/glory/skyscraper_construction.png"
  },
  {
    id: "gl_game_cafe",
    // Game Cafe
    name: "\u30B2\u30FC\u30E0\u30AB\u30D5\u30A7",
    cost: 2,
    vp: 10,
    copies: 3,
    tags: [],
    // 商業
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u914D\u7F6E\u5F8C\u306B\u81EA\u5206\u306E\u624B\u5143\u306B\u52B4\u50CD\u8005\uFF08\u6A5F\u68B0\u4EBA\u5F62\u3092\u542B\u3080\uFF09\u304C\u6B8B\u3063\u3066\u3044\u306A\u3051\u308C\u3070\u5BB6\u8A08\u304B\u3089$10\u3001\u6B8B\u3063\u3066\u3044\u308C\u3070$5\u5F97\u308B\u3002",
    image: "/cards/glory/game_cafe.png"
  },
  // ============================================================
  // コスト 3 (計8枚)
  // ============================================================
  {
    id: "gl_cotton_farm",
    name: "\u7DBF\u82B1\u8FB2\u5834",
    cost: 3,
    vp: 14,
    copies: 3,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA15\u679A\u5F15\u304F\uFF08\u30B3\u30B9\u30C8: \u52B4\u50CD\u80052\u4F53\uFF09",
    workerReq: 2,
    image: "/cards/glory/cotton_plantation.png"
  },
  {
    id: "gl_museum",
    name: "\u7F8E\u8853\u9928",
    cost: 3,
    vp: 14,
    copies: 2,
    tags: [],
    // 商業
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5BB6\u8A08\u304B\u3089$7\u5F97\u308B\uFF08\u624B\u672D\u304C\u3061\u3087\u3046\u30695\u679A\u306A\u3089$14\u5F97\u308B\uFF09",
    image: "/cards/glory/art_museum.png"
  },
  {
    id: "gl_monument",
    name: "\u8A18\u5FF5\u7891",
    cost: 3,
    vp: 24,
    copies: 2,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u52B9\u679C\u306A\u3057\uFF08\u9AD8\u5F97\u70B9\uFF09",
    image: "/cards/glory/monument.png"
  },
  {
    id: "gl_consumers_coop",
    name: "\u6D88\u8CBB\u8005\u7D44\u5408",
    cost: 3,
    vp: 18,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u300C\u8FB2\u696D\u300D\u306E\u8CC7\u7523\u4FA1\u5024\u5408\u8A08\u304C20\u4EE5\u4E0A\u3067+18\u70B9",
    image: "/cards/glory/consumer_union.png"
  },
  // ============================================================
  // コスト 4 (計13枚)
  // ============================================================
  {
    id: "gl_automaton",
    // "機械人形" -> Automaton / Robot
    name: "\u6A5F\u68B0\u4EBA\u5F62",
    cost: 4,
    vp: 2,
    copies: 5,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u5EFA\u8A2D\u6642\u306B\u6A5F\u68B0\u4EBA\u5F62\u30921\u4F53\u5F97\u308B\u3002\u3053\u306E\u30E9\u30A6\u30F3\u30C9\u304B\u3089\u4F7F\u3048\u308B\u3002\u8CC3\u91D1\u3068\u52B4\u50CD\u8005\u306E\u4E0A\u9650\u306B\u306F\u6570\u3048\u306A\u3044\u3002",
    image: "/cards/glory/automaton.png"
  },
  {
    id: "gl_coal_mine",
    name: "\u70AD\u9271",
    cost: 4,
    vp: 20,
    copies: 2,
    tags: [],
    // 鉱業
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30AB\u30FC\u30C95\u679A\u5F15\u304F\uFF08\u30B3\u30B9\u30C8: \u52B4\u50CD\u80052\u4F53\uFF09",
    workerReq: 2,
    image: "/cards/glory/coal_mine.png"
  },
  {
    id: "gl_modernism_construction",
    name: "\u30E2\u30C0\u30CB\u30BA\u30E0\u5EFA\u8A2D",
    cost: 4,
    vp: 18,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30921\u3064\u5EFA\u3066\u308B\uFF08\u3053\u306E\u5EFA\u8A2D\u3067\u6D88\u8CBB\u8CA1\u306F2\u679A\u5206\u306E\u30B3\u30B9\u30C8\u306B\u306A\u308B\uFF09",
    image: "/cards/glory/modernism_construction.png"
  },
  {
    id: "gl_theater",
    name: "\u5287\u5834",
    cost: 4,
    vp: 20,
    copies: 2,
    tags: [],
    // 商業
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D2\u679A\u6368\u3066\u3066\u3001\u5BB6\u8A08\u304B\u3089$20\u5F97\u308B",
    image: "/cards/glory/theater.png"
  },
  {
    id: "gl_guild_hall",
    name: "\u30AE\u30EB\u30C9\u30DB\u30FC\u30EB",
    cost: 4,
    vp: 20,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u300C\u8FB2\u696D\u300D\u3068\u300C\u5DE5\u696D\u300D\u4E21\u65B9\u6240\u6301\u3067+20\u70B9",
    image: "/cards/glory/guild_hall.png"
  },
  {
    id: "gl_ivory_tower",
    name: "\u8C61\u7259\u306E\u5854",
    cost: 4,
    vp: 22,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001VP\u30C8\u30FC\u30AF\u30F37\u679A\u4EE5\u4E0A\u6240\u6301\u3067+22\u70B9",
    image: "/cards/glory/ivory_tower.png"
  },
  // ============================================================
  // コスト 5 (計8枚)
  // ============================================================
  {
    id: "gl_refinery",
    name: "\u7CBE\u932C\u6240",
    cost: 5,
    vp: 16,
    copies: 3,
    tags: ["factory"],
    // 工業
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30AB\u30FC\u30C93\u679A\u5F15\u304F",
    variableCostType: "vp_token",
    variableCostParam: 3,
    // VPトークン3枚以上でコスト-2
    image: "/cards/glory/smelter.png"
  },
  {
    id: "gl_teleporter",
    name: "\u8EE2\u9001\u88C5\u7F6E",
    cost: 5,
    vp: 22,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30921\u3064\u30B3\u30B9\u30C8\u7121\u8996(\u7121\u6599)\u3067\u5EFA\u3066\u308B\uFF08\u30B3\u30B9\u30C8: \u52B4\u50CD\u80052\u4F53\uFF09",
    workerReq: 2,
    image: "/cards/glory/transfer_device.png"
  },
  {
    id: "gl_revolution_square",
    name: "\u9769\u547D\u5E83\u5834",
    cost: 5,
    vp: 18,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u4EBA\u9593\u306E\u52B4\u50CD\u8005\u304C5\u4EBA\u3067+18\u70B9",
    image: "/cards/glory/revolution_square.png"
  },
  {
    id: "gl_harvest_festival",
    name: "\u53CE\u7A6B\u796D",
    cost: 5,
    vp: 26,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u624B\u672D\u306B\u6D88\u8CBB\u8CA1\u304C4\u679A\u4EE5\u4E0A\u3042\u308C\u3070+26\u70B9",
    image: "/cards/glory/harvest_festival.png"
  },
  {
    id: "gl_tech_exhibition",
    name: "\u6280\u8853\u5C55\u793A\u4F1A",
    cost: 5,
    vp: 24,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u300C\u5DE5\u696D\u300D\u306E\u8CC7\u7523\u4FA1\u5024\u5408\u8A08\u304C30\u4EE5\u4E0A\u3067+24\u70B9",
    image: "/cards/glory/technical_exhibition.png"
  },
  // ============================================================
  // コスト 6 (計3枚)
  // ============================================================
  {
    id: "gl_greenhouse",
    name: "\u6E29\u5BA4",
    cost: 6,
    vp: 18,
    copies: 2,
    tags: ["farm"],
    // 農業
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA14\u679A\u5F15\u304F",
    variableCostType: "vp_token",
    variableCostParam: 4,
    // VPトークン4枚以上でコスト-2
    image: "/cards/glory/greenhouse.png"
  },
  {
    id: "gl_temple_of_purification",
    name: "\u6D44\u706B\u306E\u795E\u6BBF",
    cost: 6,
    vp: 30,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642\u3001\u3053\u308C\u304C\u552F\u4E00\u306E[\u58F2\u5374\u4E0D\u53EF\u30DE\u30FC\u30AF]\u30AB\u30FC\u30C9\u306A\u3089+30\u70B9",
    image: "/cards/glory/temple_of_purification.png"
  },
  // ============================================================
  // コスト 7 (計2枚)
  // ============================================================
  {
    id: "gl_locomotive_factory",
    name: "\u6A5F\u95A2\u8ECA\u5DE5\u5834",
    cost: 7,
    vp: 24,
    copies: 2,
    tags: ["factory"],
    // 工業
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D3\u679A\u6368\u3066\u2192\u5EFA\u7269\u30AB\u30FC\u30C97\u679A\u5F15\u304F",
    variableCostType: "vp_token",
    variableCostParam: 5,
    // VPトークン5枚以上でコスト-3
    image: "/cards/glory/locomotive_factory.png"
  }
];

// mecenat/web/mecenat_cards.ts
var MECENAT_CARD_DEFS = [
  // ============================================================
  // コスト 1 (計18枚)
  // ============================================================
  {
    id: "mc_potato_field",
    name: "\u828B\u7551",
    cost: 1,
    vp: 6,
    copies: 6,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u304C3\u679A\u306B\u306A\u308B\u307E\u3067\u6D88\u8CBB\u8CA1\u3092\u5F15\u304F",
    image: "/cards/mecenat/potato_field.png"
  },
  {
    id: "mc_cafeteria",
    name: "\u98DF\u5802",
    cost: 1,
    vp: 8,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u30921\u679A\u6368\u3066\u3001\u5BB6\u8A08\u304B\u3089$8\u3092\u5F97\u308B",
    image: "/cards/mecenat/cafeteria.png"
  },
  {
    id: "mc_ironworks",
    name: "\u9244\u5DE5\u6240",
    cost: 1,
    vp: 8,
    copies: 3,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u81EA\u5206\u306E\u52B4\u50CD\u8005\u304C\u9271\u5C71\u306B\u3044\u308C\u3070\u5EFA\u7269\u30AB\u30FC\u30C9\u30922\u679A\u5F15\u304F",
    image: "/cards/mecenat/ironworks.png"
  },
  {
    id: "mc_cemetery",
    name: "\u5893\u5730",
    cost: 1,
    vp: 8,
    copies: 2,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642:\u624B\u672D\u304C\u7121\u3044\u306A\u3089+8\u70B9",
    image: "/cards/mecenat/cemetery.png"
  },
  {
    id: "mc_shrine_carpenter",
    name: "\u5BAE\u5927\u5DE5",
    cost: 1,
    vp: 8,
    copies: 5,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30921\u3064\u5EFA\u3066\u308B / \u52DD\u5229\u70B9\u30AB\u30FC\u30C9\u30921\u679A\u5F97\u308B",
    image: "/cards/mecenat/shrine_carpenter.png"
  },
  // ============================================================
  // コスト 2 (計25枚)
  // ============================================================
  {
    id: "mc_old_town",
    name: "\u65E7\u5E02\u8857",
    cost: 2,
    vp: 10,
    copies: 3,
    tags: ["farm", "factory"],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u30AB\u30C6\u30B4\u30EA\u30A2\u30A4\u30B3\u30F3\u304C3\u3064\u4ED8\u3044\u3066\u3044\u307E\u3059\uFF08\u8FB2\u696D\u30FB\u5DE5\u696D\u30FB\u65BD\u8A2D\uFF09",
    image: "/cards/mecenat/old_town.png"
  },
  {
    id: "mc_architecture_firm",
    name: "\u5EFA\u7BC9\u4F1A\u793E",
    cost: 2,
    vp: 10,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u65BD\u8A2D\u306E\u5EFA\u72691\u3064\u3092\u5EFA\u8A2D\u30B3\u30B9\u30C8\u3092\u652F\u6255\u3063\u3066\u5EFA\u3066\u3001\u5EFA\u7269\u30AB\u30FC\u30C9\u30922\u679A\u5F15\u304F",
    image: "/cards/mecenat/architecture_firm.png"
  },
  {
    id: "mc_vegetable_garden",
    name: "\u83DC\u5712",
    cost: 2,
    vp: 10,
    copies: 4,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA1\u30922\u679A\u5F15\u304F / \u52DD\u5229\u70B9\u30AB\u30FC\u30C9\u30921\u679A\u5F97\u308B",
    image: "/cards/mecenat/vegetable_garden.png"
  },
  {
    id: "mc_food_factory",
    name: "\u98DF\u54C1\u5DE5\u5834",
    cost: 2,
    vp: 12,
    copies: 8,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "*\u8FB2\u696D\u306E\u5EFA\u7269\u3092\u6240\u6709\u3057\u3066\u3044\u308B\u306A\u3089\u5EFA\u8A2D\u30B3\u30B9\u30C8-1 / \u624B\u672D\u30922\u679A\u6368\u3066\u3001\u5EFA\u7269\u30AB\u30FC\u30C9\u30924\u679A\u5F15\u304F",
    variableCostType: "has_farm",
    variableCostParam: 1,
    image: "/cards/mecenat/food_factory.png"
  },
  {
    id: "mc_lottery",
    name: "\u5B9D\u304F\u3058",
    cost: 2,
    vp: 10,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5BB6\u8A08\u304B\u3089$20\u3092\u5F97\u3066\u3001$10\u8FD4\u3059",
    image: "/cards/mecenat/lottery.png"
  },
  {
    id: "mc_fish_farm",
    name: "\u990A\u6B96\u5834",
    cost: 2,
    vp: 12,
    copies: 6,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u306B\u6D88\u8CBB\u8CA1\u304C\u3042\u308B\u306A\u3089\u6D88\u8CBB\u8CA1\u30923\u679A\u5F15\u304F / \u7121\u3044\u306A\u30892\u679A\u5F15\u304F",
    image: "/cards/mecenat/fish_farm.png"
  },
  // ============================================================
  // コスト 3 (計9枚)
  // ============================================================
  {
    id: "mc_accounting_office",
    name: "\u4F1A\u8A08\u4E8B\u52D9\u6240",
    cost: 3,
    vp: 12,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642:\u52DD\u5229\u70B9\u30AB\u30FC\u30C9\u306E\u5F97\u70B92\u500D",
    image: "/cards/mecenat/accounting_office.png"
  },
  {
    id: "mc_tourist_ranch",
    name: "\u89B3\u5149\u7267\u5834",
    cost: 3,
    vp: 14,
    copies: 2,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u306B\u3042\u308B\u6D88\u8CBB\u8CA11\u679A\u306B\u3064\u304D\u5BB6\u8A08\u304B\u3089$4\u3092\u5F97\u308B",
    image: "/cards/mecenat/tourist_ranch.png"
  },
  {
    id: "mc_research_lab",
    name: "\u7814\u7A76\u6240",
    cost: 3,
    vp: 16,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30AB\u30FC\u30C9\u30922\u679A\u5F15\u304F / \u52DD\u5229\u70B9\u30AB\u30FC\u30C9\u30921\u679A\u5F97\u308B",
    image: "/cards/mecenat/research_lab.png"
  },
  {
    id: "mc_train_station",
    name: "\u9244\u9053\u99C5",
    cost: 3,
    vp: 18,
    copies: 2,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642:\u6240\u6709\u3059\u308B\u5EFA\u7269\u304C6\u3064\u4EE5\u4E0A\u3042\u308B\u306A\u3089+18\u70B9",
    image: "/cards/mecenat/train_station.png"
  },
  {
    id: "mc_prefab_builder",
    name: "\u30D7\u30EC\u30CF\u30D6\u5DE5\u52D9\u5E97",
    cost: 3,
    vp: 12,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u8CC7\u7523\u4FA1\u502410\u4EE5\u4E0B\u306E\u5EFA\u7269\u3092\u3001\u5EFA\u8A2D\u30B3\u30B9\u30C8\u3092\u7121\u8996\u3057\u30661\u3064\u5EFA\u3066\u308B",
    image: "/cards/mecenat/prefab_builder.png"
  },
  // ============================================================
  // コスト 4 (計9枚)
  // ============================================================
  {
    id: "mc_earth_construction",
    name: "\u5730\u7403\u5EFA\u8A2D",
    cost: 4,
    vp: 16,
    copies: 3,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30922\u3064\u540C\u6642\u306B\u5EFA\u3066\u308B / \u624B\u672D\u304C\u7121\u304F\u306A\u3063\u305F\u3089\u5EFA\u7269\u30AB\u30FC\u30C9\u30923\u679A\u5F15\u304F",
    image: "/cards/mecenat/earth_construction.png"
  },
  {
    id: "mc_brewery",
    name: "\u91B8\u9020\u6240",
    cost: 4,
    vp: 18,
    copies: 2,
    tags: ["farm"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u6D88\u8CBB\u8CA1\u30924\u679A\u5F15\u3044\u3066\u3053\u306E\u30AB\u30FC\u30C9\u306E\u4E0A\u306B\u7F6E\u304F / \u6B21\u30E9\u30A6\u30F3\u30C9\u958B\u59CB\u6642\u306B\u624B\u672D\u306B\u52A0\u3048\u308B",
    image: "/cards/mecenat/brewery.png"
  },
  {
    id: "mc_botanical_garden",
    name: "\u690D\u7269\u5712",
    cost: 4,
    vp: 22,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642:\u6240\u6709\u3059\u308B\u8FB2\u696D\u306E\u5EFA\u7269\u304C3\u3064\u4EE5\u4E0A\u3042\u308B\u306A\u3089+22\u70B9",
    image: "/cards/mecenat/botanical_garden.png"
  },
  {
    id: "mc_shipyard",
    name: "\u9020\u8239\u6240",
    cost: 4,
    vp: 20,
    copies: 3,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u30923\u679A\u6368\u3066\u3001\u5EFA\u7269\u30AB\u30FC\u30C9\u30926\u679A\u5F15\u304F",
    image: "/cards/mecenat/shipyard.png"
  },
  // ============================================================
  // コスト 5 (計6枚)
  // ============================================================
  {
    id: "mc_industrial_park",
    name: "\u5DE5\u696D\u56E3\u5730",
    cost: 5,
    vp: 22,
    copies: 2,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "*\u6240\u6709\u3059\u308B\u5DE5\u696D\u306E\u5EFA\u72691\u3064\u306B\u3064\u304D\u5EFA\u8A2D\u30B3\u30B9\u30C8-1 / \u5EFA\u7269\u30AB\u30FC\u30C9\u30923\u679A\u5F15\u304F",
    variableCostType: "per_factory",
    variableCostParam: 1,
    image: "/cards/mecenat/industrial_park.png"
  },
  {
    id: "mc_museum",
    name: "\u535A\u7269\u9928",
    cost: 5,
    vp: 34,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u5F97\u70B9\u306E\u307F\u3067\u7279\u306B\u6A5F\u80FD\u306F\u3042\u308A\u307E\u305B\u3093",
    image: "/cards/mecenat/museum.png"
  },
  {
    id: "mc_amusement_park",
    name: "\u904A\u5712\u5730",
    cost: 5,
    vp: 24,
    copies: 2,
    tags: [],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u624B\u672D\u30922\u679A\u6368\u3066\u3001\u5BB6\u8A08\u304B\u3089$25\u3092\u5F97\u308B",
    image: "/cards/mecenat/amusement_park.png"
  },
  {
    id: "mc_export_port",
    name: "\u8F38\u51FA\u6E2F",
    cost: 5,
    vp: 24,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642:\u6240\u6709\u3059\u308B\u5DE5\u696D\u306E\u5EFA\u7269\u304C2\u3064\u4EE5\u4E0A\u3042\u308B\u306A\u3089+24\u70B9",
    image: "/cards/mecenat/export_port.png"
  },
  // ============================================================
  // コスト 6 (計3枚)
  // ============================================================
  {
    id: "mc_petrochemical_complex",
    name: "\u77F3\u6CB9\u30B3\u30F3\u30D3\u30CA\u30FC\u30C8",
    cost: 6,
    vp: 28,
    copies: 2,
    tags: ["factory"],
    unsellable: false,
    consumeOnUse: false,
    effectText: "\u5EFA\u7269\u30AB\u30FC\u30C9\u30924\u679A\u5F15\u304F",
    image: "/cards/mecenat/petrochemical_complex.png"
  },
  {
    id: "mc_investment_bank",
    name: "\u6295\u8CC7\u9280\u884C",
    cost: 6,
    vp: 30,
    copies: 1,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "\u7D42\u4E86\u6642:\u6240\u6709\u3059\u308B\u65BD\u8A2D\u306E\u5EFA\u7269\u304C4\u3064\u4EE5\u4E0A\u3042\u308B\u306A\u3089+30\u70B9",
    image: "/cards/mecenat/investment_bank.png"
  },
  // ============================================================
  // コスト 10 (計3枚)
  // ============================================================
  {
    id: "mc_cathedral",
    name: "\u5927\u8056\u5802",
    cost: 10,
    vp: 50,
    copies: 3,
    tags: [],
    unsellable: true,
    consumeOnUse: false,
    effectText: "*\u52DD\u5229\u70B9\u30AB\u30FC\u30C9\u30925\u679A\u4EE5\u4E0A\u6301\u3063\u3066\u3044\u308B\u306A\u3089\u5EFA\u8A2D\u30B3\u30B9\u30C8-4",
    variableCostType: "vp_token",
    variableCostParam: 5,
    image: "/cards/mecenat/cathedral.png"
  }
];

// mecenat/web/cards.ts
var CONSUMABLE_DEF_ID = "__consumable__";
var CONSUMABLE_NAME = "\u6D88\u8CBB\u8CA1";
var ALL_CARDS_MAP = /* @__PURE__ */ new Map();
function registerCards(defs) {
  for (const d of defs) {
    if (ALL_CARDS_MAP.has(d.id)) {
      console.warn(`Duplicate card ID detected: ${d.id}`);
    }
    ALL_CARDS_MAP.set(d.id, d);
  }
}
registerCards(BASE_CARD_DEFS);
registerCards(GLORY_CARD_DEFS);
registerCards(MECENAT_CARD_DEFS);
function getCardDef(defId) {
  if (defId === CONSUMABLE_DEF_ID) {
    return {
      id: CONSUMABLE_DEF_ID,
      name: CONSUMABLE_NAME,
      cost: 0,
      vp: 0,
      copies: 0,
      tags: [],
      unsellable: false,
      consumeOnUse: true,
      effectText: "\u6D88\u8CBB\u8CA1"
    };
  }
  const def = ALL_CARDS_MAP.get(defId);
  if (!def) throw new Error(`Unknown card defId: ${defId}`);
  return def;
}
function getDeckDefs(version) {
  if (version === "glory") {
    return GLORY_CARD_DEFS;
  }
  if (version === "mecenat") {
    return MECENAT_CARD_DEFS;
  }
  return BASE_CARD_DEFS;
}

// mecenat/web/mecenat_rules.ts
var MECENAT_BUILD_ACTIONS = [
  "mc_shrine_carpenter",
  "mc_architecture_firm",
  "mc_prefab_builder"
];
var MECENAT_DRAW_FACTORY_IDS = [
  "mc_food_factory",
  "mc_shipyard"
];
function isMecenatCard(defId) {
  return defId.startsWith("mc_");
}
function isConsumableCard(c) {
  return c.defId === CONSUMABLE_DEF_ID;
}
function getMecenatConstructionCost(p, defId, costReduction) {
  const def = getCardDef(defId);
  let base = def.cost;
  if (def.id === "mc_food_factory") {
    const hasFarm = p.buildings.some((b) => getCardDef(b.card.defId).tags.includes("farm"));
    if (hasFarm) base -= 1;
  } else if (def.id === "mc_industrial_park") {
    const factoryCount = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).length;
    base = Math.max(0, base - factoryCount);
  } else if (def.id === "mc_cathedral") {
    if (p.vpTokens >= 5) base -= 4;
  }
  return Math.max(0, base - costReduction);
}
function canMecenatBuildArchitectureFirm(p) {
  for (const card of p.hand) {
    if (isConsumableCard(card)) continue;
    const def = getCardDef(card.defId);
    if (!def.unsellable) continue;
    const cost = getMecenatConstructionCost(p, card.defId, 0);
    if (p.hand.length - 1 >= cost) return true;
  }
  return false;
}
function canMecenatBuildPrefab(p) {
  return p.hand.some((c) => !isConsumableCard(c) && getCardDef(c.defId).vp <= 10);
}
function getMecenatEarthConstructionTotalCost(p, idx1, idx2) {
  const c1 = p.hand[idx1];
  const c2 = p.hand[idx2];
  if (!c1 || !c2 || isConsumableCard(c1) || isConsumableCard(c2)) return Infinity;
  return getMecenatConstructionCost(p, c1.defId, 0) + getMecenatConstructionCost(p, c2.defId, 0);
}
function canMecenatEarthConstruct(p) {
  const buildingIndices = [];
  for (let i = 0; i < p.hand.length; i++) {
    if (!isConsumableCard(p.hand[i])) buildingIndices.push(i);
  }
  if (buildingIndices.length < 2) return false;
  const remaining = p.hand.length - 2;
  for (let a = 0; a < buildingIndices.length; a++) {
    for (let b = a + 1; b < buildingIndices.length; b++) {
      const totalCost = getMecenatEarthConstructionTotalCost(p, buildingIndices[a], buildingIndices[b]);
      if (remaining >= totalCost) return true;
    }
  }
  return false;
}
function getMecenatTouristRanchIncome(p) {
  const consumables = p.hand.filter(isConsumableCard).length;
  return consumables * 4;
}
function hasOwnWorkerInMine(G, p) {
  const mine = G.publicWorkplaces.find((w) => w.id === "mine");
  if (!mine) return false;
  const entry = Object.entries(G.players).find(([, pl]) => pl === p);
  if (!entry) return false;
  const playerIndex = parseInt(entry[0], 10);
  return mine.workers.includes(playerIndex);
}
function canPlaceOnMecenatBuilding(G, p, defId, canBuildAny) {
  switch (defId) {
    case "mc_potato_field":
      return p.hand.length < 3;
    case "mc_cafeteria":
      return p.hand.length >= 1 && G.household >= 8;
    case "mc_ironworks":
      return hasOwnWorkerInMine(G, p);
    case "mc_shrine_carpenter":
      return canBuildAny(p, 0);
    case "mc_architecture_firm":
      return canMecenatBuildArchitectureFirm(p);
    case "mc_vegetable_garden":
      return true;
    case "mc_food_factory":
      return p.hand.length >= 2;
    case "mc_lottery":
      return G.household >= 20;
    case "mc_fish_farm":
      return true;
    case "mc_tourist_ranch":
      return G.household >= getMecenatTouristRanchIncome(p);
    case "mc_research_lab":
      return true;
    case "mc_prefab_builder":
      return canMecenatBuildPrefab(p);
    case "mc_earth_construction":
      return canMecenatEarthConstruct(p);
    case "mc_brewery":
      return true;
    case "mc_shipyard":
      return p.hand.length >= 3;
    case "mc_industrial_park":
      return true;
    case "mc_amusement_park":
      return p.hand.length >= 2 && G.household >= 25;
    case "mc_petrochemical_complex":
      return true;
    default:
      return !getCardDef(defId).unsellable;
  }
}
function applyMecenatBuildingEffect(G, pid, defId, io) {
  const p = G.players[pid];
  const pNum = parseInt(pid, 10) + 1;
  switch (defId) {
    case "mc_potato_field": {
      const need = Math.max(0, 3 - p.hand.length);
      io.drawConsumables(G, pid, need);
      return true;
    }
    case "mc_ironworks": {
      p.hand.push(...io.drawCards(G, 2));
      return true;
    }
    case "mc_vegetable_garden": {
      io.drawConsumables(G, pid, 2);
      p.vpTokens += 1;
      return true;
    }
    case "mc_lottery": {
      G.household -= 10;
      p.money += 10;
      return true;
    }
    case "mc_fish_farm": {
      const hasConsumable = p.hand.some(isConsumableCard);
      io.drawConsumables(G, pid, hasConsumable ? 3 : 2);
      return true;
    }
    case "mc_tourist_ranch": {
      const income = getMecenatTouristRanchIncome(p);
      G.household -= income;
      p.money += income;
      return true;
    }
    case "mc_research_lab": {
      p.hand.push(...io.drawCards(G, 2));
      p.vpTokens += 1;
      return true;
    }
    case "mc_brewery": {
      p.deferredConsumables = (p.deferredConsumables ?? 0) + 4;
      io.pushLog(G, `P${pNum}\u306F[\u91B8\u9020\u6240]\u3067\u6D88\u8CBB\u8CA14\u679A\u3092\u4E88\u7D04\uFF08\u6B21\u30E9\u30A6\u30F3\u30C9\u958B\u59CB\u6642\u306B\u624B\u672D\u3078\uFF09`);
      return true;
    }
    case "mc_industrial_park": {
      p.hand.push(...io.drawCards(G, 3));
      return true;
    }
    case "mc_petrochemical_complex": {
      p.hand.push(...io.drawCards(G, 4));
      return true;
    }
    // 捨て札選択が必要な建物
    case "mc_cafeteria":
      G.phase = "discard";
      G.discardState = {
        count: 1,
        reason: "\u98DF\u5802\uFF081\u679A\u6368\u3066\u2192\u5BB6\u8A08$8\uFF09",
        selectedIndices: [],
        callbackAction: "mc_discard_money",
        callbackData: { amount: 8, defId: "mc_cafeteria", name: "\u98DF\u5802" }
      };
      return false;
    case "mc_food_factory":
      G.phase = "discard";
      G.discardState = {
        count: 2,
        reason: "\u98DF\u54C1\u5DE5\u5834\uFF082\u679A\u6368\u3066\u21924\u679A\u5F15\u304F\uFF09",
        selectedIndices: [],
        callbackAction: "draw",
        callbackData: { count: 4 }
      };
      return false;
    case "mc_shipyard":
      G.phase = "discard";
      G.discardState = {
        count: 3,
        reason: "\u9020\u8239\u6240\uFF083\u679A\u6368\u3066\u21926\u679A\u5F15\u304F\uFF09",
        selectedIndices: [],
        callbackAction: "draw",
        callbackData: { count: 6 }
      };
      return false;
    case "mc_amusement_park":
      G.phase = "discard";
      G.discardState = {
        count: 2,
        reason: "\u904A\u5712\u5730\uFF082\u679A\u6368\u3066\u2192\u5BB6\u8A08$25\uFF09",
        selectedIndices: [],
        callbackAction: "mc_discard_money",
        callbackData: { amount: 25, defId: "mc_amusement_park", name: "\u904A\u5712\u5730" }
      };
      return false;
    // 建設選択が必要な建物
    case "mc_shrine_carpenter":
      G.phase = "build";
      G.buildState = { costReduction: 0, drawAfterBuild: 0, action: "mc_shrine_carpenter", selectedCardIndex: null };
      return false;
    case "mc_architecture_firm":
      G.phase = "build";
      G.buildState = { costReduction: 0, drawAfterBuild: 2, action: "mc_architecture_firm", selectedCardIndex: null };
      return false;
    case "mc_prefab_builder":
      G.phase = "build";
      G.buildState = { costReduction: 99, drawAfterBuild: 0, action: "mc_prefab_builder", selectedCardIndex: null };
      return false;
    case "mc_earth_construction":
      G.phase = "dualConstruction";
      G.dualConstructionState = { selectedCardIndices: [] };
      G.buildState = { costReduction: 0, drawAfterBuild: 0, action: "mc_earth_construction", selectedCardIndex: null };
      return false;
    default:
      return true;
  }
}
function restoreLastMecenatPlacement(G, pid) {
  const ev = G.lastPlacementEvent;
  if (!ev || ev.playerId !== pid) return false;
  const p = G.players[pid];
  const pIdx = parseInt(pid, 10);
  if (ev.moveName === "placeWorkerOnBuilding") {
    const slot = p.buildings.find((b) => b.card.uid === ev.targetId && b.workerPlaced);
    if (!slot) return false;
    slot.workerPlaced = false;
    const def = getCardDef(slot.card.defId);
    p.availableWorkers += def.workerReq ?? 1;
    return true;
  }
  if (ev.moveName === "placeWorker") {
    const wp = G.publicWorkplaces.find((w) => w.id === ev.targetId);
    if (!wp) return false;
    const workerPos = wp.workers.lastIndexOf(pIdx);
    if (workerPos < 0) return false;
    wp.workers.splice(workerPos, 1);
    const workerCost = wp.fromBuildingDefId ? getCardDef(wp.fromBuildingDefId).workerReq ?? 1 : 1;
    p.availableWorkers += workerCost;
    return true;
  }
  return false;
}
function deliverMecenatDeferredConsumables(G, io) {
  if (G.version !== "mecenat") return;
  for (const pid of Object.keys(G.players)) {
    const p = G.players[pid];
    const count = p.deferredConsumables ?? 0;
    if (count > 0) {
      io.drawConsumables(G, pid, count);
      p.deferredConsumables = 0;
      io.pushLog(G, `P${parseInt(pid, 10) + 1}\u306F[\u91B8\u9020\u6240]\u306E\u4E88\u7D04\u6D88\u8CBB\u8CA1${count}\u679A\u3092\u624B\u672D\u306B\u52A0\u3048\u305F (\u624B\u672D: ${p.hand.length}\u679A)`);
    }
  }
}
function calculateMecenatEndBonuses(p, baseTokenVP) {
  let bonusVP = 0;
  const details = [];
  for (const slot of p.buildings) {
    const id = slot.card.defId;
    if (id === "mc_accounting_office" && baseTokenVP > 0) {
      bonusVP += baseTokenVP;
      details.push({ name: "\u4F1A\u8A08\u4E8B\u52D9\u6240\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: baseTokenVP });
    } else if (id === "mc_cemetery") {
      if (p.hand.length === 0) {
        bonusVP += 8;
        details.push({ name: "\u5893\u5730\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 8 });
      }
    } else if (id === "mc_train_station") {
      if (p.buildings.length >= 6) {
        bonusVP += 18;
        details.push({ name: "\u9244\u9053\u99C5\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 18 });
      }
    } else if (id === "mc_botanical_garden") {
      const farmCount = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("farm")).length;
      if (farmCount >= 3) {
        bonusVP += 22;
        details.push({ name: "\u690D\u7269\u5712\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 22 });
      }
    } else if (id === "mc_export_port") {
      const factoryCount = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).length;
      if (factoryCount >= 2) {
        bonusVP += 24;
        details.push({ name: "\u8F38\u51FA\u6E2F\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 24 });
      }
    } else if (id === "mc_investment_bank") {
      const facilityCount = p.buildings.filter((b) => getCardDef(b.card.defId).unsellable).length;
      if (facilityCount >= 4) {
        bonusVP += 30;
        details.push({ name: "\u6295\u8CC7\u9280\u884C\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 30 });
      }
    }
  }
  return { bonusVP, details };
}

// mecenat/web/game.ts
var _uidCounter = 0;
function uid(runtime) {
  return `c${runtime ? runtime.uid++ : _uidCounter++}`;
}
function dealRandom(runtime) {
  if (!runtime) return Math.random();
  runtime.rng = runtime.rng + 1831565813 >>> 0;
  let x = Math.imul(runtime.rng ^ runtime.rng >>> 15, 1 | runtime.rng);
  x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
  return ((x ^ x >>> 14) >>> 0) / 4294967296;
}
function isConsumable(c) {
  return c.defId === CONSUMABLE_DEF_ID;
}
function usesModernismPayment(G) {
  return G.discardState?.callbackAction === "build_cost" && G.buildState?.action === "gl_modernism_construction";
}
function discardPaymentValue(hand, selected, modernism) {
  return modernism ? selected.reduce((sum, i) => sum + (hand[i]?.defId === CONSUMABLE_DEF_ID ? 2 : 1), 0) : selected.length;
}
function isValidModernismPayment(hand, selected, cost) {
  const value = discardPaymentValue(hand, selected, true);
  if (value === cost) return true;
  return value === cost + 1 && cost % 2 === 1 && selected.every((i) => isConsumable(hand[i]));
}
function getPaydaySale(player, payday) {
  const selectedVPs = payday.selectedBuildingIndices.map((i) => getCardDef(player.buildings[i].card.defId).vp);
  const sellTotal = selectedVPs.reduce((sum, vp) => sum + vp, 0);
  const totalFunds = player.money + sellTotal;
  const shortfall = Math.max(0, payday.totalWage - totalFunds);
  const excessive = selectedVPs.length > 0 && totalFunds - Math.min(...selectedVPs) >= payday.totalWage;
  const allSelected = selectedVPs.length === player.buildings.filter((b) => !getCardDef(b.card.defId).unsellable).length;
  const canConfirm = !excessive && (shortfall === 0 || selectedVPs.length > 0 && allSelected);
  return { sellTotal, shortfall, excessive, canConfirm };
}
function pushLog(G, text) {
  G.log.push({ text, round: G.round });
}
function recordPlacementEvent(G, playerId, moveName, targetId) {
  const nextSeq = (G.lastPlacementEvent?.seq ?? 0) + 1;
  G.lastPlacementEvent = {
    seq: nextSeq,
    playerId,
    moveName,
    targetId
  };
}
function normalizePlayerName(name, fallback) {
  if (typeof name !== "string") return fallback;
  const trimmed = name.trim();
  return trimmed || fallback;
}
function getAuthorizedSequentialPlayerId(ctx, playerID) {
  const pid = playerID !== void 0 && playerID !== null ? String(playerID) : String(ctx.currentPlayer);
  return pid === String(ctx.currentPlayer) ? pid : null;
}
function buildDeck(version, runtime) {
  const cards = [];
  const defs = getDeckDefs(version);
  for (const def of defs) {
    for (let i = 0; i < def.copies; i++) {
      cards.push({ uid: uid(runtime), defId: def.id });
    }
  }
  shuffleCardsInPlace(cards, runtime);
  return cards;
}
function shuffleCardsInPlace(cards, runtime) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(dealRandom(runtime) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
}
function drawCards(G, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (G.deck.length === 0 && G.discard.length > 0) {
      G.deck = G.discard;
      G.discard = [];
      shuffleCardsInPlace(G.deck, G.dealRuntime);
    }
    drawn.push(G.deck.pop() ?? drawConsumable(G));
  }
  return drawn;
}
function drawConsumables(G, pid, count) {
  const p = G.players[pid];
  for (let i = 0; i < count; i++) p.hand.push(drawConsumable(G));
}
function drawConsumable(G) {
  G.consumableCounter++;
  return makeConsumable(G.dealRuntime);
}
function discardCard(G, card) {
  if (!isConsumable(card)) G.discard.push(card);
}
function makeConsumable(runtime) {
  return { uid: uid(runtime), defId: CONSUMABLE_DEF_ID };
}
function getWagePerWorker(round) {
  if (round <= 2) return 2;
  if (round <= 5) return 3;
  if (round <= 7) return 4;
  return 5;
}
function humanWorkerCount(p) {
  return Math.max(0, p.workers - p.robotWorkers);
}
function getGameCafeIncome(remainingWorkers) {
  return remainingWorkers === 0 ? 10 : 5;
}
function getMuseumIncome(p) {
  return p.hand.length === 5 ? 14 : 7;
}
function totalAvailableWorkers(G) {
  return Object.values(G.players).reduce((sum, p) => sum + p.availableWorkers, 0);
}
function syncPaydayTurnState(G) {
  if (!G.paydayState) return null;
  const nextPending = Object.entries(G.paydayState.playerStates).find(([, ps]) => !ps.confirmed && ps.step !== "done");
  if (!nextPending) return null;
  const [nextPid, nextState] = nextPending;
  G.paydayState.currentPlayerIndex = parseInt(nextPid);
  G.paydayState.totalWage = nextState.totalWage;
  G.paydayState.selectedBuildingIndices = [...nextState.selectedBuildingIndices];
  G.activePlayer = parseInt(nextPid);
  return nextPid;
}
function resolvePaydayPayment(G, pid, pps) {
  const p = G.players[pid];
  if (p.money >= pps.totalWage) {
    p.money -= pps.totalWage;
    G.household += pps.totalWage;
    pushLog(G, `P${parseInt(pid) + 1}: \u7D66\u6599$${pps.totalWage}\u3092\u652F\u6255\u3044 (\u6240\u6301\u91D1: $${p.money})`);
    return;
  }
  const paid = p.money;
  G.household += paid;
  p.money = 0;
  const debt = pps.totalWage - paid;
  p.unpaidDebts += debt;
  pushLog(G, `P${parseInt(pid) + 1}: \u7D66\u6599$${pps.totalWage}\u4E0D\u8DB3 ($${paid}\u306E\u307F\u652F\u6255\u3044, $${debt}\u304C\u672A\u6255\u3044)`);
}
function advancePaydayPlayerStep(G, pid, pps) {
  const p = G.players[pid];
  const excessCount = Math.max(0, p.hand.length - p.maxHandSize);
  pps.needsSelling = false;
  pps.selectedBuildingIndices = [];
  pps.excessCount = excessCount;
  pps.selectedIndices = [];
  if (excessCount > 0) {
    pps.step = "cleanup";
    pps.confirmed = false;
  } else {
    pps.step = "done";
    pps.confirmed = true;
  }
}
function findNextPlayer(G, ctx) {
  const n = ctx.numPlayers;
  for (let off = 1; off <= n; off++) {
    const idx = (parseInt(ctx.currentPlayer) + off) % n;
    if (G.players[String(idx)].availableWorkers > 0) return String(idx);
  }
  return null;
}
function getConstructionCost(p, defId, costReduction) {
  if (isMecenatCard(defId)) {
    return getMecenatConstructionCost(p, defId, costReduction);
  }
  const def = getCardDef(defId);
  let base = def.cost;
  if (def.variableCostType === "vp_token" && def.variableCostParam !== void 0) {
    if (p.vpTokens >= def.variableCostParam) {
      if (def.id === "gl_steam_factory") base -= 1;
      else if (def.id === "gl_refinery") base -= 2;
      else if (def.id === "gl_greenhouse") base -= 2;
      else if (def.id === "gl_locomotive_factory") base -= 3;
    }
  }
  return Math.max(0, base - costReduction);
}
function canBuildAnything(p, costReduction, isModernism = false) {
  for (const card of p.hand) {
    if (isConsumable(card)) continue;
    const cost = getConstructionCost(p, card.defId, costReduction);
    if (isModernism) {
      let totalValue = 0;
      for (const h of p.hand) {
        if (h.uid === card.uid) continue;
        totalValue += isConsumable(h) ? 2 : 1;
      }
      if (totalValue >= cost) return true;
    } else {
      if (p.hand.length - 1 >= cost) return true;
    }
  }
  return false;
}
function canBuildModernism(p) {
  for (const card of p.hand) {
    if (isConsumable(card)) continue;
    const cost = getConstructionCost(p, card.defId, 0);
    let totalValue = 0;
    for (const h of p.hand) {
      if (h.uid === card.uid) continue;
      totalValue += isConsumable(h) ? 2 : 1;
    }
    if (totalValue >= cost) return true;
  }
  return false;
}
function canBuildFarmFree(p) {
  return p.hand.some((c) => !isConsumable(c) && getCardDef(c.defId).tags.includes("farm"));
}
function canDualConstruct(p) {
  const costGroups = {};
  const buildingCards = p.hand.filter((c) => !isConsumable(c));
  for (const c of buildingCards) {
    const def = getCardDef(c.defId);
    costGroups[def.cost] = (costGroups[def.cost] || 0) + 1;
  }
  for (const [costStr, count] of Object.entries(costGroups)) {
    if (count >= 2) {
      const cost = parseInt(costStr);
      const remaining = p.hand.length - 2;
      if (remaining >= cost) return true;
    }
  }
  return false;
}
function canPlaceOnBuilding(G, p, defId) {
  if (isMecenatCard(defId)) {
    return canPlaceOnMecenatBuilding(G, p, defId, canBuildAnything);
  }
  switch (defId) {
    case "orchard":
      return p.hand.length < 4;
    case "factory":
      return p.hand.length >= 2;
    case "auto_factory":
      return p.hand.length >= 3;
    case "restaurant":
      return p.hand.length >= 1 && G.household >= 15;
    case "coffee_shop":
      return G.household >= 5;
    case "construction_co":
      return canBuildAnything(p, 1);
    case "pioneer":
      return canBuildFarmFree(p);
    case "general_contractor":
      return canBuildAnything(p, 0);
    case "dual_construction":
      return canDualConstruct(p);
    // unsellableだが配置効果がある建物
    case "slash_burn":
      return true;
    // Glory
    case "gl_steam_factory":
      return p.hand.length >= 2;
    case "gl_locomotive_factory":
      return p.hand.length >= 3;
    case "gl_theater":
      return p.hand.length >= 2 && G.household >= 20;
    case "gl_game_cafe":
      return G.household >= getGameCafeIncome(p.availableWorkers - 1);
    case "gl_museum":
      return G.household >= getMuseumIncome(p);
    case "gl_colonist":
      return canBuildAnything(p, 0);
    case "gl_skyscraper":
      return canBuildAnything(p, 0);
    case "gl_modernism_construction":
      return canBuildModernism(p);
    case "gl_teleporter":
      return canBuildAnything(p, 99);
    // unsellableでswitchに列挙なし → 配置不可（パッシブ効果のみ）
    default:
      return !getCardDef(defId).unsellable;
  }
}
function canPlacePublicWorkplace(G, p, wp) {
  const defId = wp.fromBuildingDefId;
  if (p.availableWorkers < (defId ? getCardDef(defId).workerReq ?? 1 : 1)) return false;
  if (!wp.multipleAllowed && wp.workers.length > 0) return false;
  const humans = humanWorkerCount(p);
  switch (wp.specialEffect) {
    case "hire_worker":
    case "hire_immediate":
      return humans < p.maxWorkers;
    case "expand4":
      return humans < 4;
    case "expand5":
      return humans < 5;
    case "build":
      return canBuildAnything(p, 0);
  }
  const sale = parseSellEffect(wp.specialEffect);
  if (sale) return p.hand.length >= sale.count && G.household >= sale.amount;
  return !defId || canPlaceOnBuilding(G, p, defId);
}
function canPlaceOwnedWorkplace(G, p, slot) {
  const defId = slot.card.defId;
  if (slot.workerPlaced || p.availableWorkers < (getCardDef(defId).workerReq ?? 1)) return false;
  return canPlaceOnBuilding(G, p, defId);
}
function createInitialWorkplaces(numPlayers, version) {
  const wps = [
    { id: "quarry", name: "\u63A1\u77F3\u5834", effectText: "\u30AB\u30FC\u30C91\u679A\u5F15\u304F\uFF0B\u30B9\u30BF\u30FC\u30C8\u30D7\u30EC\u30A4\u30E4\u30FC", multipleAllowed: false, workers: [], specialEffect: "start_player_draw", addedAtRound: 0, fromBuilding: false },
    { id: "mine", name: "\u9271\u5C71", effectText: "\u30AB\u30FC\u30C91\u679A\u5F15\u304F\uFF08\u8907\u6570\u914D\u7F6E\u53EF\uFF09", multipleAllowed: true, workers: [], specialEffect: "draw1", addedAtRound: 0, fromBuilding: false },
    { id: "school", name: "\u5B66\u6821", effectText: "\u52B4\u50CD\u8005+1\uFF08\u6B21\u30E9\u30A6\u30F3\u30C9\u304B\u3089\uFF09", multipleAllowed: false, workers: [], specialEffect: "hire_worker", addedAtRound: 0, fromBuilding: false },
    { id: "carpenter", name: "\u5927\u5DE5", effectText: "\u5EFA\u7269\u30921\u3064\u5EFA\u8A2D", multipleAllowed: false, workers: [], specialEffect: "build", addedAtRound: 0, fromBuilding: false }
  ];
  if (version === "glory") {
    wps.push({ id: "ruins", name: "\u907A\u8DE1", effectText: "\u6D88\u8CBB\u8CA11\u679A\uFF0BVP\u30C8\u30FC\u30AF\u30F31\u679A\u3092\u5F97\u308B", multipleAllowed: false, workers: [], specialEffect: "ruins", addedAtRound: 0, fromBuilding: false });
  }
  const carpCount = numPlayers <= 2 ? 1 : numPlayers <= 3 ? 2 : 3;
  for (let i = 1; i < carpCount; i++) {
    wps.push({ ...wps[3], id: `carpenter_${i + 1} `, workers: [] });
  }
  return wps;
}
function getRoundWorkplace(round, numPlayers) {
  const map = {
    2: { id: "stall", name: "\u9732\u5E97", et: "\u624B\u672D1\u679A\u6368\u3066\u2192\u5BB6\u8A08$6", se: "sell_1_6", ma3p: true },
    3: { id: "market", name: "\u5E02\u5834", et: "\u624B\u672D2\u679A\u6368\u3066\u2192\u5BB6\u8A08$12", se: "sell_2_12", ma3p: true },
    4: { id: "high_school", name: "\u9AD8\u7B49\u5B66\u6821", et: "\u52B4\u50CD\u8005\u30924\u4EBA\u306B", se: "expand4", ma3p: false },
    5: { id: "supermarket", name: "\u30B9\u30FC\u30D1\u30FC\u30DE\u30FC\u30B1\u30C3\u30C8", et: "\u624B\u672D3\u679A\u6368\u3066\u2192\u5BB6\u8A08$18", se: "sell_3_18", ma3p: true },
    6: { id: "university", name: "\u5927\u5B66", et: "\u52B4\u50CD\u8005\u30925\u4EBA\u306B", se: "expand5", ma3p: false },
    7: { id: "dept_store", name: "\u767E\u8CA8\u5E97", et: "\u624B\u672D4\u679A\u6368\u3066\u2192\u5BB6\u8A08$24", se: "sell_4_24", ma3p: true },
    8: { id: "vocational", name: "\u5C02\u9580\u5B66\u6821", et: "\u52B4\u50CD\u8005+1\uFF08\u5373\u4F7F\u7528\u53EF\uFF09", se: "hire_immediate", ma3p: false },
    9: { id: "expo", name: "\u4E07\u535A", et: "\u624B\u672D5\u679A\u6368\u3066\u2192\u5BB6\u8A08$30", se: "sell_5_30", ma3p: true }
  };
  const d = map[round];
  if (!d) return null;
  const ma = numPlayers <= 2 ? false : d.ma3p;
  return { id: d.id, name: d.name, effectText: d.et, multipleAllowed: ma, workers: [], specialEffect: d.se, addedAtRound: round, fromBuilding: false };
}
function parseSellEffect(se) {
  const m = se.match(/^sell_(\d+)_(\d+)$/);
  if (!m) return null;
  return { count: parseInt(m[1]), amount: parseInt(m[2]) };
}
function calculateScores(G) {
  const results = [];
  for (const pid of Object.keys(G.players)) {
    const p = G.players[pid];
    let buildingVP = 0, bonusVP = 0;
    const buildingDetails = [];
    for (const b of p.buildings) {
      const def = getCardDef(b.card.defId);
      buildingVP += def.vp;
    }
    const has = (id) => p.buildings.some((b) => b.card.defId === id);
    const bonusMap = {};
    if (has("real_estate")) {
      const bonus = p.buildings.length * 3;
      bonusVP += bonus;
      bonusMap["real_estate"] = bonus;
    }
    if (has("agri_coop")) {
      const bonus = p.hand.filter((c) => isConsumable(c)).length * 3;
      bonusVP += bonus;
      bonusMap["agri_coop"] = bonus;
    }
    if (has("labor_union")) {
      const bonus = p.workers * 6;
      bonusVP += bonus;
      bonusMap["labor_union"] = bonus;
    }
    if (has("headquarters")) {
      const bonus = p.buildings.filter((b) => getCardDef(b.card.defId).unsellable).length * 6;
      bonusVP += bonus;
      bonusMap["headquarters"] = bonus;
    }
    if (has("railroad")) {
      const bonus = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).length * 8;
      bonusVP += bonus;
      bonusMap["railroad"] = bonus;
    }
    for (const b of p.buildings) {
      const def = getCardDef(b.card.defId);
      const bBonus = bonusMap[def.id] || 0;
      buildingDetails.push({ name: def.name, baseVP: def.vp, bonusVP: bBonus });
    }
    const moneyVP = p.money;
    const rawDebts = p.unpaidDebts;
    const hasLawOffice = has("law_office");
    const exemptedDebts = hasLawOffice ? Math.min(rawDebts, 5) : 0;
    const effectiveDebts = rawDebts - exemptedDebts;
    const debtVP = effectiveDebts * -3;
    const tokenSets = Math.floor(p.vpTokens / 3);
    const tokenRemainder = p.vpTokens % 3;
    const tokenVP = tokenSets * 10 + tokenRemainder;
    if (tokenVP > 0) {
      bonusVP += tokenVP;
      buildingDetails.push({ name: "VP\u30C8\u30FC\u30AF\u30F3", baseVP: 0, bonusVP: tokenVP });
    }
    if (has("gl_consumers_coop")) {
      const agriValue = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("farm")).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
      if (agriValue >= 20) {
        bonusVP += 18;
        buildingDetails.push({ name: "\u6D88\u8CBB\u8005\u7D44\u5408\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 18 });
      }
    }
    if (has("gl_guild_hall")) {
      const hasFarm = p.buildings.some((b) => getCardDef(b.card.defId).tags.includes("farm"));
      const hasFactory = p.buildings.some((b) => getCardDef(b.card.defId).tags.includes("factory"));
      if (hasFarm && hasFactory) {
        bonusVP += 20;
        buildingDetails.push({ name: "\u30AE\u30EB\u30C9\u30DB\u30FC\u30EB\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 20 });
      }
    }
    if (has("gl_ivory_tower")) {
      if (p.vpTokens >= 7) {
        bonusVP += 22;
        buildingDetails.push({ name: "\u8C61\u7259\u306E\u5854\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 22 });
      }
    }
    if (has("gl_revolution_square")) {
      const humanWorkers = p.workers - p.robotWorkers;
      if (humanWorkers >= 5) {
        bonusVP += 18;
        buildingDetails.push({ name: "\u9769\u547D\u5E83\u5834\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 18 });
      }
    }
    if (has("gl_harvest_festival")) {
      const consumables = p.hand.filter((c) => isConsumable(c)).length;
      if (consumables >= 4) {
        bonusVP += 26;
        buildingDetails.push({ name: "\u53CE\u7A6B\u796D\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 26 });
      }
    }
    if (has("gl_tech_exhibition")) {
      const factoryValue = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
      if (factoryValue >= 30) {
        bonusVP += 24;
        buildingDetails.push({ name: "\u6280\u8853\u5C55\u793A\u4F1A\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 24 });
      }
    }
    if (has("gl_temple_of_purification")) {
      const unsellables = p.buildings.filter((b) => getCardDef(b.card.defId).unsellable);
      if (unsellables.length === 1 && unsellables[0].card.defId === "gl_temple_of_purification") {
        bonusVP += 30;
        buildingDetails.push({ name: "\u6D44\u706B\u306E\u795E\u6BBF\u30DC\u30FC\u30CA\u30B9", baseVP: 0, bonusVP: 30 });
      }
    }
    if (G.version === "mecenat") {
      const mc = calculateMecenatEndBonuses(p, tokenVP);
      bonusVP += mc.bonusVP;
      buildingDetails.push(...mc.details);
    }
    const total = buildingVP + moneyVP + debtVP + bonusVP;
    results.push({ playerIndex: parseInt(pid), score: total, breakdown: { buildingVP, moneyVP, debtVP, bonusVP, total, buildingDetails, rawDebts, exemptedDebts, hasLawOffice } });
  }
  const distanceFromStart = (seat) => (seat - G.startPlayer + G.numPlayers) % G.numPlayers;
  return results.sort((a, b) => b.score - a.score || distanceFromStart(a.playerIndex) - distanceFromStart(b.playerIndex));
}
function advanceTurnOrPhase(G, ctx, events) {
  if (totalAvailableWorkers(G) === 0) {
    startPayday(G, ctx, events);
  } else {
    const next = findNextPlayer(G, ctx);
    if (next !== null) events.endTurn({ next });
  }
}
function startPayday(G, _ctx, _events) {
  G.phase = "payday";
  G.cleanupState = null;
  const wage = getWagePerWorker(G.round);
  pushLog(G, `--- \u7D66\u6599\u65E5\uFF08\u8CC3\u91D1$${wage}/\u4EBA\uFF09 ---`);
  const playerStates = {};
  let firstNeedsSelling = -1;
  for (let i = 0; i < Object.keys(G.players).length; i++) {
    const pid = String(i);
    const p = G.players[pid];
    const payingWorkers = humanWorkerCount(p);
    const total = wage * payingWorkers;
    const playerState = {
      step: "payday",
      totalWage: total,
      needsSelling: false,
      selectedBuildingIndices: [],
      excessCount: 0,
      selectedIndices: [],
      confirmed: false
    };
    if (p.money >= total) {
      resolvePaydayPayment(G, pid, playerState);
      advancePaydayPlayerStep(G, pid, playerState);
      playerStates[pid] = playerState;
      continue;
    } else {
      const hasSellable = p.buildings.some((b) => !getCardDef(b.card.defId).unsellable);
      if (hasSellable) {
        playerState.step = "payday";
        playerState.needsSelling = true;
        playerStates[pid] = playerState;
        continue;
      } else {
        resolvePaydayPayment(G, pid, playerState);
        advancePaydayPlayerStep(G, pid, playerState);
        playerStates[pid] = playerState;
        continue;
      }
    }
  }
  const firstPendingPid = Object.entries(playerStates).find(([, ps]) => !ps.confirmed && ps.step !== "done")?.[0] ?? "0";
  G.paydayState = {
    wagePerWorker: wage,
    playerStates,
    // 後方互換用
    currentPlayerIndex: parseInt(firstPendingPid),
    totalWage: playerStates[firstPendingPid]?.totalWage ?? 0,
    selectedBuildingIndices: [...playerStates[firstPendingPid]?.selectedBuildingIndices ?? []]
  };
  G.activePlayer = parseInt(firstPendingPid);
  if (!syncPaydayTurnState(G)) {
    finishPayday(G, _ctx, _events);
  } else if (G.isOnline) {
    _events.setActivePlayers({ all: Stage.NULL });
  } else {
    _events.endTurn({ next: String(G.paydayState.currentPlayerIndex) });
  }
}
function continuePayday(G, ctx, events) {
  if (!G.paydayState) return;
  if (!syncPaydayTurnState(G)) {
    finishPayday(G, ctx, events);
    return;
  }
  if (!G.isOnline) {
    const nextUnconfirmed = Object.entries(G.paydayState.playerStates).find(([, ps]) => !ps.confirmed);
    if (nextUnconfirmed) {
      const nextPid = parseInt(nextUnconfirmed[0]);
      G.paydayState.currentPlayerIndex = nextPid;
      G.paydayState.totalWage = nextUnconfirmed[1].totalWage;
      G.paydayState.selectedBuildingIndices = nextUnconfirmed[1].selectedBuildingIndices;
      G.activePlayer = nextPid;
      if (!G.isOnline) {
        events.endTurn({ next: String(nextPid) });
      }
    }
  }
}
function finishPayday(G, ctx, events) {
  G.paydayState = null;
  finishCleanup(G, ctx, events);
}
function continueCleanup(G, ctx, events) {
  if (!G.cleanupState) return;
  const allConfirmed = Object.values(G.cleanupState.playerStates).every((ps) => ps.confirmed);
  if (allConfirmed) {
    G.cleanupState = null;
    finishCleanup(G, ctx, events);
  } else {
    const nextUnconfirmed = Object.entries(G.cleanupState.playerStates).find(([, ps]) => !ps.confirmed);
    if (nextUnconfirmed) {
      const nextPid = parseInt(nextUnconfirmed[0]);
      G.cleanupState.currentPlayerIndex = nextPid;
      G.cleanupState.excessCount = nextUnconfirmed[1].excessCount;
      G.cleanupState.selectedIndices = nextUnconfirmed[1].selectedIndices;
      G.activePlayer = nextPid;
      if (!G.isOnline) {
        events.endTurn({ next: String(nextPid) });
      }
    }
  }
}
function recordRoundStats(G) {
  if (!G.stats) return;
  const scores = calculateScores(G);
  for (const pid of Object.keys(G.players)) {
    const p = G.players[pid];
    const pScore = scores.find((s) => s.playerIndex === parseInt(pid));
    G.stats.players[pid].push({
      round: G.round,
      money: p.money,
      workers: p.workers,
      buildingCount: p.buildings.length,
      unpaidDebts: p.unpaidDebts,
      vpTokens: p.vpTokens,
      currentVP: pScore ? pScore.score : 0
    });
  }
}
function finishCleanup(G, _ctx, _events) {
  G.cleanupState = null;
  recordRoundStats(G);
  if (G.round >= 9) {
    G.phase = "gameEnd";
    G.finalScores = calculateScores(G);
    pushLog(G, "=== \u30B2\u30FC\u30E0\u7D42\u4E86\uFF01 ===");
    return;
  }
  advanceRound(G, _events);
}
function advanceRound(G, events) {
  G.round++;
  pushLog(G, `=== \u30E9\u30A6\u30F3\u30C9 ${G.round} \u958B\u59CB\uFF08\u8CC3\u91D1: $${getWagePerWorker(G.round)}, \u5BB6\u8A08: $${G.household}) ===`);
  const newWP = getRoundWorkplace(G.round, G.numPlayers);
  if (newWP) {
    G.publicWorkplaces.push(newWP);
    pushLog(G, `\u65B0\u3057\u3044\u8077\u5834 [${newWP.name}] \u304C\u8FFD\u52A0\u3055\u308C\u307E\u3057\u305F (\u52B9\u679C: ${newWP.effectText})`);
  }
  const burnPublicIds = [];
  for (const wp of G.publicWorkplaces) {
    if (wp.fromBuildingDefId === "slash_burn" && wp.workers.length > 0) {
      burnPublicIds.push(wp.id);
    }
    wp.workers = [];
  }
  for (const bpId of burnPublicIds) {
    const wpIdx = G.publicWorkplaces.findIndex((w) => w.id === bpId);
    if (wpIdx >= 0) {
      const wp = G.publicWorkplaces[wpIdx];
      const cardUidMatch = wp.id.match(/^sold_(.+)$/);
      if (cardUidMatch) {
        G.discard.push({ uid: cardUidMatch[1], defId: "slash_burn" });
      }
      G.publicWorkplaces.splice(wpIdx, 1);
      pushLog(G, `[\u713C\u7551]\uFF08\u516C\u5171\uFF09\u304C\u4F7F\u7528\u3055\u308C\u6368\u3066\u672D\u306B\u306A\u308A\u307E\u3057\u305F`);
    }
  }
  for (const pid of Object.keys(G.players)) {
    const p = G.players[pid];
    p.availableWorkers = p.workers;
    const burnCards = [];
    for (const b of p.buildings) {
      if (b.card.defId === "slash_burn" && b.workerPlaced) {
        burnCards.push(b.card);
      }
      b.workerPlaced = false;
    }
    if (burnCards.length > 0) {
      p.buildings = p.buildings.filter((b) => !burnCards.some((bc) => bc.uid === b.card.uid));
      for (const bc of burnCards) {
        G.discard.push(bc);
        pushLog(G, `P${parseInt(pid) + 1}\u306E[\u713C\u7551]\u304C\u4F7F\u7528\u3055\u308C\u6368\u3066\u672D\u306B\u306A\u308A\u307E\u3057\u305F`);
      }
    }
  }
  if (G.version === "mecenat") {
    deliverMecenatDeferredConsumables(G, { drawCards, drawConsumables, pushLog });
  }
  G.phase = "work";
  events.endTurn({ next: String(G.startPlayer) });
}
function applySimpleBuildingEffect(G, pid, defId) {
  const p = G.players[pid];
  if (defId === "gl_studio") {
    p.hand.push(...drawCards(G, 1));
    p.vpTokens += 1;
    return;
  }
  if (defId === "gl_game_cafe") {
    const income = getGameCafeIncome(p.availableWorkers);
    p.money += income;
    G.household -= income;
    return;
  }
  switch (defId) {
    case "farm":
      drawConsumables(G, pid, 2);
      break;
    case "slash_burn":
      drawConsumables(G, pid, 5);
      break;
    case "coffee_shop":
      G.household -= 5;
      p.money += 5;
      break;
    case "orchard": {
      const need = Math.max(0, 4 - p.hand.length);
      drawConsumables(G, pid, need);
      break;
    }
    case "large_farm":
      drawConsumables(G, pid, 3);
      break;
    case "steel_mill":
      p.hand.push(...drawCards(G, 3));
      break;
    case "chemical_plant": {
      const n = p.hand.length === 0 ? 4 : 2;
      p.hand.push(...drawCards(G, n));
      break;
    }
    case "mansion":
      break;
    // Glory simple effects
    case "gl_poultry_farm": {
      const drawCount = p.hand.length % 2 !== 0 ? 3 : 2;
      drawConsumables(G, pid, drawCount);
      break;
    }
    case "gl_cotton_farm":
      drawConsumables(G, pid, 5);
      break;
    case "gl_museum": {
      const amount = getMuseumIncome(p);
      p.money += amount;
      G.household -= amount;
      break;
    }
    case "gl_coal_mine":
      p.hand.push(...drawCards(G, 5));
      break;
    case "gl_refinery":
      p.hand.push(...drawCards(G, 3));
      break;
    case "gl_greenhouse":
      drawConsumables(G, pid, 4);
      break;
  }
}
var NationalEconomy = {
  name: "national-economy",
  // ラウンド1の初手をstartPlayerから開始するためのターン設定
  turn: {
    order: {
      first: ({ G }) => G.startPlayer,
      next: ({ ctx }) => (ctx.playOrderPos + 1) % ctx.numPlayers
    }
  },
  setup: ({ ctx }, setupData) => {
    _uidCounter = 0;
    const version = setupData && setupData.version ? setupData.version : "base";
    const rawPlayerNames = setupData && typeof setupData.playerNames === "object" && setupData.playerNames ? setupData.playerNames : {};
    const dealRuntime = Number.isInteger(setupData?.dealSeed) ? { rng: setupData.dealSeed >>> 0, uid: 0 } : void 0;
    const deck = buildDeck(version, dealRuntime);
    const initialStartPlayer = Math.floor(dealRandom(dealRuntime) * ctx.numPlayers);
    const players = {};
    const playerNames = {};
    for (let i = 0; i < ctx.numPlayers; i++) {
      const pid = String(i);
      players[String(i)] = {
        hand: deck.splice(0, 3),
        money: 5 + (i - initialStartPlayer + ctx.numPlayers) % ctx.numPlayers,
        workers: 2,
        availableWorkers: 2,
        buildings: [],
        unpaidDebts: 0,
        maxHandSize: 5,
        maxWorkers: 5,
        vpTokens: 0,
        robotWorkers: 0
      };
      playerNames[pid] = normalizePlayerName(rawPlayerNames[pid], `P${i + 1}`);
    }
    const initialLog = [{ text: `=== \u30E9\u30A6\u30F3\u30C9 1 \u958B\u59CB\uFF08${ctx.numPlayers}\u4EBA\u30D7\u30EC\u30A4 / Version: ${version}\uFF09 ===`, round: 1 }];
    const stats = { players: {} };
    for (let i = 0; i < ctx.numPlayers; i++) {
      stats.players[String(i)] = [];
    }
    return {
      version,
      ...dealRuntime && { dealRuntime },
      players,
      playerNames,
      publicWorkplaces: createInitialWorkplaces(ctx.numPlayers, version),
      household: 0,
      round: 1,
      phase: "work",
      startPlayer: initialStartPlayer,
      deck,
      discard: [],
      consumableCounter: 0,
      numPlayers: ctx.numPlayers,
      discardState: null,
      buildState: null,
      paydayState: null,
      cleanupState: null,
      designOfficeState: null,
      dualConstructionState: null,
      activePlayer: initialStartPlayer,
      log: initialLog,
      lastPlacementEvent: null,
      finalScores: null,
      isOnline: !!(setupData && setupData.isOnline),
      stats
    };
  },
  moves: {
    // ============ ワーカー配置（公共職場） ============
    placeWorker: ({ G, ctx, events, playerID }, workplaceId) => {
      if (G.phase !== "work") return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      const wp = G.publicWorkplaces.find((w) => w.id === workplaceId);
      if (!wp || !canPlacePublicWorkplace(G, p, wp)) return INVALID_MOVE;
      const workerCost = wp.fromBuildingDefId ? getCardDef(wp.fromBuildingDefId).workerReq ?? 1 : 1;
      wp.workers.push(parseInt(pid));
      p.availableWorkers -= workerCost;
      recordPlacementEvent(G, pid, "placeWorker", workplaceId);
      pushLog(G, `P${parseInt(pid) + 1}\u304C[${wp.name}]\u306B\u914D\u7F6E (\u6B8B\u308A\u30EF\u30FC\u30AB\u30FC: ${p.availableWorkers}, \u6240\u6301\u91D1: $${p.money})`);
      if (wp.specialEffect === "ruins") {
        p.hand.push(makeConsumable(G.dealRuntime));
        p.vpTokens += 1;
        pushLog(G, `P${parseInt(pid) + 1}\u304C\u907A\u8DE1\u3067\u6D88\u8CBB\u8CA1\u3068VP\u30C8\u30FC\u30AF\u30F3\u3092\u7372\u5F97`);
        G.phase = "work";
        advanceTurnOrPhase(G, ctx, events);
        return;
      }
      return applyPublicWPEffect(G, ctx, events, wp, pid);
    },
    // ============ ワーカー配置（個人建物） ============
    placeWorkerOnBuilding: ({ G, ctx, events, playerID }, cardUid) => {
      if (G.phase !== "work") return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      const slot = p.buildings.find((b) => b.card.uid === cardUid);
      if (!slot || !canPlaceOwnedWorkplace(G, p, slot)) return INVALID_MOVE;
      const defId = slot.card.defId;
      const def = getCardDef(defId);
      const workerCost = def.workerReq ?? 1;
      slot.workerPlaced = true;
      p.availableWorkers -= workerCost;
      recordPlacementEvent(G, pid, "placeWorkerOnBuilding", cardUid);
      pushLog(G, `P${parseInt(pid) + 1}\u304C\u81EA\u5206\u306E[${def.name}]\u306B\u914D\u7F6E (\u6B8B\u308A\u30EF\u30FC\u30AB\u30FC: ${p.availableWorkers}, \u6240\u6301\u91D1: $${p.money})`);
      if (defId === "gl_automaton") {
        takeMechanicalDoll(G, pid, slot);
        advanceTurnOrPhase(G, ctx, events);
        return;
      }
      return applyBuildingEffect(G, ctx, events, pid, defId);
    },
    // ============ デバッグ用 ============
    debug_setState: ({ G }, payload) => {
      const pid = payload.pid || "0";
      const p = G.players[pid];
      if (payload.money !== void 0) p.money = payload.money;
      if (payload.vpTokens !== void 0) p.vpTokens = payload.vpTokens;
      if (payload.robotWorkers !== void 0) p.robotWorkers = payload.robotWorkers;
      if (payload.workers !== void 0) p.workers = payload.workers;
      if (payload.availableWorkers !== void 0) p.availableWorkers = payload.availableWorkers;
      if (payload.hand !== void 0) p.hand = payload.hand;
      if (payload.buildings !== void 0) p.buildings = payload.buildings;
      if (payload.household !== void 0) G.household = payload.household;
    },
    // ============ カード捨て選択トグル ============
    toggleDiscard: ({ G, ctx, playerID }, cardIndex) => {
      if (G.phase === "payday" && G.paydayState) {
        const pid2 = playerID !== void 0 && playerID !== null ? String(playerID) : String(G.paydayState.currentPlayerIndex);
        const pps = G.paydayState.playerStates[pid2];
        if (pps?.step === "cleanup" && !pps.confirmed) {
          if (G.version === "mecenat" && (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= G.players[pid2].hand.length)) {
            return INVALID_MOVE;
          }
          const idx2 = pps.selectedIndices.indexOf(cardIndex);
          if (idx2 >= 0) pps.selectedIndices.splice(idx2, 1);
          else pps.selectedIndices.push(cardIndex);
          return;
        }
      }
      if (G.cleanupState) {
        const pid2 = playerID !== void 0 && playerID !== null ? String(playerID) : String(G.cleanupState.currentPlayerIndex);
        const cps = G.cleanupState.playerStates[pid2];
        if (!cps || cps.confirmed) return INVALID_MOVE;
        if (G.version === "mecenat" && (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= G.players[pid2].hand.length)) {
          return INVALID_MOVE;
        }
        const idx2 = cps.selectedIndices.indexOf(cardIndex);
        if (idx2 >= 0) cps.selectedIndices.splice(idx2, 1);
        else cps.selectedIndices.push(cardIndex);
        return;
      }
      if (!G.discardState) return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      if (G.version === "mecenat" && (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= G.players[pid].hand.length)) {
        return INVALID_MOVE;
      }
      const state = G.discardState;
      const idx = state.selectedIndices.indexOf(cardIndex);
      if (idx >= 0) state.selectedIndices.splice(idx, 1);
      else state.selectedIndices.push(cardIndex);
    },
    // ============ カード捨て確定 ============
    confirmDiscard: ({ G, ctx, events, playerID }) => {
      if (G.phase === "payday" && G.paydayState) {
        const pid2 = playerID !== void 0 && playerID !== null ? String(playerID) : String(G.paydayState.currentPlayerIndex);
        const pps = G.paydayState.playerStates[pid2];
        if (pps?.step === "cleanup" && !pps.confirmed) {
          if (pps.selectedIndices.length !== pps.excessCount) return INVALID_MOVE;
          const p2 = G.players[pid2];
          const sorted2 = [...pps.selectedIndices].sort((a, b) => b - a);
          for (const i of sorted2) {
            discardCard(G, p2.hand[i]);
            p2.hand.splice(i, 1);
          }
          pushLog(G, `P${parseInt(pid2) + 1}\u304C\u7CBE\u7B97\u3067${pps.excessCount}\u679A\u3092\u6368\u3066\u305F (\u624B\u672D: ${p2.hand.length}\u679A)`);
          pps.selectedIndices = [];
          pps.excessCount = 0;
          pps.step = "done";
          pps.confirmed = true;
          continuePayday(G, ctx, events);
          return;
        }
      }
      if (G.phase === "cleanup" && G.cleanupState) {
        const pid2 = playerID !== void 0 && playerID !== null ? String(playerID) : String(G.cleanupState.currentPlayerIndex);
        const cps = G.cleanupState.playerStates[pid2];
        if (!cps || cps.confirmed) return INVALID_MOVE;
        if (cps.selectedIndices.length !== cps.excessCount) return INVALID_MOVE;
        const p2 = G.players[pid2];
        const sorted2 = [...cps.selectedIndices].sort((a, b) => b - a);
        for (const i of sorted2) {
          discardCard(G, p2.hand[i]);
          p2.hand.splice(i, 1);
        }
        pushLog(G, `P${parseInt(pid2) + 1}\u304C\u7CBE\u7B97\u3067${cps.excessCount}\u679A\u3092\u6368\u3066\u305F (\u624B\u672D: ${p2.hand.length}\u679A)`);
        cps.confirmed = true;
        continueCleanup(G, ctx, events);
        return;
      }
      if (!G.discardState) return INVALID_MOVE;
      const ds = G.discardState;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      const modernism = usesModernismPayment(G);
      if (G.version === "mecenat") {
        const seen = /* @__PURE__ */ new Set();
        for (const idx of ds.selectedIndices) {
          if (!Number.isInteger(idx) || idx < 0 || idx >= p.hand.length || seen.has(idx)) {
            return INVALID_MOVE;
          }
          seen.add(idx);
        }
      }
      const currentCount = discardPaymentValue(p.hand, ds.selectedIndices, modernism);
      if (modernism ? !isValidModernismPayment(p.hand, ds.selectedIndices, ds.count) : currentCount !== ds.count) return INVALID_MOVE;
      if (ds.excludeCardUid) {
        const exIdx = p.hand.findIndex((c) => c.uid === ds.excludeCardUid);
        if (ds.selectedIndices.includes(exIdx)) return INVALID_MOVE;
      }
      if (ds.excludeCardUids) {
        for (const exUid of ds.excludeCardUids) {
          const exIdx = p.hand.findIndex((c) => c.uid === exUid);
          if (exIdx < 0 || ds.selectedIndices.includes(exIdx)) return INVALID_MOVE;
        }
      }
      if (G.version === "mecenat" && ds.callbackAction === "dual_build_cost") {
        const bd = ds.callbackData;
        if (!bd.buildCardUid1 || !bd.buildCardUid2 || bd.buildCardUid1 === bd.buildCardUid2) {
          return INVALID_MOVE;
        }
        const i1 = p.hand.findIndex((c) => c.uid === bd.buildCardUid1);
        const i2 = p.hand.findIndex((c) => c.uid === bd.buildCardUid2);
        if (i1 < 0 || i2 < 0 || ds.selectedIndices.includes(i1) || ds.selectedIndices.includes(i2)) {
          return INVALID_MOVE;
        }
      }
      const sorted = [...ds.selectedIndices].sort((a, b) => b - a);
      for (const i of sorted) {
        const [card] = p.hand.splice(i, 1);
        discardCard(G, card);
      }
      const action = ds.callbackAction;
      const data = ds.callbackData;
      G.discardState = null;
      switch (action) {
        case "sell": {
          const amount = data.amount;
          G.household -= amount;
          p.money += amount;
          pushLog(G, `P${parseInt(pid) + 1}\u304C${ds.count}\u679A\u3092\u58F2\u5374 \u2192 $${amount}\u7372\u5F97 (\u6240\u6301\u91D1: $${p.money}, \u5BB6\u8A08: $${G.household})`);
          G.phase = "work";
          advanceTurnOrPhase(G, ctx, events);
          break;
        }
        case "draw": {
          const count = data.count;
          p.hand.push(...drawCards(G, count));
          pushLog(G, `P${parseInt(pid) + 1}\u304C${ds.count}\u679A\u3092\u6368\u3066\u3066${count}\u679A\u30C9\u30ED\u30FC (\u624B\u672D: ${p.hand.length}\u679A)`);
          G.phase = "work";
          advanceTurnOrPhase(G, ctx, events);
          break;
        }
        case "restaurant": {
          G.household -= 15;
          p.money += 15;
          pushLog(G, `P${parseInt(pid) + 1}\u304C1\u679A\u3092\u6368\u3066\u3066\u30EC\u30B9\u30C8\u30E9\u30F3\u3092\u5229\u7528 \u2192 $15\u7372\u5F97 (\u6240\u6301\u91D1: $${p.money}, \u5BB6\u8A08: $${G.household})`);
          G.phase = "work";
          advanceTurnOrPhase(G, ctx, events);
          break;
        }
        case "money_20": {
          p.money += 20;
          G.household -= 20;
          pushLog(G, `P${parseInt(pid) + 1}\u304C2\u679A\u3092\u6368\u3066\u3066\u5287\u5834\u3092\u5229\u7528 \u2192 $20\u7372\u5F97`);
          G.phase = "work";
          advanceTurnOrPhase(G, ctx, events);
          break;
        }
        case "mc_discard_money": {
          const amount = data.amount;
          const wpName = String(data.name || "\u5EFA\u7269");
          G.household -= amount;
          p.money += amount;
          pushLog(G, `P${parseInt(pid) + 1}\u304C${ds.count}\u679A\u3092\u6368\u3066\u3066${wpName}\u3092\u5229\u7528 \u2192 $${amount}\u7372\u5F97 (\u6240\u6301\u91D1: $${p.money}, \u5BB6\u8A08: $${G.household})`);
          G.phase = "work";
          advanceTurnOrPhase(G, ctx, events);
          break;
        }
        case "build_cost": {
          const bd = data;
          const cardIdx = p.hand.findIndex((c) => c.uid === bd.buildCardUid);
          if (cardIdx < 0) {
            G.phase = "work";
            advanceTurnOrPhase(G, ctx, events);
            break;
          }
          const card = p.hand.splice(cardIdx, 1)[0];
          buildCard(G, pid, card);
          const def = getCardDef(card.defId);
          let logMsg = `P${parseInt(pid) + 1}\u304C[${def.name}]\u3092\u5EFA\u8A2D`;
          const buildAction = G.buildState?.action;
          if (bd.drawAfterBuild > 0) {
            const drawn = drawCards(G, bd.drawAfterBuild);
            p.hand.push(...drawn);
            logMsg += ` & ${drawn.length}\u679A\u30C9\u30ED\u30FC`;
          }
          if (buildAction === "gl_colonist") {
            drawConsumables(G, pid, 1);
            logMsg += ` & \u6D88\u8CBB\u8CA11\u679A\u7372\u5F97`;
          } else if (buildAction === "gl_skyscraper") {
            if (p.hand.length === 0) {
              const drawn = drawCards(G, 2);
              p.hand.push(...drawn);
              logMsg += ` & (\u624B\u672D0\u679A\u30DC\u30FC\u30CA\u30B9)2\u679A\u30C9\u30ED\u30FC`;
            }
          } else if (buildAction === "mc_shrine_carpenter") {
            p.vpTokens += 1;
            logMsg += ` & \u52DD\u5229\u70B9\u30AB\u30FC\u30C91\u679A\u7372\u5F97`;
          }
          pushLog(G, logMsg);
          G.buildState = null;
          G.phase = "work";
          advanceTurnOrPhase(G, ctx, events);
          break;
        }
        case "dual_build_cost": {
          const bd = data;
          const isEarth = G.buildState?.action === "mc_earth_construction";
          const names = [];
          for (const uid2 of [bd.buildCardUid1, bd.buildCardUid2]) {
            const idx = p.hand.findIndex((c) => c.uid === uid2);
            if (idx >= 0) {
              const c = p.hand.splice(idx, 1)[0];
              buildCard(G, pid, c);
              names.push(getCardDef(c.defId).name);
            }
          }
          let extraLog = "";
          if (isEarth && p.hand.length === 0) {
            const drawn = drawCards(G, 3);
            p.hand.push(...drawn);
            extraLog = ` & (\u624B\u672D0\u679A\u30DC\u30FC\u30CA\u30B9)${drawn.length}\u679A\u30C9\u30ED\u30FC`;
          }
          const label = isEarth ? "\u5730\u7403\u5EFA\u8A2D" : "\u4E8C\u80E1\u5E02\u5EFA\u8A2D";
          pushLog(G, `P${parseInt(pid) + 1}\u304C[${label}]\u3067[${names.join("]\u3068[")}]\u3092\u5EFA\u8A2D${extraLog} (\u624B\u672D: ${p.hand.length}\u679A)`);
          G.dualConstructionState = null;
          G.buildState = null;
          G.phase = "work";
          advanceTurnOrPhase(G, ctx, events);
          break;
        }
      }
    },
    // ============ 建設カード選択 ============
    selectBuildCard: ({ G, ctx, events, playerID }, cardIndex) => {
      if (G.phase !== "build" || !G.buildState) return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= p.hand.length) return INVALID_MOVE;
      const card = p.hand[cardIndex];
      if (isConsumable(card)) return INVALID_MOVE;
      const def = getCardDef(card.defId);
      const bs = G.buildState;
      if (bs.action === "pioneer") {
        if (!def.tags.includes("farm")) return INVALID_MOVE;
        bs.selectedCardIndex = bs.selectedCardIndex === cardIndex ? null : cardIndex;
        return;
      }
      if (bs.action === "mc_architecture_firm" && !def.unsellable) {
        return INVALID_MOVE;
      }
      if (bs.action === "mc_prefab_builder" && def.vp > 10) {
        return INVALID_MOVE;
      }
      const actualCost = getConstructionCost(p, card.defId, bs.costReduction);
      if (bs.action === "gl_modernism_construction") {
        let totalValue = 0;
        for (const h of p.hand) {
          if (h.uid === card.uid) continue;
          totalValue += isConsumable(h) ? 2 : 1;
        }
        if (totalValue < actualCost) return INVALID_MOVE;
      } else {
        if (p.hand.length - 1 < actualCost) return INVALID_MOVE;
      }
      if (actualCost === 0) {
        p.hand.splice(cardIndex, 1);
        buildCard(G, pid, card);
        let logMsg = `P${parseInt(pid) + 1}\u304C[${def.name}]\u3092\u5EFA\u8A2D\uFF08\u30B3\u30B9\u30C80\uFF09`;
        if (bs.drawAfterBuild > 0) {
          const drawn = drawCards(G, bs.drawAfterBuild);
          p.hand.push(...drawn);
          logMsg += ` & ${drawn.length}\u679A\u30C9\u30ED\u30FC`;
        }
        if (bs.action === "gl_colonist") {
          drawConsumables(G, pid, 1);
          logMsg += ` & \u6D88\u8CBB\u8CA11\u679A\u7372\u5F97`;
        } else if (bs.action === "gl_skyscraper") {
          if (p.hand.length === 0) {
            const drawn = drawCards(G, 2);
            p.hand.push(...drawn);
            logMsg += ` & (\u624B\u672D0\u679A\u30DC\u30FC\u30CA\u30B9)2\u679A\u30C9\u30ED\u30FC`;
          }
        } else if (bs.action === "mc_shrine_carpenter") {
          p.vpTokens += 1;
          logMsg += ` & \u52DD\u5229\u70B9\u30AB\u30FC\u30C91\u679A\u7372\u5F97`;
        }
        pushLog(G, logMsg);
        G.buildState = null;
        G.phase = "work";
        advanceTurnOrPhase(G, ctx, events);
        return;
      }
      G.phase = "discard";
      const reason = bs.action === "gl_modernism_construction" ? `${def.name}\u306E\u5EFA\u8A2D\uFF08\u30E2\u30C0\u30CB\u30BA\u30E0\uFF1A\u6D88\u8CBB\u8CA1\u306F2\u30B3\u30B9\u30C8\u5206\uFF09` : `${def.name}\u306E\u5EFA\u8A2D\u30B3\u30B9\u30C8\uFF08${actualCost}\u679A\uFF09`;
      G.discardState = {
        count: actualCost,
        reason,
        selectedIndices: [],
        callbackAction: "build_cost",
        callbackData: { buildCardUid: card.uid, drawAfterBuild: bs.drawAfterBuild },
        excludeCardUid: card.uid
      };
    },
    confirmBuildSelection: ({ G, ctx, events, playerID }) => {
      if (G.phase !== "build" || !G.buildState) return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      const bs = G.buildState;
      if (bs.action !== "pioneer") return INVALID_MOVE;
      if (bs.selectedCardIndex === null || bs.selectedCardIndex === void 0) return INVALID_MOVE;
      const cardIndex = bs.selectedCardIndex;
      if (cardIndex < 0 || cardIndex >= p.hand.length) return INVALID_MOVE;
      const card = p.hand[cardIndex];
      if (isConsumable(card)) return INVALID_MOVE;
      const def = getCardDef(card.defId);
      if (!def.tags.includes("farm")) return INVALID_MOVE;
      p.hand.splice(cardIndex, 1);
      buildCard(G, pid, card);
      pushLog(G, `P${parseInt(pid) + 1}\u304C[\u958B\u62D3\u6C11]\u3067[${def.name}]\u3092\u7121\u6599\u5EFA\u8A2D`);
      G.buildState = null;
      G.phase = "work";
      advanceTurnOrPhase(G, ctx, events);
    },
    // ============ アクションキャンセル ============
    cancelAction: ({ G, ctx, events, playerID }) => {
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      if (G.version === "mecenat") {
        if (G.phase === "build" && G.buildState || G.phase === "discard" && G.discardState || G.phase === "dualConstruction" && G.dualConstructionState) {
          if (!restoreLastMecenatPlacement(G, pid)) return INVALID_MOVE;
          G.buildState = null;
          G.discardState = null;
          G.dualConstructionState = null;
          G.phase = "work";
          pushLog(G, `P${parseInt(pid) + 1}\u304C\u30A2\u30AF\u30B7\u30E7\u30F3\u3092\u30AD\u30E3\u30F3\u30BB\u30EB`);
          return;
        }
        return INVALID_MOVE;
      }
      if (G.phase === "build" && G.buildState) {
        const action = G.buildState.action;
        const buildingDefIds = ["construction_co", "pioneer", "general_contractor", "gl_colonist", "gl_skyscraper", "gl_modernism_construction", "gl_teleporter", ...MECENAT_BUILD_ACTIONS];
        if (buildingDefIds.includes(action)) {
          const slot = p.buildings.find((b) => b.card.defId === action && b.workerPlaced);
          if (slot) {
            slot.workerPlaced = false;
            const def = getCardDef(action);
            p.availableWorkers += def.workerReq || 1;
          } else {
            for (const wp of G.publicWorkplaces) {
              if (wp.fromBuildingDefId === action && wp.workers.includes(parseInt(pid))) {
                wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                p.availableWorkers++;
                break;
              }
            }
          }
        } else {
          for (const wp of G.publicWorkplaces) {
            if (wp.specialEffect === "build" && wp.workers.includes(parseInt(pid))) {
              wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
              p.availableWorkers++;
              break;
            }
          }
        }
        G.buildState = null;
        G.phase = "work";
        pushLog(G, `P${parseInt(pid) + 1}\u304C\u5EFA\u8A2D\u3092\u30AD\u30E3\u30F3\u30BB\u30EB`);
        return;
      }
      if (G.phase === "discard" && G.discardState) {
        const ds = G.discardState;
        if (ds.callbackAction === "sell") {
          for (const wp of G.publicWorkplaces) {
            const sellInfo = wp.specialEffect.match(/^sell_(\d+)_(\d+)$/);
            if (sellInfo && wp.workers.includes(parseInt(pid))) {
              wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
              p.availableWorkers++;
              break;
            }
          }
        } else if (ds.callbackAction === "draw") {
          const drawFactoryDefIds = ["factory", "auto_factory", "gl_steam_factory", "gl_locomotive_factory", ...MECENAT_DRAW_FACTORY_IDS];
          let found = false;
          for (const defId of drawFactoryDefIds) {
            const slot = p.buildings.find((b) => b.card.defId === defId && b.workerPlaced);
            if (slot) {
              slot.workerPlaced = false;
              p.availableWorkers++;
              found = true;
              break;
            }
          }
          if (!found) {
            for (const wp of G.publicWorkplaces) {
              if (wp.fromBuildingDefId && drawFactoryDefIds.includes(wp.fromBuildingDefId) && wp.workers.includes(parseInt(pid))) {
                wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                p.availableWorkers++;
                break;
              }
            }
          }
        } else if (ds.callbackAction === "restaurant") {
          const slot = p.buildings.find((b) => b.card.defId === "restaurant" && b.workerPlaced);
          if (slot) {
            slot.workerPlaced = false;
            p.availableWorkers++;
          } else {
            for (const wp of G.publicWorkplaces) {
              if (wp.fromBuildingDefId === "restaurant" && wp.workers.includes(parseInt(pid))) {
                wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                p.availableWorkers++;
                break;
              }
            }
          }
        } else if (ds.callbackAction === "money_20") {
          const slot = p.buildings.find((b) => b.card.defId === "gl_theater" && b.workerPlaced);
          if (slot) {
            slot.workerPlaced = false;
            p.availableWorkers++;
          } else {
            for (const wp of G.publicWorkplaces) {
              if (wp.fromBuildingDefId === "gl_theater" && wp.workers.includes(parseInt(pid))) {
                wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                p.availableWorkers++;
                break;
              }
            }
          }
        } else if (ds.callbackAction === "mc_discard_money") {
          const targetDefId = String(ds.callbackData.defId || "");
          const slot = p.buildings.find((b) => b.card.defId === targetDefId && b.workerPlaced);
          if (slot) {
            slot.workerPlaced = false;
            p.availableWorkers++;
          } else {
            for (const wp of G.publicWorkplaces) {
              if (wp.fromBuildingDefId === targetDefId && wp.workers.includes(parseInt(pid))) {
                wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                p.availableWorkers++;
                break;
              }
            }
          }
        } else if (ds.callbackAction === "build_cost") {
          const prevAction = G.buildState?.action;
          G.buildState = null;
          if (prevAction && MECENAT_BUILD_ACTIONS.includes(prevAction)) {
            const slot = p.buildings.find((b) => b.card.defId === prevAction && b.workerPlaced);
            if (slot) {
              slot.workerPlaced = false;
              p.availableWorkers++;
            } else {
              for (const wp of G.publicWorkplaces) {
                if (wp.fromBuildingDefId === prevAction && wp.workers.includes(parseInt(pid))) {
                  wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                  p.availableWorkers++;
                  break;
                }
              }
            }
          } else {
            for (const wp of G.publicWorkplaces) {
              if (wp.specialEffect === "build" && wp.workers.includes(parseInt(pid))) {
                wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                p.availableWorkers++;
                break;
              }
            }
            const allBuildDefIds = ["construction_co", "pioneer", "general_contractor", "gl_colonist", "gl_skyscraper", "gl_modernism_construction", "gl_teleporter"];
            let buildCostFound = false;
            for (const defId of allBuildDefIds) {
              const slot = p.buildings.find((b) => b.card.defId === defId && b.workerPlaced);
              if (slot) {
                slot.workerPlaced = false;
                p.availableWorkers++;
                buildCostFound = true;
                break;
              }
            }
            if (!buildCostFound) {
              for (const wp of G.publicWorkplaces) {
                if (wp.fromBuildingDefId && allBuildDefIds.includes(wp.fromBuildingDefId) && wp.workers.includes(parseInt(pid))) {
                  wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                  p.availableWorkers++;
                  break;
                }
              }
            }
          }
        } else if (ds.callbackAction === "dual_build_cost") {
          const targetDefId = G.buildState?.action === "mc_earth_construction" ? "mc_earth_construction" : "dual_construction";
          G.dualConstructionState = null;
          G.buildState = null;
          const slot = p.buildings.find((b) => b.card.defId === targetDefId && b.workerPlaced);
          if (slot) {
            slot.workerPlaced = false;
            p.availableWorkers++;
          } else {
            for (const wp of G.publicWorkplaces) {
              if (wp.fromBuildingDefId === targetDefId && wp.workers.includes(parseInt(pid))) {
                wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
                p.availableWorkers++;
                break;
              }
            }
          }
        }
        G.discardState = null;
        G.phase = "work";
        pushLog(G, `P${parseInt(pid) + 1}\u304C\u30A2\u30AF\u30B7\u30E7\u30F3\u3092\u30AD\u30E3\u30F3\u30BB\u30EB`);
        return;
      }
      if (G.phase === "designOffice" && G.designOfficeState) {
        const buildings = G.designOfficeState.revealedCards.filter((card) => !isConsumable(card));
        G.deck.push(...buildings.reverse());
        G.designOfficeState = null;
        const slot = p.buildings.find((b) => b.card.defId === "design_office" && b.workerPlaced);
        if (slot) {
          slot.workerPlaced = false;
          p.availableWorkers++;
        } else {
          for (const wp of G.publicWorkplaces) {
            if (wp.fromBuildingDefId === "design_office" && wp.workers.includes(parseInt(pid))) {
              wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
              p.availableWorkers++;
              break;
            }
          }
        }
        G.phase = "work";
        pushLog(G, `P${parseInt(pid) + 1}\u304C[\u8A2D\u8A08\u4E8B\u52D9\u6240]\u3092\u30AD\u30E3\u30F3\u30BB\u30EB`);
        return;
      }
      if (G.phase === "dualConstruction" && G.dualConstructionState) {
        const isEarth = G.buildState?.action === "mc_earth_construction";
        const targetDefId = isEarth ? "mc_earth_construction" : "dual_construction";
        G.dualConstructionState = null;
        if (isEarth) G.buildState = null;
        const slot = p.buildings.find((b) => b.card.defId === targetDefId && b.workerPlaced);
        if (slot) {
          slot.workerPlaced = false;
          p.availableWorkers++;
        } else {
          for (const wp of G.publicWorkplaces) {
            if (wp.fromBuildingDefId === targetDefId && wp.workers.includes(parseInt(pid))) {
              wp.workers = wp.workers.filter((w) => w !== parseInt(pid));
              p.availableWorkers++;
              break;
            }
          }
        }
        G.phase = "work";
        pushLog(G, `P${parseInt(pid) + 1}\u304C[${isEarth ? "\u5730\u7403\u5EFA\u8A2D" : "\u4E8C\u80E1\u5E02\u5EFA\u8A2D"}]\u3092\u30AD\u30E3\u30F3\u30BB\u30EB`);
        return;
      }
    },
    // ============ 設計事務所: カード選択 ============
    selectDesignOfficeCard: ({ G, ctx, events, playerID }, cardIndex) => {
      if (G.phase !== "designOffice" || !G.designOfficeState) return INVALID_MOVE;
      const dos = G.designOfficeState;
      if (cardIndex < 0 || cardIndex >= dos.revealedCards.length) return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      const chosen = dos.revealedCards[cardIndex];
      p.hand.push(chosen);
      for (let i = 0; i < dos.revealedCards.length; i++) {
        if (i !== cardIndex) discardCard(G, dos.revealedCards[i]);
      }
      pushLog(G, `P${parseInt(pid) + 1}\u304C[\u8A2D\u8A08\u4E8B\u52D9\u6240]\u3067[${isConsumable(chosen) ? "\u6D88\u8CBB\u8CA1" : getCardDef(chosen.defId).name}]\u3092\u9078\u629E`);
      G.designOfficeState = null;
      G.phase = "work";
      advanceTurnOrPhase(G, ctx, events);
    },
    // ============ 二胡市建設: カード選択トグル ============
    toggleDualCard: ({ G, ctx, playerID }, cardIndex) => {
      if (G.phase !== "dualConstruction" || !G.dualConstructionState) return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= p.hand.length) return INVALID_MOVE;
      const card = p.hand[cardIndex];
      if (isConsumable(card)) return INVALID_MOVE;
      const ds = G.dualConstructionState;
      const idx = ds.selectedCardIndices.indexOf(cardIndex);
      if (idx >= 0) {
        ds.selectedCardIndices.splice(idx, 1);
        return;
      }
      if (ds.selectedCardIndices.length >= 2) return INVALID_MOVE;
      const isEarth = G.buildState?.action === "mc_earth_construction";
      if (!isEarth && ds.selectedCardIndices.length === 1) {
        const firstCard = p.hand[ds.selectedCardIndices[0]];
        const firstDef = getCardDef(firstCard.defId);
        const thisDef = getCardDef(card.defId);
        if (firstDef.cost !== thisDef.cost) return INVALID_MOVE;
      }
      ds.selectedCardIndices.push(cardIndex);
    },
    // ============ 二胡市建設 / 地球建設: 確定 ============
    confirmDualConstruction: ({ G, ctx, events, playerID }) => {
      if (G.phase !== "dualConstruction" || !G.dualConstructionState) return INVALID_MOVE;
      const pid = getAuthorizedSequentialPlayerId(ctx, playerID);
      if (!pid) return INVALID_MOVE;
      const p = G.players[pid];
      const ds = G.dualConstructionState;
      if (ds.selectedCardIndices.length !== 2) return INVALID_MOVE;
      const isEarth = G.buildState?.action === "mc_earth_construction";
      const [idx1, idx2] = ds.selectedCardIndices;
      if (!Number.isInteger(idx1) || !Number.isInteger(idx2) || idx1 === idx2 || idx1 < 0 || idx1 >= p.hand.length || idx2 < 0 || idx2 >= p.hand.length) {
        return INVALID_MOVE;
      }
      const card1 = p.hand[idx1];
      const card2 = p.hand[idx2];
      if (!card1 || !card2 || isConsumable(card1) || isConsumable(card2) || card1.uid === card2.uid) {
        return INVALID_MOVE;
      }
      const def1 = getCardDef(card1.defId);
      const def2 = getCardDef(card2.defId);
      if (!isEarth && def1.cost !== def2.cost) return INVALID_MOVE;
      const cost = isEarth ? getMecenatEarthConstructionTotalCost(p, ds.selectedCardIndices[0], ds.selectedCardIndices[1]) : Math.min(def1.cost, def2.cost);
      const remaining = p.hand.length - 2;
      if (remaining < cost) return INVALID_MOVE;
      if (cost === 0) {
        const sorted = [...ds.selectedCardIndices].sort((a, b) => b - a);
        const names = [];
        for (const ci of sorted) {
          const c = p.hand.splice(ci, 1)[0];
          buildCard(G, pid, c);
          names.push(getCardDef(c.defId).name);
        }
        let extraLog = "";
        if (isEarth && p.hand.length === 0) {
          const drawn = drawCards(G, 3);
          p.hand.push(...drawn);
          extraLog = ` & (\u624B\u672D0\u679A\u30DC\u30FC\u30CA\u30B9)${drawn.length}\u679A\u30C9\u30ED\u30FC`;
        }
        pushLog(G, `P${parseInt(pid) + 1}\u304C[${isEarth ? "\u5730\u7403\u5EFA\u8A2D" : "\u4E8C\u80E1\u5E02\u5EFA\u8A2D"}]\u3067[${names.join("]\u3068[")}]\u3092\u5EFA\u8A2D\uFF08\u30B3\u30B9\u30C80\uFF09${extraLog}`);
        G.dualConstructionState = null;
        if (isEarth) G.buildState = null;
        G.phase = "work";
        advanceTurnOrPhase(G, ctx, events);
        return;
      }
      G.phase = "discard";
      G.discardState = {
        count: cost,
        reason: isEarth ? `\u5730\u7403\u5EFA\u8A2D\u30B3\u30B9\u30C8\uFF08${cost}\u679A\uFF09` : `\u4E8C\u80E1\u5E02\u5EFA\u8A2D\u30B3\u30B9\u30C8\uFF08${cost}\u679A\uFF09`,
        selectedIndices: [],
        callbackAction: "dual_build_cost",
        callbackData: { buildCardUid1: card1.uid, buildCardUid2: card2.uid },
        excludeCardUid: card1.uid,
        ...isEarth ? { excludeCardUids: [card1.uid, card2.uid] } : {}
      };
    },
    // ============ 給料日: 建物売却トグル ============
    togglePaydaySell: ({ G, playerID }, buildingIndex) => {
      if (G.phase !== "payday" || !G.paydayState) return INVALID_MOVE;
      const ps = G.paydayState;
      const pid = playerID !== void 0 && playerID !== null ? String(playerID) : String(ps.currentPlayerIndex);
      const pps = ps.playerStates[pid];
      if (!pps || pps.confirmed || pps.step !== "payday" || !pps.needsSelling) return INVALID_MOVE;
      const p = G.players[pid];
      if (buildingIndex < 0 || buildingIndex >= p.buildings.length) return INVALID_MOVE;
      const def = getCardDef(p.buildings[buildingIndex].card.defId);
      if (def.unsellable) return INVALID_MOVE;
      const idx = pps.selectedBuildingIndices.indexOf(buildingIndex);
      if (idx >= 0) {
        pps.selectedBuildingIndices.splice(idx, 1);
      } else {
        const currentSellTotal = pps.selectedBuildingIndices.reduce(
          (sum, bi) => sum + getCardDef(p.buildings[bi].card.defId).vp,
          0
        );
        if (p.money + currentSellTotal >= pps.totalWage) return INVALID_MOVE;
        pps.selectedBuildingIndices.push(buildingIndex);
      }
    },
    // ============ 給料日: 売却確定 ============
    confirmPaydaySell: ({ G, ctx, events, playerID }) => {
      if (G.phase !== "payday" || !G.paydayState) return INVALID_MOVE;
      const ps = G.paydayState;
      const pid = playerID !== void 0 && playerID !== null ? String(playerID) : String(ps.currentPlayerIndex);
      const pps = ps.playerStates[pid];
      if (!pps || pps.confirmed || pps.step !== "payday") return INVALID_MOVE;
      const p = G.players[pid];
      const { canConfirm } = getPaydaySale(p, pps);
      if (!canConfirm) return INVALID_MOVE;
      const sorted = [...pps.selectedBuildingIndices].sort((a, b) => b - a);
      for (const bi of sorted) {
        const slot = p.buildings[bi];
        const def = getCardDef(slot.card.defId);
        p.money += def.vp;
        G.publicWorkplaces.push({
          id: `sold_${slot.card.uid}`,
          name: def.name,
          effectText: def.effectText,
          multipleAllowed: false,
          workers: [],
          specialEffect: "",
          addedAtRound: G.round,
          fromBuilding: true,
          fromBuildingDefId: def.id
        });
        pushLog(G, `P${parseInt(pid) + 1}\u304C\u7D66\u6599\u65E5\u306B[${def.name}]\u3092\u58F2\u5374\uFF08$${def.vp}\uFF09`);
        p.buildings.splice(bi, 1);
      }
      if (p.money >= pps.totalWage) {
        p.money -= pps.totalWage;
        G.household += pps.totalWage;
        pushLog(G, `P${parseInt(pid) + 1}: \u8CC3\u91D1$${pps.totalWage}\u3092\u652F\u6255\u3044\uFF08\u6B8B\u91D1$${p.money}\uFF09`);
      } else {
        const paid = p.money;
        G.household += paid;
        p.money = 0;
        const debt = pps.totalWage - paid;
        p.unpaidDebts += debt;
        pushLog(G, `P${parseInt(pid) + 1}: \u8CC3\u91D1$${pps.totalWage}\u4E0D\u8DB3\uFF08$${paid}\u306E\u307F\u652F\u6255\uFF09\u3001$${debt}\u304C\u672A\u6255\u3044`);
      }
      advancePaydayPlayerStep(G, pid, pps);
      continuePayday(G, ctx, events);
      return;
    },
    // ============ 給料日: 売却なしで確定 ============
    confirmPayday: ({ G, ctx, events, playerID }) => {
      if (G.phase !== "payday" || !G.paydayState) return INVALID_MOVE;
      const pid = playerID !== void 0 && playerID !== null ? String(playerID) : String(G.paydayState.currentPlayerIndex);
      const pps = G.paydayState.playerStates[pid];
      if (!pps || pps.confirmed || pps.step !== "payday" || pps.needsSelling) return INVALID_MOVE;
      resolvePaydayPayment(G, pid, pps);
      advancePaydayPlayerStep(G, pid, pps);
      continuePayday(G, ctx, events);
    },
    // ============ 農村: 選択 ============
    selectVillageOption: ({ G, ctx, events }, option) => {
      if (G.phase !== "choice_village") return INVALID_MOVE;
      const pid = ctx.currentPlayer;
      const p = G.players[pid];
      if (option === "draw_consumable") {
        drawConsumables(G, pid, 2);
        pushLog(G, `P${parseInt(pid) + 1}\u304C[\u8FB2\u6751]\u3067\u6D88\u8CBB\u8CA12\u679A\u3092\u7372\u5F97`);
        G.phase = "work";
        advanceTurnOrPhase(G, ctx, events);
      } else if (option === "draw_building") {
        const consumables = p.hand.filter((c) => isConsumable(c));
        if (consumables.length < 2) return INVALID_MOVE;
        let discarded = 0;
        for (let i = p.hand.length - 1; i >= 0 && discarded < 2; i--) {
          if (isConsumable(p.hand[i])) {
            p.hand.splice(i, 1);
            discarded++;
          }
        }
        const drawn = drawCards(G, 3);
        p.hand.push(...drawn);
        pushLog(G, `P${parseInt(pid) + 1}\u304C[\u8FB2\u6751]\u3067\u6D88\u8CBB\u8CA12\u679A\u3092\u6368\u3066\u3066\u5EFA\u7269\u30AB\u30FC\u30C9${drawn.length}\u679A\u3092\u7372\u5F97`);
        G.phase = "work";
        advanceTurnOrPhase(G, ctx, events);
      }
    }
  },
  // オンラインプレイ用: 他プレイヤーの手札を隠蔽
  playerView: ({ G, ctx, playerID }) => {
    if (!playerID) return G;
    const filtered = JSON.parse(JSON.stringify(G));
    for (const pid of Object.keys(filtered.players)) {
      if (pid !== playerID) {
        filtered.players[pid].hand = filtered.players[pid].hand.map((c) => ({
          uid: c.uid,
          defId: c.defId === CONSUMABLE_DEF_ID ? CONSUMABLE_DEF_ID : "HIDDEN"
        }));
      }
    }
    filtered.deck = filtered.deck.map(() => ({ uid: "x", defId: "HIDDEN" }));
    delete filtered.dealRuntime;
    if (String(playerID) !== String(ctx.currentPlayer)) {
      filtered.discardState = null;
      filtered.buildState = null;
      filtered.designOfficeState = null;
      filtered.dualConstructionState = null;
    }
    if (filtered.paydayState) {
      for (const pid of Object.keys(filtered.paydayState.playerStates)) {
        if (pid === playerID) continue;
        const pps = filtered.paydayState.playerStates[pid];
        filtered.paydayState.playerStates[pid] = {
          step: pps.step,
          totalWage: 0,
          needsSelling: false,
          selectedBuildingIndices: [],
          excessCount: 0,
          selectedIndices: [],
          confirmed: pps.confirmed
        };
      }
    }
    if (filtered.cleanupState) {
      for (const pid of Object.keys(filtered.cleanupState.playerStates)) {
        if (pid === playerID) continue;
        const cps = filtered.cleanupState.playerStates[pid];
        filtered.cleanupState.playerStates[pid] = {
          excessCount: 0,
          selectedIndices: [],
          confirmed: cps.confirmed
        };
      }
    }
    return filtered;
  }
};
function applyPublicWPEffect(G, ctx, events, wp, pid) {
  const p = G.players[pid];
  const sellInfo = parseSellEffect(wp.specialEffect);
  if (sellInfo) {
    G.phase = "discard";
    G.discardState = {
      count: sellInfo.count,
      reason: `${wp.name}\uFF08${sellInfo.count}\u679A\u6368\u3066\u2192$${sellInfo.amount}\uFF09`,
      selectedIndices: [],
      callbackAction: "sell",
      callbackData: { amount: sellInfo.amount }
    };
    return;
  }
  switch (wp.specialEffect) {
    case "draw1":
      p.hand.push(...drawCards(G, 1));
      break;
    case "ruins":
      p.vpTokens++;
      drawConsumables(G, pid, 1);
      break;
    case "start_player_draw":
      p.hand.push(...drawCards(G, 1));
      G.startPlayer = parseInt(pid);
      break;
    case "hire_worker":
      if (humanWorkerCount(p) < p.maxWorkers) p.workers++;
      break;
    case "hire_immediate":
      if (humanWorkerCount(p) < p.maxWorkers) {
        p.workers++;
        p.availableWorkers++;
      }
      break;
    case "expand4":
      p.workers = 4 + p.robotWorkers;
      break;
    case "expand5":
      p.workers = 5 + p.robotWorkers;
      break;
    case "build":
      G.phase = "build";
      G.buildState = { costReduction: 0, drawAfterBuild: 0, action: "build", selectedCardIndex: null };
      return;
  }
  if (wp.fromBuildingDefId) {
    return applyBuildingEffect(G, ctx, events, pid, wp.fromBuildingDefId);
  }
  advanceTurnOrPhase(G, ctx, events);
}
function applyBuildingEffect(G, ctx, events, pid, defId) {
  if (isMecenatCard(defId)) {
    const done = applyMecenatBuildingEffect(G, pid, defId, { drawCards, drawConsumables, pushLog });
    if (done) {
      advanceTurnOrPhase(G, ctx, events);
    }
    return;
  }
  const p = G.players[pid];
  switch (defId) {
    case "design_office": {
      const revealed = drawCards(G, 5);
      if (revealed.length === 0) {
        advanceTurnOrPhase(G, ctx, events);
        return;
      }
      G.phase = "designOffice";
      G.designOfficeState = { revealedCards: revealed };
      return;
    }
    case "farm":
    case "slash_burn":
    case "coffee_shop":
    case "orchard":
    case "large_farm":
    case "steel_mill":
    case "chemical_plant":
    case "mansion":
    // Glory Simple Effects
    case "gl_studio":
    case "gl_game_cafe":
    case "gl_poultry_farm":
    case "gl_cotton_farm":
    case "gl_coal_mine":
    case "gl_refinery":
    case "gl_greenhouse":
    case "gl_museum":
    case "gl_monument":
      applySimpleBuildingEffect(G, pid, defId);
      advanceTurnOrPhase(G, ctx, events);
      return;
    case "factory":
      G.phase = "discard";
      G.discardState = {
        count: 2,
        reason: "\u5DE5\u5834\uFF082\u679A\u6368\u3066\u21924\u679A\u5F15\u304F\uFF09",
        selectedIndices: [],
        callbackAction: "draw",
        callbackData: { count: 4 }
      };
      return;
    case "auto_factory":
      G.phase = "discard";
      G.discardState = {
        count: 3,
        reason: "\u81EA\u52D5\u8ECA\u5DE5\u5834\uFF083\u679A\u6368\u3066\u21927\u679A\u5F15\u304F\uFF09",
        selectedIndices: [],
        callbackAction: "draw",
        callbackData: { count: 7 }
      };
      return;
    case "restaurant":
      G.phase = "discard";
      G.discardState = {
        count: 1,
        reason: "\u30EC\u30B9\u30C8\u30E9\u30F3\uFF081\u679A\u6368\u3066\u2192\u5BB6\u8A08$15\uFF09",
        selectedIndices: [],
        callbackAction: "restaurant",
        callbackData: {}
      };
      return;
    case "construction_co":
      G.phase = "build";
      G.buildState = { costReduction: 1, drawAfterBuild: 0, action: "construction_co", selectedCardIndex: null };
      return;
    case "pioneer":
      G.phase = "build";
      G.buildState = { costReduction: 99, drawAfterBuild: 0, action: "pioneer", selectedCardIndex: null };
      return;
    case "general_contractor":
      G.phase = "build";
      G.buildState = { costReduction: 0, drawAfterBuild: 2, action: "general_contractor", selectedCardIndex: null };
      return;
    // Glory Complex Effects
    case "gl_village":
      G.phase = "choice_village";
      pushLog(G, `P${parseInt(pid) + 1}\u304C[\u8FB2\u6751]\u306E\u52B9\u679C\u3092\u9078\u629E\u4E2D...`);
      return;
    case "gl_colonist":
      G.phase = "build";
      G.buildState = { costReduction: 0, drawAfterBuild: 0, action: "gl_colonist", selectedCardIndex: null };
      return;
    case "gl_skyscraper":
      G.phase = "build";
      G.buildState = { costReduction: 0, drawAfterBuild: 0, action: "gl_skyscraper", selectedCardIndex: null };
      return;
    case "gl_modernism_construction":
      G.phase = "build";
      G.buildState = { costReduction: 0, drawAfterBuild: 0, action: "gl_modernism_construction", selectedCardIndex: null };
      return;
    case "gl_teleporter":
      G.phase = "build";
      G.buildState = { costReduction: 99, drawAfterBuild: 0, action: "gl_teleporter", selectedCardIndex: null };
      return;
    case "gl_steam_factory":
      G.phase = "discard";
      G.discardState = {
        count: 2,
        reason: "\u84B8\u6C17\u5DE5\u5834\uFF082\u679A\u6368\u3066\u21924\u679A\u5F15\u304F\uFF09",
        selectedIndices: [],
        callbackAction: "draw",
        callbackData: { count: 4 }
      };
      return;
    case "gl_locomotive_factory":
      G.phase = "discard";
      G.discardState = {
        count: 3,
        reason: "\u6A5F\u95A2\u8ECA\u5DE5\u5834\uFF083\u679A\u6368\u3066\u21927\u679A\u5F15\u304F\uFF09",
        selectedIndices: [],
        callbackAction: "draw",
        callbackData: { count: 7 }
      };
      return;
    case "gl_theater":
      G.phase = "discard";
      G.discardState = {
        count: 2,
        reason: "\u5287\u5834\uFF082\u679A\u6368\u3066\u2192$20\uFF09",
        selectedIndices: [],
        callbackAction: "money_20",
        callbackData: {}
      };
      return;
    case "dual_construction":
      G.phase = "dualConstruction";
      G.dualConstructionState = { selectedCardIndices: [] };
      return;
    default:
      advanceTurnOrPhase(G, ctx, events);
  }
}
function takeMechanicalDoll(G, pid, slot) {
  const p = G.players[pid];
  slot.dollTaken = true;
  p.workers++;
  p.robotWorkers++;
  p.availableWorkers++;
  pushLog(G, `P${parseInt(pid) + 1}\u306F\u6A5F\u68B0\u4EBA\u5F62\u3092\u7372\u5F97`);
}
function buildCard(G, pid, card) {
  const p = G.players[pid];
  const slot = { card, workerPlaced: false };
  p.buildings.push(slot);
  const { defId } = card;
  if (defId === "warehouse") p.maxHandSize += 4;
  if (defId === "company_housing") p.maxWorkers++;
  if (defId === "gl_automaton") takeMechanicalDoll(G, pid, slot);
  if (defId === "gl_relic") {
    p.vpTokens += 2;
    pushLog(G, `P${parseInt(pid) + 1}\u306F\u907A\u7269\u3092\u5EFA\u8A2D\u3057\u3066VP\u30C8\u30FC\u30AF\u30F32\u679A\u3092\u7372\u5F97`);
  }
}

// mecenat/web/bots.ts
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function parseSellEffect2(se) {
  const m = se.match(/^sell_(\d+)_(\d+)$/);
  if (!m) return null;
  return { count: parseInt(m[1]), amount: parseInt(m[2]) };
}
function getPhase(round) {
  if (round <= 3) return "early";
  if (round <= 6) return "mid";
  return "late";
}
var SELL_DANGER = {
  // 禁止級: 公共化すると全員が超有利
  restaurant: 12,
  // $15を全員が取れる → 壊滅的
  construction_co: 10,
  // 建設コスト-1 → 他社建設加速
  general_contractor: 10,
  // 建設+ドロー → 最強級
  dual_construction: 9,
  // 2軒同時 → ゲーム崩壊レベル
  pioneer: 8,
  // 無料農園建設 → 高い
  // 注意: 公共化するとやや有利
  coffee_shop: 5,
  // $5は比較的軽い
  steel_mill: 4,
  // ドロー系は一長一短
  chemical_plant: 4,
  auto_factory: 4,
  // 低リスク: 公共化しても影響小
  factory: 2,
  design_office: 2,
  large_farm: 2,
  orchard: 2,
  farm: 1,
  slash_burn: 0,
  // 使い捨てなので関係なし
  // Mecenat
  mc_amusement_park: 12,
  mc_brewery: 11,
  mc_earth_construction: 10,
  mc_tourist_ranch: 9,
  mc_vegetable_garden: 8,
  mc_research_lab: 8,
  mc_architecture_firm: 7,
  mc_prefab_builder: 6,
  mc_shrine_carpenter: 6,
  mc_food_factory: 5,
  mc_shipyard: 5,
  mc_industrial_park: 5,
  mc_petrochemical_complex: 6,
  mc_fish_farm: 4,
  mc_lottery: 4,
  mc_cafeteria: 3,
  mc_ironworks: 3,
  mc_potato_field: 2
};
function getCardCategory(defId) {
  switch (defId) {
    case "factory":
    case "auto_factory":
    case "steel_mill":
    case "chemical_plant":
    case "design_office":
    // Glory Draw
    case "gl_steam_factory":
    case "gl_locomotive_factory":
    case "gl_poultry_farm":
    case "gl_cotton_farm":
    case "gl_coal_mine":
    case "gl_refinery":
    case "gl_greenhouse":
    case "gl_studio":
    // Studio draws + VP
    // Mecenat Draw
    case "mc_ironworks":
    case "mc_food_factory":
    case "mc_research_lab":
    case "mc_shipyard":
    case "mc_industrial_park":
    case "mc_petrochemical_complex":
      return "draw";
    case "farm":
    case "slash_burn":
    case "orchard":
    case "large_farm":
    // Glory Production
    case "gl_village":
    // Draws cons
    // Mecenat Production
    case "mc_potato_field":
    case "mc_vegetable_garden":
    case "mc_fish_farm":
    case "mc_brewery":
      return "production";
    case "coffee_shop":
    case "restaurant":
    // Glory Income
    case "gl_game_cafe":
    case "gl_museum":
    case "gl_theater":
    // Mecenat Income
    case "mc_cafeteria":
    case "mc_lottery":
    case "mc_tourist_ranch":
    case "mc_amusement_park":
      return "income";
    case "construction_co":
    case "general_contractor":
    case "pioneer":
    case "dual_construction":
    // Glory Construction
    case "gl_colonist":
    case "gl_skyscraper":
    case "gl_modernism_construction":
    case "gl_teleporter":
    // Mecenat Construction
    case "mc_shrine_carpenter":
    case "mc_architecture_firm":
    case "mc_prefab_builder":
    case "mc_earth_construction":
      return "construction";
    case "real_estate":
    case "agri_coop":
    case "labor_union":
    case "headquarters":
    case "railroad":
    // Glory Bonus
    case "gl_consumers_coop":
    case "gl_guild_hall":
    case "gl_ivory_tower":
    case "gl_revolution_square":
    case "gl_harvest_festival":
    case "gl_tech_exhibition":
    case "gl_temple_of_purification":
    // Mecenat Bonus
    case "mc_cemetery":
    case "mc_accounting_office":
    case "mc_train_station":
    case "mc_botanical_garden":
    case "mc_export_port":
    case "mc_investment_bank":
      return "bonus";
    case "warehouse":
    case "company_housing":
    case "law_office":
    // Glory Utility
    case "gl_automaton":
    // Robot worker!
    case "gl_relic":
    // VP tokens
    // Mecenat Utility
    case "mc_old_town":
      return "utility";
    case "mansion":
    case "mc_museum":
    case "mc_cathedral":
      return "pure_vp";
    default:
      return "draw";
  }
}
function estimateBonusGainIfBuilt(G, pid, defId) {
  const p = G.players[pid];
  const has = (id) => p.buildings.some((b) => b.card.defId === id);
  const def = getCardDef(defId);
  let gain = 0;
  if (has("real_estate")) gain += 3;
  if (has("headquarters") && def.unsellable) gain += 6;
  if (has("railroad") && def.tags.includes("factory")) gain += 8;
  if (defId === "real_estate") {
    gain += (p.buildings.length + 1) * 3;
  }
  if (defId === "headquarters") {
    gain += p.buildings.filter((b) => getCardDef(b.card.defId).unsellable).length * 6;
    if (def.unsellable) gain += 6;
  }
  if (defId === "railroad") {
    gain += p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).length * 8;
    if (def.tags.includes("factory")) gain += 8;
  }
  if (defId === "labor_union") {
    gain += p.workers * 6;
  }
  if (defId === "agri_coop") {
    const consumables = p.hand.filter((c) => isConsumable(c)).length;
    gain += consumables * 3;
  }
  if (defId === "gl_consumers_coop") {
    const agriValue = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("farm")).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
    if (agriValue + def.vp >= 20) gain += 18;
  }
  if (defId === "gl_guild_hall") {
    const hasFarm = p.buildings.some((b) => getCardDef(b.card.defId).tags.includes("farm")) || def.tags.includes("farm");
    const hasFactory = p.buildings.some((b) => getCardDef(b.card.defId).tags.includes("factory")) || def.tags.includes("factory");
    if (hasFarm && hasFactory) gain += 20;
  }
  if (defId === "gl_ivory_tower" && p.vpTokens >= 7) gain += 22;
  if (defId === "gl_revolution_square" && p.workers - p.robotWorkers >= 5) gain += 18;
  if (G.version === "mecenat") {
    const tokenVP = Math.floor(p.vpTokens / 3) * 10 + p.vpTokens % 3;
    if (defId === "mc_accounting_office") gain += tokenVP;
    if (defId === "mc_train_station" && p.buildings.length + 1 >= 6) gain += 18;
    if (defId === "mc_botanical_garden" && p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("farm")).length >= 3) gain += 22;
    if (defId === "mc_export_port" && p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).length >= 2) gain += 24;
    if (defId === "mc_investment_bank" && p.buildings.filter((b) => getCardDef(b.card.defId).unsellable).length + 1 >= 4) gain += 30;
  }
  if (defId === "gl_harvest_festival" && p.hand.filter((c) => isConsumable(c)).length >= 4) gain += 26;
  if (defId === "gl_tech_exhibition") {
    const factoryValue = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
    if (factoryValue + def.vp >= 30) gain += 24;
  }
  if (has("gl_consumers_coop") && def.tags.includes("farm")) {
    const agriValueBefore = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("farm")).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
    if (agriValueBefore < 20 && agriValueBefore + def.vp >= 20) gain += 18;
  }
  if (has("gl_tech_exhibition") && def.tags.includes("factory")) {
    const factValueBefore = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
    if (factValueBefore < 30 && factValueBefore + def.vp >= 30) gain += 24;
  }
  return gain;
}
function shouldBicycleOperate(G, pid) {
  const p = G.players[pid];
  const phase = getPhase(G.round);
  const wage = getWagePerWorker(G.round);
  const totalWage = wage * humanWorkerCount(p);
  if (p.money < totalWage * 2) return true;
  if (phase === "early" && p.money < totalWage * 3) return true;
  return false;
}
function estimateUsageValue(G, pid, defId) {
  const p = G.players[pid];
  const remainingRounds = 9 - G.round;
  if (false) {
    if (0 < 0) {
      const scored = p.hand.map((card, i) => ({ index: i, value: evaluateCardRetainValue(card, G, pid) })).filter(() => true).sort((a, b) => a.value - b.value);
      if (scored.length > 0) {
        return 0;
      }
    }
    if (true) {
      return 0;
    }
    return 0;
  }
  const usableRounds = Math.max(0, remainingRounds - 1);
  const timesUsable = Math.min(usableRounds, 3);
  const bestSellAmount = G.publicWorkplaces.reduce((best, wp) => {
    const si = parseSellEffect2(wp.specialEffect);
    if (si && G.household >= si.amount) return Math.max(best, si.amount);
    return best;
  }, 0);
  switch (defId) {
    // 生産系: 消費財を生産 → 売却で現金化
    case "farm":
      return timesUsable * (bestSellAmount > 0 ? 8 : 2);
    case "large_farm":
      return timesUsable * (bestSellAmount > 0 ? 12 : 3);
    case "orchard":
      return timesUsable * (bestSellAmount > 0 ? 10 : 3);
    case "slash_burn":
      return bestSellAmount > 0 ? 20 : 5;
    // ドロー系: 手札を増やす → 建設・売却の燃料
    case "steel_mill":
      return timesUsable * 15;
    // 3ドロー = 極めて強力
    case "chemical_plant":
      return timesUsable * 12;
    case "factory":
      return timesUsable * 10;
    // 実質+2ドロー
    case "auto_factory":
      return timesUsable * 18;
    // 実質+4ドロー
    case "design_office":
      return timesUsable * 5;
    // 金策系: 直接現金を生む
    case "coffee_shop":
      return timesUsable * 5;
    // $5/回
    case "restaurant":
      return timesUsable * 15;
    // $15/回（最強）
    // 建設系: 他の建物を建てる効率UP
    case "construction_co":
      return timesUsable * 8;
    case "general_contractor":
      return timesUsable * 7;
    case "dual_construction":
      return timesUsable * 12;
    case "pioneer":
      return timesUsable * 6;
    // ユーティリティ: 間接的な価値
    case "warehouse":
      return timesUsable * 3;
    case "company_housing":
      return usableRounds > 2 ? 10 : 2;
    case "law_office":
      return p.unpaidDebts > 0 ? p.unpaidDebts * 3 : 5;
    // 純VP/ボーナス: 使用価値はないが保持価値はVPそのもの
    // Glory
    case "gl_steam_factory":
      return timesUsable * 12;
    // discard 2 -> draw 4
    case "gl_locomotive_factory":
      return timesUsable * 16;
    // discard 3 -> draw 7
    case "gl_poultry_farm":
      return timesUsable * 8;
    // draw 2 or 3
    case "gl_cotton_farm":
      return timesUsable * 14;
    // draw 5 cons (strong)
    case "gl_coal_mine":
      return timesUsable * 18;
    // draw 5 cards (strong)
    case "gl_refinery":
      return timesUsable * 12;
    // draw 3
    case "gl_greenhouse":
      return timesUsable * 10;
    // draw 4 cons
    case "gl_village":
      return timesUsable * 5;
    // draw 2 cons
    case "gl_game_cafe":
      return timesUsable * 7;
    // $5 or $10
    case "gl_museum":
      return timesUsable * 10;
    // $7 or $14
    case "gl_theater":
      return timesUsable * 20;
    // $20 (discard 2)
    case "gl_studio":
      return timesUsable * 8;
    // draw 1 + VP token (worth 3.3) -> ~7-8
    case "gl_colonist":
      return timesUsable * 7;
    // build + draw cons
    case "gl_skyscraper":
      return timesUsable * 7;
    // build (+ draw)
    case "gl_modernism_construction":
      return timesUsable * 10;
    // build cheap
    case "gl_teleporter":
      return timesUsable * 15;
    // build free (very strong)
    case "gl_automaton":
      return 50;
    // Extra worker = Huge value
    default:
      return 0;
  }
}
function decideCPUMove(G, playerID, difficulty) {
  switch (G.phase) {
    case "work":
      return decideWorkPhase(G, playerID, difficulty);
    case "build":
      return decideBuildPhase(G, playerID, difficulty);
    case "discard":
      return decideDiscardPhase(G, playerID, difficulty);
    case "payday":
      return decidePaydayPhase(G, playerID);
    case "cleanup":
      return decideCleanupPhase(G, playerID, difficulty);
    case "designOffice":
      return decideDesignOfficePhase(G, playerID, difficulty);
    case "dualConstruction":
      return decideDualConstructionPhase(G, playerID, difficulty);
    case "choice_village":
      return decideVillageChoicePhase(G, playerID);
    case "choice_automaton":
      return decideAutomatonChoicePhase(G, playerID);
    case "choice_modernism":
      return decideModernismChoicePhase(G, playerID, difficulty);
    case "choice_teleporter":
      return decideTeleporterChoicePhase(G, playerID, difficulty);
    case "choice_skyscraper":
      return decideSkyscraperChoicePhase(G, playerID, difficulty);
    default:
      return null;
  }
}
function decideWorkPhase(G, pid, difficulty) {
  const p = G.players[pid];
  if (p.availableWorkers <= 0) return null;
  const validPublic = getValidPublicWorkplaces(G, pid);
  const validBuildings = getValidBuildingPlacements(G, pid);
  const allMoves = [];
  for (const wp of validPublic) {
    const priority = difficulty === "heuristic" ? evaluatePublicWorkplace(G, pid, wp) : difficulty === "strategic" ? strategicEvalWorkplace(G, pid, wp) : Math.random() * 10;
    allMoves.push({
      action: { moveName: "placeWorker", args: [wp.id] },
      priority
    });
  }
  for (const b of validBuildings) {
    const def = getCardDef(b.card.defId);
    const priority = difficulty === "heuristic" ? evaluateBuildingWorkplace(G, pid, def.id) : difficulty === "strategic" ? strategicEvalBuilding(G, pid, def.id) : Math.random() * 10;
    allMoves.push({
      action: { moveName: "placeWorkerOnBuilding", args: [b.card.uid] },
      priority
    });
  }
  if (allMoves.length === 0) return null;
  if (difficulty === "random") {
    return pickRandom(allMoves).action;
  }
  allMoves.sort((a, b) => b.priority - a.priority);
  return allMoves[0].action;
}
function getValidPublicWorkplaces(G, pid) {
  const p = G.players[pid];
  return G.publicWorkplaces.filter((wp) => canPlacePublicWorkplace(G, p, wp));
}
function getValidBuildingPlacements(G, pid) {
  const p = G.players[pid];
  return p.buildings.filter((slot) => canPlaceOwnedWorkplace(G, p, slot));
}
function isSafeToHire(G, pid) {
  const p = G.players[pid];
  if (G.round <= 1) return true;
  const nextRoundWage = getWagePerWorker(G.round + 1);
  const futureTotalWage = nextRoundWage * (humanWorkerCount(p) + 1);
  const sellableValue = p.buildings.filter((b) => !getCardDef(b.card.defId).unsellable).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
  const consumableCount = p.hand.filter((c) => isConsumable(c)).length;
  const consumableValue = Math.min(consumableCount, 2) * 6;
  const totalAssets = p.money + sellableValue + consumableValue;
  let safetyMultiplier;
  if (G.round <= 3) safetyMultiplier = 1.5;
  else if (G.round <= 6) safetyMultiplier = 2;
  else safetyMultiplier = 3;
  return totalAssets >= futureTotalWage * safetyMultiplier;
}
function evaluatePublicWorkplace(G, pid, wp) {
  const p = G.players[pid];
  const round = G.round;
  const phase = getPhase(round);
  const consumableCount = p.hand.filter((c) => isConsumable(c)).length;
  const buildingCards = p.hand.filter((c) => !isConsumable(c));
  const wage = getWagePerWorker(round);
  const totalWage = wage * humanWorkerCount(p);
  const moneyShortfall = totalWage - p.money;
  const isLastWorker = p.availableWorkers === 1;
  const isFirstWorker = p.availableWorkers === p.workers;
  const sellInfo = parseSellEffect2(wp.specialEffect);
  if (sellInfo) {
    if (G.household < sellInfo.amount) return 0;
    if (p.hand.length < sellInfo.count) return 0;
    const canPayWithConsumables = consumableCount >= sellInfo.count;
    const actionEfficiency = sellInfo.amount / 6;
    const efficiencyBonus = (actionEfficiency - 1) * 8;
    const betterSellAvailable = G.publicWorkplaces.some((otherWp) => {
      if (otherWp.id === wp.id) return false;
      const otherSell = parseSellEffect2(otherWp.specialEffect);
      if (!otherSell) return false;
      if (otherSell.amount <= sellInfo.amount) return false;
      if (G.household < otherSell.amount) return false;
      if (!otherWp.multipleAllowed && otherWp.workers.length > 0) return false;
      return consumableCount >= otherSell.count;
    });
    const scarcityPenalty = betterSellAvailable ? -20 : 0;
    const lastWorkerBonus = isLastWorker && moneyShortfall > 0 ? 5 : 0;
    if (moneyShortfall > 0) {
      const base = canPayWithConsumables ? 90 : 80;
      return Math.min(base + efficiencyBonus + lastWorkerBonus + Math.floor(scarcityPenalty / 2), 100);
    }
    if (phase !== "early" && p.money < totalWage * 0.5 && canPayWithConsumables) {
      return Math.min(78 + efficiencyBonus + Math.floor(scarcityPenalty / 2), 95);
    }
    if (canPayWithConsumables) {
      if (phase === "late") return Math.min(85 + efficiencyBonus + scarcityPenalty, 98);
      return Math.min(40 + efficiencyBonus + scarcityPenalty, 70);
    }
    if (p.hand.length > p.maxHandSize) return Math.min(45 + efficiencyBonus + scarcityPenalty, 75);
    if (phase === "late") return Math.min(40 + efficiencyBonus + scarcityPenalty, 75);
    return Math.min(10 + efficiencyBonus + scarcityPenalty, 50);
  }
  switch (wp.specialEffect) {
    case "hire_worker": {
      if (humanWorkerCount(p) >= p.maxWorkers) return 0;
      if (isLastWorker && moneyShortfall > 0) return 10;
      if (moneyShortfall > wage * 2 && phase !== "early") return 5;
      if (!isSafeToHire(G, pid)) return 0;
      const nextRoundWage = getWagePerWorker(round + 1);
      const futureTotalWage = nextRoundWage * (humanWorkerCount(p) + 1);
      const sellableValue = p.buildings.filter((b) => !getCardDef(b.card.defId).unsellable).reduce((sum, b) => sum + getCardDef(b.card.defId).vp, 0);
      const totalAssets = p.money + sellableValue;
      if (phase === "early") {
        if (isFirstWorker && humanWorkerCount(p) <= 2) return 180;
        if (humanWorkerCount(p) <= 2) return 150;
        if (humanWorkerCount(p) === 3) return 110;
        return 80;
      }
      if (phase === "mid") {
        if (humanWorkerCount(p) <= 3) return 80;
        if (humanWorkerCount(p) === 4 && totalAssets >= futureTotalWage * 2.5) return 50;
        return 5;
      }
      return 3;
    }
    case "expand4": {
      if (humanWorkerCount(p) >= 4) return 0;
      if (isLastWorker && moneyShortfall > 0) return 10;
      if (moneyShortfall > wage * 2 && phase !== "early") return 12;
      if (!isSafeToHire(G, pid)) return 0;
      if (phase === "early") {
        if (humanWorkerCount(p) <= 2) return 120;
        if (humanWorkerCount(p) === 3) return 100;
      }
      if (phase === "mid") {
        if (humanWorkerCount(p) <= 3) return 88;
      }
      return 8;
    }
    case "expand5": {
      if (humanWorkerCount(p) >= 5) return 0;
      if (isLastWorker && moneyShortfall > 0) return 10;
      if (!isSafeToHire(G, pid)) return 0;
      if (humanWorkerCount(p) <= 3) return 86;
      if (humanWorkerCount(p) === 4) {
        if (p.money >= totalWage + wage * 2) return 65;
        if (phase === "mid") return 50;
        return 15;
      }
      return 10;
    }
    case "hire_immediate": {
      if (humanWorkerCount(p) >= p.maxWorkers) return 0;
      if (isLastWorker && moneyShortfall > 0) return 8;
      if (!isSafeToHire(G, pid)) return 0;
      if (humanWorkerCount(p) <= 4) return 60;
      return 20;
    }
    // ──────────────────────────────────────
    // 改善⑤: スタートプレイヤー争奪
    // 戦略ガイド§4-C: 次Rに重要アクション → 優先度UP
    // ──────────────────────────────────────
    case "start_player_draw": {
      let score = 40;
      if (p.hand.length <= 1) score += 30;
      else if (p.hand.length <= 2) score += 20;
      const nextRound = round + 1;
      if (nextRound === 4 && humanWorkerCount(p) < 4) score += 25;
      else if (nextRound === 6 && humanWorkerCount(p) < 5) score += 20;
      else if (nextRound === 8) score += 15;
      else if ([2, 3, 5, 7, 9].includes(nextRound)) score += 8;
      if (G.numPlayers >= 3) score += 5;
      if (phase === "early") score += 8;
      return score;
    }
    // ──────────────────────────────────────
    // カードドロー（鉱山）
    // ★最弱行動: 1ワーカーで1枚ドローは最も効率が悪い
    // 手札0の緊急リカバリ以外では使うべきではない
    // ──────────────────────────────────────
    case "draw1": {
      if (p.hand.length === 0) return 60;
      if (p.hand.length <= 1 && phase === "early") return 30;
      return 0;
    }
    // Glory: 遺跡 (Ruins)
    // Consumable (6-12 val) + VP Token (3.3 val)
    case "ruins": {
      let score = 30;
      if (moneyShortfall > 0) score += 20;
      if (phase === "late") score += 10;
      return score;
    }
    // ──────────────────────────────────────
    // 建設（大工）
    // 自転車操業モードなら建設価値UP
    // ──────────────────────────────────────
    case "build": {
      if (!canBuildAnything(p, 0)) return 0;
      let score = evaluateBuildOpportunity(G, pid, 0, 0);
      if (shouldBicycleOperate(G, pid)) score += 5;
      if (score > 60) score += 15;
      if (phase === "late" && score > 70) score += 10;
      if (moneyShortfall > 0 && !isFirstWorker) score = Math.min(score, 35);
      return score;
    }
  }
  if (wp.fromBuildingDefId) {
    let bwScore = evaluateBuildingWorkplace(G, pid, wp.fromBuildingDefId);
    if (isLastWorker && moneyShortfall > 0) {
      const bwCategory = getCardCategory(wp.fromBuildingDefId);
      if (bwCategory !== "income" && bwCategory !== "production") {
        bwScore = Math.min(bwScore, 15);
      }
    }
    return bwScore;
  }
  if (isLastWorker && moneyShortfall > 0) return 2;
  return 5;
}
function evaluateBuildingWorkplace(G, pid, defId) {
  const p = G.players[pid];
  const round = G.round;
  const phase = getPhase(round);
  const wage = getWagePerWorker(round);
  const totalWage = wage * humanWorkerCount(p);
  const moneyShortfall = totalWage - p.money;
  const consumableCount = p.hand.filter((c) => isConsumable(c)).length;
  const def = getCardDef(defId);
  const category = getCardCategory(defId);
  let baseScore = 25 + def.cost * 6;
  if (moneyShortfall > wage && category !== "income" && category !== "production") {
    baseScore = Math.min(baseScore, 30);
  }
  const hasSellWorkplace = G.publicWorkplaces.some((wp) => {
    const si = parseSellEffect2(wp.specialEffect);
    return si !== null && G.household >= si.amount;
  });
  const canSellAfterProduce = (produceCount) => {
    const futureConsumables = consumableCount + produceCount;
    return G.publicWorkplaces.some((wp) => {
      const si = parseSellEffect2(wp.specialEffect);
      return si && futureConsumables >= si.count && G.household >= si.amount && (wp.multipleAllowed || wp.workers.length === 0);
    });
  };
  switch (defId) {
    // ─── 生産系（消費財 → 売却の燃料）───
    case "farm": {
      let score = phase === "early" ? 78 : phase === "mid" ? 62 : 42;
      if (hasSellWorkplace && canSellAfterProduce(2)) score += 8;
      if (moneyShortfall > 0 && hasSellWorkplace) score += 10;
      return Math.max(score, baseScore + 40);
    }
    case "slash_burn": {
      let score = 90;
      if (hasSellWorkplace) score += 5;
      return Math.max(score, baseScore + 60);
    }
    case "orchard": {
      const gain = Math.max(0, 4 - p.hand.length);
      if (gain >= 3) return 82 + baseScore;
      if (gain >= 2) return 68 + baseScore;
      if (gain >= 1) return 45 + baseScore;
      return 10;
    }
    case "large_farm": {
      let score = 85;
      if (hasSellWorkplace && canSellAfterProduce(3)) score += 10;
      return Math.max(score, baseScore + 50);
    }
    // Glory Production
    case "gl_village": {
      let score = 75;
      if (hasSellWorkplace && canSellAfterProduce(2)) score += 8;
      return Math.max(score, baseScore + 40);
    }
    case "gl_poultry_farm":
      return baseScore + 60;
    // Draw 2-3
    case "gl_cotton_farm":
      return baseScore + 80;
    // Draw 5 Cons! Strong
    case "gl_greenhouse":
      return baseScore + 70;
    // Draw 4 Cons
    // Glory Draw
    case "gl_steam_factory":
      return baseScore + 65;
    // Draw 4 (Discard 2)
    case "gl_locomotive_factory":
      return baseScore + 75;
    // Draw 7 (Discard 3)
    case "gl_coal_mine":
      return baseScore + 85;
    // Draw 5 (Cost 2 workers?) - Wait, it's just powerful draw
    case "gl_refinery":
      return baseScore + 70;
    // Draw 3
    // Glory Income
    case "gl_game_cafe":
      return baseScore + 40 + 2 * getGameCafeIncome(p.availableWorkers - 1);
    case "gl_museum":
      return baseScore + 60;
    case "gl_theater":
      return baseScore + 65;
    // Glory Special
    case "gl_relic":
      return baseScore + 20;
    // 2 VP tokens (~6.6 VP)
    case "gl_studio":
      return baseScore + 40;
    // Workplace draws 1 building and awards 1 VP card
    case "gl_colonist":
      return baseScore + 60;
    // Build
    case "gl_skyscraper":
      return baseScore + 60;
    case "gl_modernism_construction":
      return baseScore + 70;
    case "gl_teleporter":
      return baseScore + 90;
    // Free build!
    // ─── ドロー系 ───
    // ─── ドロー系（手札補充）───
    // ★これらは鉱山の完全上位互換。使えるなら必ず使う
    case "steel_mill":
      return 90 + baseScore;
    case "chemical_plant":
      if (p.hand.length === 0) return 98 + baseScore;
      return 78 + baseScore;
    // 手札あっても強い
    case "factory":
      if (p.hand.length >= 5) return 80 + baseScore;
      if (p.hand.length >= 4) return 72 + baseScore;
      if (p.hand.length >= 2) return 58 + baseScore;
      return 0;
    case "auto_factory":
      if (p.hand.length >= 6) return 95 + baseScore;
      if (p.hand.length >= 5) return 88 + baseScore;
      if (p.hand.length >= 3) return 75 + baseScore;
      return 0;
    case "design_office":
      if (p.hand.length <= 1) return 60 + baseScore;
      return (phase === "early" ? 50 : 40) + baseScore;
    // ─── 金策系 ───
    // ★直接現金を得る行動は非常にパワフル
    case "coffee_shop": {
      if (G.household < 5) return 0;
      const householdMult = Math.min(1, G.household / 50);
      if (moneyShortfall > 0) return 92 * householdMult;
      if (phase === "late") return 80 * householdMult;
      return 55 * householdMult;
    }
    case "restaurant": {
      if (G.household < 15) return 0;
      if (p.hand.length < 1) return 0;
      const householdMult = Math.min(1, G.household / 100);
      if (moneyShortfall > 0) return 98 * householdMult;
      if (phase === "late") return 92 * householdMult;
      return 75 * householdMult;
    }
    // ─── 建設系 ───
    case "construction_co":
      return evaluateBuildOpportunity(G, pid, 1, 0) + 12;
    case "pioneer":
      return canBuildFarmFree(p) ? 75 : 0;
    case "general_contractor":
      return evaluateBuildOpportunity(G, pid, 0, 2) + 10;
    case "dual_construction": {
      if (!canDualConstruct(p)) return 0;
      if (phase === "late") return 95;
      if (phase === "mid") return 82;
      return 68;
    }
    case "mansion":
      return 3;
    // 効果なし
    // ─── Mecenat 職場評価 ───
    case "mc_potato_field": {
      const gain = Math.max(0, 3 - p.hand.length);
      return gain >= 2 ? 72 + baseScore : gain === 1 ? 45 + baseScore : 5;
    }
    case "mc_cafeteria": {
      const mult = Math.min(1, G.household / 40);
      if (moneyShortfall > 0) return 85 * mult;
      return (phase === "late" ? 75 : 55) * mult;
    }
    case "mc_ironworks":
      return 68 + baseScore;
    case "mc_shrine_carpenter":
      return evaluateBuildOpportunity(G, pid, 0, 0) + 18;
    case "mc_architecture_firm":
      return canMecenatBuildArchitectureFirm(p) ? evaluateBuildOpportunity(G, pid, 0, 2) + 14 : 0;
    case "mc_vegetable_garden": {
      let score = phase === "early" ? 88 : 74;
      if (hasSellWorkplace && canSellAfterProduce(2)) score += 8;
      return Math.max(score, baseScore + 48);
    }
    case "mc_food_factory":
      return baseScore + 65;
    case "mc_lottery":
      return moneyShortfall > 0 ? 94 : phase === "late" ? 86 : 68;
    case "mc_fish_farm":
      return baseScore + (consumableCount > 0 ? 66 : 48);
    case "mc_tourist_ranch": {
      const income = getMecenatTouristRanchIncome(p);
      if (income <= 0) return 1;
      return (moneyShortfall > 0 ? 60 : 40) + income * 3;
    }
    case "mc_research_lab":
      return baseScore + 74;
    case "mc_prefab_builder":
      return canMecenatBuildPrefab(p) ? 78 + baseScore : 0;
    case "mc_earth_construction":
      if (!canMecenatEarthConstruct(p)) return 0;
      return phase === "late" ? 96 : phase === "mid" ? 84 : 70;
    case "mc_brewery":
      return round >= 9 ? 1 : 92 + baseScore;
    case "mc_shipyard":
      return baseScore + 78;
    case "mc_industrial_park":
      return 88 + baseScore;
    case "mc_amusement_park":
      return moneyShortfall > 0 ? 105 : phase === "late" ? 98 : 82;
    case "mc_petrochemical_complex":
      return 96 + baseScore;
    default:
      return 25;
  }
}
function evaluateBuildOpportunity(G, pid, costReduction, drawAfter) {
  const p = G.players[pid];
  let bestScore = 0;
  let bestUsageValue = 0;
  for (const card of p.hand) {
    if (isConsumable(card)) continue;
    const def = getCardDef(card.defId);
    const cost = Math.max(0, def.cost - costReduction);
    if (p.hand.length - 1 >= cost) {
      const score = evaluateCardForBuilding(G, pid, def);
      if (score > bestScore) {
        bestScore = score;
        bestUsageValue = estimateUsageValue(G, pid, def.id);
      }
    }
  }
  if (bestScore === 0) return 0;
  const buildBonus = p.buildings.length === 0 ? 30 : p.buildings.length < 3 ? 15 : 5;
  const drawBonus = drawAfter > 0 ? 8 : 0;
  const usageBonus = Math.min(bestUsageValue / 2, 25);
  return Math.min(100, 55 + bestScore / 2.5 + buildBonus + drawBonus + usageBonus);
}
function decideBuildPhase(G, pid, difficulty) {
  const p = G.players[pid];
  const bs = G.buildState;
  if (!bs) return null;
  if (bs.action === "pioneer" && bs.selectedCardIndex != null) {
    return { moveName: "confirmBuildSelection", args: [] };
  }
  const costReduction = bs.costReduction;
  const buildableIndices = [];
  for (let i = 0; i < p.hand.length; i++) {
    const card = p.hand[i];
    if (isConsumable(card)) continue;
    const def = getCardDef(card.defId);
    const cost = getConstructionCost(p, card.defId, costReduction);
    let canBuild = false;
    if (bs.action === "pioneer") {
      canBuild = def.tags.includes("farm");
    } else if (bs.action === "mc_architecture_firm") {
      canBuild = def.unsellable && p.hand.length - 1 >= cost;
    } else if (bs.action === "mc_prefab_builder") {
      canBuild = def.vp <= 10;
    } else if (bs.action === "gl_modernism_construction") {
      let totalValue = 0;
      for (const h of p.hand) {
        if (h.uid === card.uid) continue;
        totalValue += isConsumable(h) ? 2 : 1;
      }
      canBuild = totalValue >= cost;
    } else {
      canBuild = p.hand.length - 1 >= cost;
    }
    if (canBuild) {
      const score = difficulty === "heuristic" ? evaluateCardForBuilding(G, pid, def) : difficulty === "strategic" ? strategicEvalCardForBuild(G, pid, def) : Math.random() * 100;
      buildableIndices.push({ index: i, score });
    }
  }
  if (buildableIndices.length === 0) {
    return { moveName: "cancelAction", args: [] };
  }
  if (difficulty === "random") {
    return { moveName: "selectBuildCard", args: [pickRandom(buildableIndices).index] };
  }
  buildableIndices.sort((a, b) => b.score - a.score);
  return { moveName: "selectBuildCard", args: [buildableIndices[0].index] };
}
function evaluateCardForBuilding(G, pid, def) {
  const p = G.players[pid];
  const round = G.round;
  const phase = getPhase(round);
  const remainingRounds = 9 - round;
  let score = def.vp * 2;
  const usageVal = estimateUsageValue(G, pid, def.id);
  score += usageVal;
  score += def.cost * 15;
  const category = getCardCategory(def.id);
  if ((phase === "early" || phase === "mid") && (category === "pure_vp" || category === "bonus")) {
    score -= 40;
  }
  if (phase === "early") {
    if (def.cost <= 1) score += 18;
    else if (def.cost <= 2) score += 12;
    if (def.tags.includes("farm")) {
      score += 28;
      if (!p.buildings.some((b) => getCardDef(b.card.defId).tags.includes("farm"))) {
        score += 25;
      }
    }
    if (shouldBicycleOperate(G, pid) && def.cost <= 2) {
      score += 10;
    }
    if (def.id === "mansion") score -= 35;
    if (["headquarters", "railroad"].includes(def.id)) score -= 20;
    if (def.id === "real_estate") score -= 10;
  }
  if (phase === "mid") {
    if (def.tags.includes("factory")) score += 15;
    if (def.tags.includes("farm")) score += 8;
    if (["restaurant", "coffee_shop"].includes(def.id)) score += 15;
  }
  if (phase === "late") {
    if (def.cost <= 1 && def.vp <= 8 && usageVal < 10) score -= 25;
    if (["real_estate", "agri_coop", "labor_union", "headquarters", "railroad"].includes(def.id)) {
      const dynamicBonus = estimateBonusGainIfBuilt(G, pid, def.id);
      score += Math.max(25, dynamicBonus);
    }
    if (def.id === "mansion") score += 20;
    if (def.vp >= 15) score += 15;
    if (def.vp >= 20) score += 10;
    if (remainingRounds <= 1 && getCardCategory(def.id) === "draw") {
      score -= 10;
    }
  }
  if (def.id === "dual_construction") score += 22;
  if (def.id === "auto_factory") score += 20;
  if (def.id === "chemical_plant") score += 14;
  if (def.id === "steel_mill") score += 16;
  if (def.id === "restaurant") score += 12;
  if (def.id === "construction_co") score += 10;
  if (def.id === "general_contractor") score += 10;
  if (def.id === "factory") score += 6;
  if (def.id === "large_farm") score += 5;
  if (def.id === "orchard") score += 4;
  if (def.id === "company_housing") {
    if (phase === "early") score += 15;
    else if (phase === "mid" && p.workers < 5) score += 8;
    else score -= 5;
  }
  if (def.id === "warehouse") score += 10;
  if (def.id === "law_office") {
    score += 8;
    if (p.unpaidDebts > 0) score += p.unpaidDebts * 3;
    if (p.unpaidDebts >= 3) score += 10;
  }
  const bonusGain = estimateBonusGainIfBuilt(G, pid, def.id);
  score += bonusGain;
  const hasDual = p.hand.some((c) => c.defId === "dual_construction");
  if (hasDual && !isConsumable({ defId: def.id })) {
    const sameCostCount = p.hand.filter((c) => !isConsumable(c) && getCardDef(c.defId).cost === def.cost && c.defId !== def.id).length;
    if (sameCostCount >= 1) score += 15;
  }
  if (p.buildings.some((b) => b.card.defId === "railroad") && def.tags.includes("factory")) {
    score += 10;
  }
  if (def.id === "real_estate" && p.buildings.length >= 4) {
    score += (p.buildings.length - 3) * 5;
  }
  if (def.id === "railroad") {
    const fc = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("factory")).length;
    if (fc >= 2) score += fc * 6;
  }
  if (def.id === "headquarters") {
    const uc = p.buildings.filter((b) => getCardDef(b.card.defId).unsellable).length;
    if (uc >= 2) score += uc * 4;
  }
  if (def.id === "labor_union") {
    score += p.workers * 4;
  }
  if (def.id === "agri_coop") {
    const cc = p.hand.filter((c) => isConsumable(c)).length;
    score += cc * 3;
    const farmCount = p.buildings.filter((b) => getCardDef(b.card.defId).tags.includes("farm")).length;
    score += farmCount * 5;
  }
  const existingCount = p.buildings.filter((b) => b.card.defId === def.id).length;
  if (existingCount > 0) score -= 12 * existingCount;
  return score;
}
function decideDiscardPhase(G, pid, difficulty) {
  const ds = G.discardState;
  if (!ds) return null;
  const p = G.players[pid];
  const targetCount = ds.count;
  const isModernism = usesModernismPayment(G);
  const selectableIndices = [];
  for (let i = 0; i < p.hand.length; i++) {
    if (ds.excludeCardUid && p.hand[i].uid === ds.excludeCardUid) continue;
    if (ds.excludeCardUids && ds.excludeCardUids.includes(p.hand[i].uid)) continue;
    selectableIndices.push(i);
  }
  const localDs = ds;
  function calcCurrentCount() {
    if (!isModernism) return localDs.selectedIndices.length;
    let total = 0;
    for (const i of localDs.selectedIndices) {
      if (i < p.hand.length && isConsumable(p.hand[i])) total += 2;
      else total += 1;
    }
    return total;
  }
  if (isModernism) {
    let maxPossible = 0;
    for (const i of selectableIndices) {
      maxPossible += isConsumable(p.hand[i]) ? 2 : 1;
    }
    if (maxPossible < targetCount) {
      return { moveName: "confirmDiscard", args: [] };
    }
  } else {
    if (selectableIndices.length < targetCount) {
      return { moveName: "confirmDiscard", args: [] };
    }
  }
  const currentCount = calcCurrentCount();
  function computeIdealSelection() {
    if (!isModernism) {
      const scored = selectableIndices.map((i) => ({
        index: i,
        value: difficulty === "strategic" ? strategicEvalRetainValue(p.hand[i], G, pid) : evaluateCardRetainValue(p.hand[i], G, pid)
      }));
      scored.sort((a, b) => a.value - b.value);
      return scored.slice(0, targetCount).map((s) => s.index);
    } else {
      const scored = selectableIndices.map((i) => ({
        index: i,
        value: difficulty === "strategic" ? strategicEvalRetainValue(p.hand[i], G, pid) : evaluateCardRetainValue(p.hand[i], G, pid),
        worth: isConsumable(p.hand[i]) ? 2 : 1
      }));
      scored.sort((a, b) => a.value - b.value);
      const selected = [];
      let total = 0;
      for (const s of scored) {
        if (total >= targetCount) break;
        selected.push(s.index);
        total += s.worth;
      }
      return selected;
    }
  }
  const idealSelection = computeIdealSelection();
  const toDeselect = ds.selectedIndices.filter((i) => !idealSelection.includes(i));
  if (toDeselect.length > 0) {
    return { moveName: "toggleDiscard", args: [toDeselect[0]] };
  }
  const toSelect = idealSelection.filter((i) => !ds.selectedIndices.includes(i));
  if (toSelect.length > 0) {
    return { moveName: "toggleDiscard", args: [toSelect[0]] };
  }
  return { moveName: "confirmDiscard", args: [] };
}
function evaluateCardRetainValue(card, G, pid) {
  if (isConsumable(card)) {
    const p2 = G.players[pid];
    const hasAgriCoop = p2.buildings.some((b) => b.card.defId === "agri_coop");
    if (hasAgriCoop) return 8;
    return 1;
  }
  const def = getCardDef(card.defId);
  const p = G.players[pid];
  const phase = getPhase(G.round);
  let value = def.vp;
  if (["dual_construction", "auto_factory"].includes(def.id)) value += 25;
  if (["steel_mill", "chemical_plant"].includes(def.id)) value += 18;
  if (["real_estate", "agri_coop", "labor_union", "headquarters", "railroad"].includes(def.id)) {
    value += phase === "late" ? 25 : 12;
  }
  if (["restaurant", "coffee_shop"].includes(def.id)) value += 10;
  if (["construction_co", "general_contractor", "pioneer"].includes(def.id)) value += 8;
  if (p.buildings.some((b) => b.card.defId === def.id)) value -= 10;
  if (phase === "late" && def.cost <= 1 && def.vp <= 8) value -= 8;
  if (p.hand.length - 1 >= def.cost) value += 4;
  if (phase === "early" && def.cost >= 4 && p.hand.length < def.cost + 2) {
    value -= 5;
  }
  return value;
}
function decidePaydayPhase(G, activePid) {
  const ps = G.paydayState;
  if (!ps) return null;
  const pps = ps.playerStates[activePid];
  if (!pps || pps.confirmed) return null;
  const pid = activePid;
  const p = G.players[pid];
  const remainingRounds = 9 - G.round;
  if (pps.step === "cleanup") {
    if (pps.selectedIndices.length < pps.excessCount) {
      const scored = p.hand.map((card, i) => ({ index: i, value: evaluateCardRetainValue(card, G, pid) })).filter((x) => !pps.selectedIndices.includes(x.index)).sort((a, b) => a.value - b.value);
      if (scored.length > 0) {
        return { moveName: "toggleDiscard", args: [scored[0].index] };
      }
    }
    if (pps.selectedIndices.length === pps.excessCount) {
      return { moveName: "confirmDiscard", args: [] };
    }
    return null;
  }
  if (p.money >= pps.totalWage) {
    if (pps.selectedBuildingIndices.length === 0) {
      return { moveName: "confirmPayday", args: [] };
    }
    return { moveName: "togglePaydaySell", args: [pps.selectedBuildingIndices[0]] };
  }
  const selectedVPs = pps.selectedBuildingIndices.map((bi) => getCardDef(p.buildings[bi].card.defId).vp);
  const totalFunds = p.money + selectedVPs.reduce((sum, vp) => sum + vp, 0);
  if (totalFunds >= pps.totalWage) {
    if (selectedVPs.length > 0) {
      const minVP = Math.min(...selectedVPs);
      if (totalFunds - minVP >= pps.totalWage) {
        const minIdx = pps.selectedBuildingIndices.find((bi) => getCardDef(p.buildings[bi].card.defId).vp === minVP);
        if (minIdx !== void 0) {
          return { moveName: "togglePaydaySell", args: [minIdx] };
        }
      }
    }
    if (pps.selectedBuildingIndices.length > 0) {
      return { moveName: "confirmPaydaySell", args: [] };
    }
    return { moveName: "confirmPayday", args: [] };
  }
  const sellable = p.buildings.map((b, i) => {
    const def = getCardDef(b.card.defId);
    if (def.unsellable) return null;
    if (pps.selectedBuildingIndices.includes(i)) return null;
    const category = getCardCategory(def.id);
    const danger = SELL_DANGER[def.id] || 3;
    let categoryPenalty = 0;
    switch (category) {
      case "income":
        categoryPenalty = 30;
        break;
      case "construction":
        categoryPenalty = 25;
        break;
      case "bonus":
        categoryPenalty = 20;
        break;
      case "utility":
        categoryPenalty = 15;
        break;
      case "draw":
        categoryPenalty = 5;
        break;
      case "production":
        categoryPenalty = 3;
        break;
      case "pure_vp":
        categoryPenalty = 10;
        break;
    }
    const usagePenalty = remainingRounds <= 1 ? 0 : categoryPenalty;
    const alreadyUsedBonus = b.workerPlaced ? -8 : 0;
    const sellCost = def.vp + danger * 2 + usagePenalty + alreadyUsedBonus;
    return { index: i, def, sellCost, vp: def.vp };
  }).filter(Boolean);
  sellable.sort((a, b) => a.sellCost - b.sellCost);
  const deficit = pps.totalWage - totalFunds;
  if (deficit > 0) {
    if (sellable.length > 0) {
      const cheapest = sellable[0];
      return { moveName: "togglePaydaySell", args: [cheapest.index] };
    }
    if (pps.selectedBuildingIndices.length > 0) {
      return { moveName: "confirmPaydaySell", args: [] };
    }
    return { moveName: "confirmPayday", args: [] };
  }
  if (remainingRounds <= 1 && totalFunds >= pps.totalWage) {
    for (const bi of pps.selectedBuildingIndices) {
      const b = p.buildings[bi];
      const def = getCardDef(b.card.defId);
      if (def.vp > 3) {
        return { moveName: "togglePaydaySell", args: [bi] };
      }
    }
  }
  return { moveName: "confirmPaydaySell", args: [] };
}
function decideCleanupPhase(G, activePid, difficulty = "heuristic") {
  const cs = G.cleanupState;
  if (!cs) return null;
  const cps = cs.playerStates[activePid];
  if (!cps || cps.confirmed) return null;
  const pid = activePid;
  const p = G.players[pid];
  if (cps.selectedIndices.length < cps.excessCount) {
    const scored = p.hand.map((card, i) => ({ index: i, value: difficulty === "strategic" ? strategicEvalRetainValue(card, G, pid) : evaluateCardRetainValue(card, G, pid) })).filter((x) => !cps.selectedIndices.includes(x.index)).sort((a, b) => a.value - b.value);
    if (scored.length > 0) {
      return { moveName: "toggleDiscard", args: [scored[0].index] };
    }
  }
  if (cps.selectedIndices.length === cps.excessCount) {
    return { moveName: "confirmDiscard", args: [] };
  }
  return null;
}
function decideDesignOfficePhase(G, pid, difficulty) {
  const dos = G.designOfficeState;
  if (!dos) return null;
  if (difficulty === "random") {
    const idx = Math.floor(Math.random() * dos.revealedCards.length);
    return { moveName: "selectDesignOfficeCard", args: [idx] };
  }
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < dos.revealedCards.length; i++) {
    const card = dos.revealedCards[i];
    let score;
    if (isConsumable(card)) {
      const p = G.players[pid];
      const hasAgriCoop = p.buildings.some((b) => b.card.defId === "agri_coop");
      score = hasAgriCoop ? 15 : 3;
    } else {
      const def = getCardDef(card.defId);
      score = difficulty === "strategic" ? strategicEvalCardForBuild(G, pid, def) : evaluateCardForBuilding(G, pid, def);
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return { moveName: "selectDesignOfficeCard", args: [bestIdx] };
}
function decideDualConstructionPhase(G, pid, difficulty) {
  const dcs = G.dualConstructionState;
  if (!dcs) return null;
  const p = G.players[pid];
  const isEarth = G.buildState?.action === "mc_earth_construction";
  const buildingCards = p.hand.map((c, i) => ({ card: c, index: i })).filter((x) => !isConsumable(x.card));
  const validPairs = [];
  if (isEarth) {
    const remaining = p.hand.length - 2;
    for (let i = 0; i < buildingCards.length; i++) {
      for (let j = i + 1; j < buildingCards.length; j++) {
        const idx1 = buildingCards[i].index;
        const idx2 = buildingCards[j].index;
        const totalCost = getMecenatEarthConstructionTotalCost(p, idx1, idx2);
        if (remaining < totalCost) continue;
        const def1 = getCardDef(buildingCards[i].card.defId);
        const def2 = getCardDef(buildingCards[j].card.defId);
        let score;
        if (difficulty === "heuristic") {
          score = evaluateCardForBuilding(G, pid, def1) + evaluateCardForBuilding(G, pid, def2);
          if (remaining === totalCost) score += 25;
        } else if (difficulty === "strategic") {
          score = strategicEvalCardForBuild(G, pid, def1) + strategicEvalCardForBuild(G, pid, def2);
          if (remaining === totalCost) score += 30;
        } else {
          score = Math.random() * 100;
        }
        validPairs.push({ indices: [idx1, idx2], score });
      }
    }
  } else {
    const costGroups = {};
    for (const bc of buildingCards) {
      const def = getCardDef(bc.card.defId);
      if (!costGroups[def.cost]) costGroups[def.cost] = [];
      costGroups[def.cost].push(bc);
    }
    for (const [costStr, cards] of Object.entries(costGroups)) {
      const cost = parseInt(costStr);
      if (cards.length < 2) continue;
      if (p.hand.length - 2 < cost) continue;
      for (let i = 0; i < cards.length; i++) {
        for (let j = i + 1; j < cards.length; j++) {
          const def1 = getCardDef(cards[i].card.defId);
          const def2 = getCardDef(cards[j].card.defId);
          let score;
          if (difficulty === "heuristic") {
            const s1 = evaluateCardForBuilding(G, pid, def1);
            const s2 = evaluateCardForBuilding(G, pid, def2);
            score = s1 + s2;
            if (def1.id === def2.id) score -= 10;
          } else if (difficulty === "strategic") {
            const s1 = strategicEvalCardForBuild(G, pid, def1);
            const s2 = strategicEvalCardForBuild(G, pid, def2);
            score = s1 + s2;
            if (def1.id === def2.id) score -= 15;
          } else {
            score = Math.random() * 100;
          }
          validPairs.push({ indices: [cards[i].index, cards[j].index], score });
        }
      }
    }
  }
  if (validPairs.length === 0) {
    return { moveName: "cancelAction", args: [] };
  }
  const alreadySelected = dcs.selectedCardIndices;
  if (alreadySelected.length === 2) {
    const isAlreadyValid = validPairs.some(
      (vp) => vp.indices.includes(alreadySelected[0]) && vp.indices.includes(alreadySelected[1])
    );
    if (isAlreadyValid) {
      return { moveName: "confirmDualConstruction", args: [] };
    }
  }
  const candidates = alreadySelected.length === 1 ? (() => {
    const matching = validPairs.filter((vp) => vp.indices.includes(alreadySelected[0]));
    return matching.length > 0 ? matching : validPairs;
  })() : validPairs;
  candidates.sort((a, b) => b.score - a.score);
  const bestPair = candidates[0];
  for (const sel of alreadySelected) {
    if (!bestPair.indices.includes(sel)) {
      return { moveName: "toggleDualCard", args: [sel] };
    }
  }
  for (const idx of bestPair.indices) {
    if (!alreadySelected.includes(idx)) {
      return { moveName: "toggleDualCard", args: [idx] };
    }
  }
  if (alreadySelected.length === 2) {
    return { moveName: "confirmDualConstruction", args: [] };
  }
  return { moveName: "cancelAction", args: [] };
}
function decideVillageChoicePhase(G, pid) {
  const p = G.players[pid];
  const consumables = p.hand.filter((c) => isConsumable(c));
  if (consumables.length >= 2 && p.hand.length - consumables.length <= 1) {
    return { moveName: "selectVillageOption", args: ["draw_building"] };
  }
  return { moveName: "selectVillageOption", args: ["draw_consumable"] };
}
function decideAutomatonChoicePhase(G, pid) {
  return { moveName: "selectAutomatonOption", args: ["get_robot"] };
}
function decideModernismChoicePhase(G, pid, difficulty) {
  return decideBuildPhase(G, pid, difficulty);
}
function decideTeleporterChoicePhase(G, pid, difficulty) {
  return decideBuildPhase(G, pid, difficulty);
}
function decideSkyscraperChoicePhase(G, pid, difficulty) {
  return decideBuildPhase(G, pid, difficulty);
}
function getBestSellRate(G) {
  let best = 0;
  for (const wp of G.publicWorkplaces) {
    const si = parseSellEffect2(wp.specialEffect);
    if (si && G.household >= si.amount) {
      const rate = si.amount / si.count;
      if (rate > best) best = rate;
    }
  }
  return best;
}
function getTimingMultiplier(defId, round) {
  const category = getCardCategory(defId);
  const remainingRounds = 9 - round;
  switch (category) {
    case "production":
    // 農場系: 早いほど強い（使い回し回数）
    case "draw":
      return Math.min(2, 0.5 + remainingRounds * 0.2);
    // R1→2.0, R5→1.3, R8→0.7
    case "pure_vp":
      return 1;
    case "bonus":
      return Math.min(2, 0.3 + (9 - remainingRounds) * 0.25);
    // R1→0.3, R5→1.3, R8→2.0
    case "income":
      return remainingRounds >= 4 ? 1.5 : remainingRounds >= 2 ? 1.2 : 0.8;
    case "construction":
      return remainingRounds >= 5 ? 1.8 : remainingRounds >= 3 ? 1.3 : 0.6;
    case "utility":
      return Math.min(1.8, 0.4 + remainingRounds * 0.2);
    default:
      return 1;
  }
}
function getEngineChainValue(G, pid, defId) {
  const remainingRounds = Math.max(0, 9 - G.round);
  const p = G.players[pid];
  const sellRate = getBestSellRate(G);
  const estimatedUses = Math.min(remainingRounds, Math.max(1, p.workers - 1));
  switch (defId) {
    // ── 農場系: 消費財生産 → 売却で現金 → 建設資金 ──
    case "farm":
    case "gl_village":
      return estimatedUses * 2 * (sellRate > 0 ? sellRate : 3) * 1.3;
    case "large_farm":
    case "gl_cotton_farm":
      return estimatedUses * 3 * (sellRate > 0 ? sellRate : 3) * 1.3;
    case "gl_poultry_farm":
      return estimatedUses * 2.5 * (sellRate > 0 ? sellRate : 3) * 1.2;
    case "orchard":
      return estimatedUses * 2 * (sellRate > 0 ? sellRate : 3) * 1.1;
    case "slash_burn":
      return 5 * (sellRate > 0 ? sellRate : 4) * 1.5;
    case "gl_greenhouse":
      return estimatedUses * 4 * (sellRate > 0 ? sellRate : 3) * 0.8;
    // 2ワーカーコスト考慮
    // ── ドロー系: カード引く → 建設候補 → 建設 → 建物増 ──
    case "steel_mill":
    case "gl_refinery":
      return estimatedUses * 3 * 6 * 1.2;
    case "chemical_plant":
      return estimatedUses * (p.hand.length <= 1 ? 4 : 2) * 6 * 1.1;
    case "factory":
    case "gl_steam_factory":
      return estimatedUses * 2 * 5 * 1;
    case "auto_factory":
    case "gl_locomotive_factory":
      return estimatedUses * 4 * 5 * 1.2;
    case "gl_coal_mine":
      return estimatedUses * 5 * 5 * 0.8;
    case "design_office":
      return estimatedUses * 1 * 8 * 1;
    case "gl_studio":
      return estimatedUses * (5 + 3.3) * 1;
    // ── 建設系: 建物を建てる → アクションスロット増加 ──
    case "construction_co":
      return estimatedUses * 15 * 1.3;
    case "general_contractor":
      return estimatedUses * 20 * 1.2;
    case "pioneer":
      return estimatedUses * 12 * 1;
    case "dual_construction":
      return estimatedUses * 25 * 1.1;
    case "gl_colonist":
      return estimatedUses * 12 * 1;
    case "gl_skyscraper":
      return estimatedUses * 14 * 1;
    case "gl_modernism_construction":
      return estimatedUses * 18 * 1;
    case "gl_teleporter":
      return estimatedUses * 30 * 1;
    // ── 金策系: 直接現金 → 建設資金として即使える ──
    case "coffee_shop":
      return estimatedUses * 5 * 0.8;
    case "restaurant":
      return estimatedUses * 12 * 1;
    // $15だがカード1枚犠牲
    case "gl_game_cafe":
      return estimatedUses * 7 * 0.9;
    case "gl_museum":
      return estimatedUses * 10 * 0.9;
    case "gl_theater":
      return estimatedUses * 15 * 0.9;
    // $20だがカード2枚犠牲
    // ── ユーティリティ系 ──
    case "gl_automaton":
      return remainingRounds * 12;
    case "warehouse":
      return remainingRounds * 4;
    case "company_housing":
      return remainingRounds > 3 ? 15 : 5;
    case "gl_relic":
      return 6.6;
    // VPトークン2枚 ≈ 6.6VP
    // ── 純VP/ボーナス系: 連鎖なし ──
    default:
      return 0;
  }
}
function getPublicizationRisk(G, pid, defId) {
  const p = G.players[pid];
  const def = getCardDef(defId);
  if (def.unsellable) return 0;
  const danger = SELL_DANGER[defId] || 3;
  const wage = getWagePerWorker(G.round);
  const payingWorkers = humanWorkerCount(p);
  const totalWage = wage * payingWorkers;
  const paymentMargin = p.money - totalWage;
  const consumables = p.hand.filter((c) => isConsumable(c)).length;
  const sellRate = getBestSellRate(G);
  const potentialIncome = Math.min(consumables, 3) * sellRate;
  const effectiveMargin = paymentMargin + potentialIncome;
  if (effectiveMargin < 0) {
    return danger * 3;
  }
  if (effectiveMargin < totalWage) {
    return danger * 1.5;
  }
  return danger * 0.3;
}
function strategicEvalWorkplace(G, pid, wp) {
  const p = G.players[pid];
  const round = G.round;
  const remainingRounds = 9 - round;
  const consumableCount = p.hand.filter((c) => isConsumable(c)).length;
  const wage = getWagePerWorker(round);
  const payingWorkers = humanWorkerCount(p);
  const totalWage = wage * payingWorkers;
  const moneyShortfall = totalWage - p.money;
  const isLastWorker = p.availableWorkers === 1;
  const sellInfo = parseSellEffect2(wp.specialEffect);
  if (sellInfo) {
    if (G.household < sellInfo.amount) return -10;
    if (p.hand.length < sellInfo.count) return -10;
    const canPayWithConsumables = consumableCount >= sellInfo.count;
    const efficiency = sellInfo.amount / sellInfo.count;
    const betterAvailable = G.publicWorkplaces.some((other) => {
      if (other.id === wp.id) return false;
      const otherSell = parseSellEffect2(other.specialEffect);
      if (!otherSell || otherSell.amount <= sellInfo.amount) return false;
      if (G.household < otherSell.amount) return false;
      if (!other.multipleAllowed && other.workers.length > 0) return false;
      return consumableCount >= otherSell.count;
    });
    let score = sellInfo.amount;
    if (moneyShortfall > 0 && canPayWithConsumables) {
      score += 50;
    }
    if (!canPayWithConsumables) {
      score -= 15;
    }
    if (betterAvailable) score -= 20;
    if (remainingRounds <= 2) score += 10;
    return score;
  }
  switch (wp.specialEffect) {
    case "hire_worker":
    case "expand4":
    case "expand5":
    case "hire_immediate": {
      if (wp.specialEffect === "hire_worker" && humanWorkerCount(p) >= p.maxWorkers) return -10;
      if (wp.specialEffect === "expand4" && humanWorkerCount(p) >= 4) return -10;
      if (wp.specialEffect === "expand5" && humanWorkerCount(p) >= 5) return -10;
      if (wp.specialEffect === "hire_immediate" && humanWorkerCount(p) >= p.maxWorkers) return -10;
      if (!isSafeToHire(G, pid) && round > 1) return -5;
      if (isLastWorker && moneyShortfall > 0) return 5;
      const actionValue = remainingRounds * 12;
      const futureWageCost = (() => {
        let cost = 0;
        for (let r = round + 1; r <= 9; r++) cost += getWagePerWorker(r);
        return cost;
      })();
      const netValue = actionValue - futureWageCost;
      if (round <= 2 && humanWorkerCount(p) <= 2) return Math.max(netValue, 120);
      if (round <= 3 && humanWorkerCount(p) <= 2) return Math.max(netValue, 100);
      if (round <= 4 && humanWorkerCount(p) <= 3) return Math.max(netValue, 80);
      if (netValue > 20) return netValue;
      if (netValue > 0) return netValue * 0.5;
      return -5;
    }
    // ── スタートプレイヤー争奪 ──
    case "start_player_draw": {
      let score = 15;
      const nextRound = round + 1;
      if (nextRound === 4 && humanWorkerCount(p) < 4) score += 30;
      else if (nextRound === 6 && humanWorkerCount(p) < 5) score += 25;
      else if (nextRound === 8) score += 15;
      else if ([2, 3, 5, 7, 9].includes(nextRound)) score += 5;
      if (p.hand.length <= 1) score += 20;
      return score;
    }
    // ── 鉱山（カード1枚引く）──
    case "draw1": {
      if (p.hand.length === 0) return 15;
      if (p.hand.length <= 1) return 8;
      return -5;
    }
    // ── 遺跡（Glory）──
    case "ruins": {
      let score = 10 + 3.3;
      if (moneyShortfall > 0) score += 10;
      return score;
    }
    // ── 建設（大工）──
    case "build": {
      if (!canBuildAnything(p, 0)) return -10;
      const bestBuildScore = strategicEvalBuildOpportunity(G, pid, 0, 0);
      if (moneyShortfall > 0 && isLastWorker) return Math.min(bestBuildScore, 20);
      return bestBuildScore;
    }
  }
  if (wp.fromBuildingDefId) {
    return strategicEvalBuilding(G, pid, wp.fromBuildingDefId);
  }
  return 0;
}
function strategicEvalBuilding(G, pid, defId) {
  const p = G.players[pid];
  const round = G.round;
  const remainingRounds = 9 - round;
  const wage = getWagePerWorker(round);
  const payingWorkers = humanWorkerCount(p);
  const totalWage = wage * payingWorkers;
  const moneyShortfall = totalWage - p.money;
  const consumableCount = p.hand.filter((c) => isConsumable(c)).length;
  const sellRate = getBestSellRate(G);
  const def = getCardDef(defId);
  const category = getCardCategory(defId);
  const timing = getTimingMultiplier(defId, round);
  let baseScore = def.cost * 8;
  if (moneyShortfall > 0 && category !== "income" && category !== "production") {
    baseScore = Math.min(baseScore, 15);
  }
  switch (defId) {
    // ── 生産系 ──
    case "farm":
    case "gl_village": {
      let score = 12 * timing;
      if (sellRate > 0) score += sellRate * 2;
      if (moneyShortfall > 0 && sellRate > 0) score += 20;
      return Math.max(score, baseScore);
    }
    case "large_farm":
    case "gl_cotton_farm": {
      let score = 18 * timing;
      if (sellRate > 0) score += sellRate * 3;
      if (moneyShortfall > 0 && sellRate > 0) score += 25;
      return Math.max(score, baseScore);
    }
    case "gl_poultry_farm": {
      const isOdd = p.hand.length % 2 !== 0;
      let score = (isOdd ? 18 : 12) * timing;
      if (sellRate > 0) score += sellRate * (isOdd ? 3 : 2);
      return Math.max(score, baseScore);
    }
    case "orchard": {
      const gain = Math.max(0, 4 - p.hand.length);
      if (gain <= 0) return -5;
      let score = gain * 6 * timing;
      return Math.max(score, baseScore);
    }
    case "slash_burn": {
      let score = 30 * timing;
      if (sellRate > 0) score += sellRate * 5;
      return Math.max(score, baseScore + 30);
    }
    case "gl_greenhouse": {
      let score = 24 * timing * 0.7;
      return Math.max(score, baseScore);
    }
    // ── ドロー系 ──
    case "steel_mill":
    case "gl_refinery":
      return Math.max(15 * timing + baseScore, baseScore + 30);
    case "factory":
    case "gl_steam_factory":
      if (p.hand.length < 2) return -5;
      return Math.max(10 * timing + baseScore, baseScore + 20);
    case "auto_factory":
    case "gl_locomotive_factory":
      if (p.hand.length < 3) return -5;
      return Math.max(18 * timing + baseScore, baseScore + 35);
    case "chemical_plant":
      return Math.max((p.hand.length === 0 ? 20 : 10) * timing + baseScore, baseScore + 25);
    case "design_office":
      return Math.max(8 * timing + baseScore, baseScore + 15);
    case "gl_coal_mine":
      return Math.max(25 * timing * 0.7 + baseScore, baseScore + 35);
    // 2ワーカー
    case "gl_studio":
      return Math.max(8.3 * timing + baseScore, baseScore + 15);
    // ── 金策系 ──
    case "coffee_shop": {
      if (G.household < 5) return -5;
      let score = 5 * timing;
      if (moneyShortfall > 0) score += 30;
      return Math.max(score, baseScore);
    }
    case "restaurant": {
      if (G.household < 15 || p.hand.length < 1) return -5;
      let score = 15 * timing;
      if (moneyShortfall > 0) score += 35;
      return Math.max(score, baseScore + 20);
    }
    case "gl_game_cafe": {
      const income = getGameCafeIncome(p.availableWorkers - 1);
      let score = income * timing;
      if (moneyShortfall > 0) score += 20;
      return Math.max(score, baseScore);
    }
    case "gl_museum": {
      if (G.household < 7) return -5;
      const amount = p.hand.length === 5 ? 14 : 7;
      let score = amount * timing;
      if (moneyShortfall > 0) score += 20;
      return Math.max(score, baseScore);
    }
    case "gl_theater": {
      if (G.household < 20 || p.hand.length < 2) return -5;
      let score = 20 * timing;
      if (moneyShortfall > 0) score += 30;
      return Math.max(score, baseScore + 15);
    }
    // ── 建設系 ──
    case "construction_co":
      return strategicEvalBuildOpportunity(G, pid, 1, 0) + 10;
    case "pioneer":
      return canBuildFarmFree(p) ? 60 * timing : -5;
    case "general_contractor":
      return strategicEvalBuildOpportunity(G, pid, 0, 2) + 15;
    case "dual_construction":
      if (!canDualConstruct(p)) return -5;
      return 70 * timing;
    case "gl_colonist":
      return strategicEvalBuildOpportunity(G, pid, 0, 0) + 8;
    case "gl_skyscraper":
      return strategicEvalBuildOpportunity(G, pid, 0, 0) + 10;
    case "gl_modernism_construction":
      return strategicEvalBuildOpportunity(G, pid, 0, 0) + 15;
    case "gl_teleporter":
      return strategicEvalBuildOpportunity(G, pid, 99, 0) + 30;
    // ── ユーティリティ ──
    case "gl_automaton":
      return remainingRounds * 12;
    case "mansion":
    case "gl_monument":
      return 0;
    // 効果なし
    // ── Mecenat ──
    case "mc_potato_field": {
      const gain = Math.max(0, 3 - p.hand.length);
      return gain > 0 ? Math.max(gain * 6 * timing, baseScore) : -5;
    }
    case "mc_cafeteria": {
      let score = 8 * timing;
      if (moneyShortfall > 0) score += 28;
      return Math.max(score, baseScore + 10);
    }
    case "mc_ironworks":
      return Math.max(12 * timing + baseScore, baseScore + 18);
    case "mc_shrine_carpenter":
      return strategicEvalBuildOpportunity(G, pid, 0, 0) + 14;
    case "mc_architecture_firm":
      return canMecenatBuildArchitectureFirm(p) ? strategicEvalBuildOpportunity(G, pid, 0, 2) + 12 : -5;
    case "mc_vegetable_garden":
      return Math.max((14 + sellRate * 2) * timing, baseScore + 25);
    case "mc_food_factory":
      return p.hand.length >= 2 ? Math.max(10 * timing + baseScore, baseScore + 20) : -5;
    case "mc_lottery":
      return Math.max(10 * timing + (moneyShortfall > 0 ? 30 : 0), baseScore + 18);
    case "mc_fish_farm": {
      const cnt = consumableCount > 0 ? 3 : 2;
      return Math.max((cnt * 6 + sellRate * cnt) * timing, baseScore + 15);
    }
    case "mc_tourist_ranch": {
      const income = getMecenatTouristRanchIncome(p);
      if (income <= 0) return -10;
      return Math.max(income * timing + (moneyShortfall > 0 ? 30 : 0), baseScore + 15);
    }
    case "mc_research_lab":
      return Math.max(18 * timing + baseScore, baseScore + 28);
    case "mc_prefab_builder":
      return canMecenatBuildPrefab(p) ? 55 * timing : -5;
    case "mc_earth_construction":
      return canMecenatEarthConstruct(p) ? 72 * timing : -5;
    case "mc_brewery":
      return round >= 9 ? -10 : Math.max(28 * timing + baseScore, baseScore + 35);
    case "mc_shipyard":
      return p.hand.length >= 3 ? Math.max(16 * timing + baseScore, baseScore + 32) : -5;
    case "mc_industrial_park":
      return Math.max(16 * timing + baseScore, baseScore + 30);
    case "mc_amusement_park":
      return Math.max(25 * timing + (moneyShortfall > 0 ? 35 : 0), baseScore + 25);
    case "mc_petrochemical_complex":
      return Math.max(22 * timing + baseScore, baseScore + 38);
    default:
      return baseScore;
  }
}
function strategicEvalBuildOpportunity(G, pid, costReduction, drawAfter) {
  const p = G.players[pid];
  let bestScore = -10;
  for (const card of p.hand) {
    if (isConsumable(card)) continue;
    const def = getCardDef(card.defId);
    const cost = getConstructionCost(p, card.defId, costReduction);
    if (p.hand.length - 1 >= cost) {
      const score = strategicEvalCardForBuild(G, pid, def);
      if (score > bestScore) bestScore = score;
    }
  }
  if (bestScore <= -10) return -10;
  const drawBonus = drawAfter > 0 ? drawAfter * 5 : 0;
  return bestScore + drawBonus;
}
function strategicEvalCardForBuild(G, pid, def) {
  const p = G.players[pid];
  const round = G.round;
  const remainingRounds = 9 - round;
  let score = def.vp;
  const timing = getTimingMultiplier(def.id, round);
  const chainValue = getEngineChainValue(G, pid, def.id);
  score += chainValue * timing;
  const pubRisk = getPublicizationRisk(G, pid, def.id);
  score -= pubRisk;
  const cost = getConstructionCost(p, def.id, 0);
  const avgHandValue = 8;
  score -= cost * avgHandValue * 0.3;
  const category = getCardCategory(def.id);
  if (round <= 3 && (category === "production" || category === "draw")) {
    score += 30;
    if (def.tags.includes("farm") && !p.buildings.some((b) => getCardDef(b.card.defId).tags.includes("farm"))) {
      score += 40;
    }
  }
  if (round <= 4 && (category === "pure_vp" || category === "bonus")) {
    score -= 40;
  }
  if (remainingRounds <= 2) {
    score += def.vp * 1.5;
    if (category === "production" || category === "draw") {
      score -= 15;
    }
  }
  const bonusGain = estimateBonusGainIfBuilt(G, pid, def.id);
  score += bonusGain * timing;
  if (def.id === "gl_automaton") score += remainingRounds * 10;
  if (def.id === "gl_temple_of_purification") {
    const unsellables = p.buildings.filter((b) => getCardDef(b.card.defId).unsellable);
    if (unsellables.length === 0) score += 30;
    else score -= 50;
  }
  const existing = p.buildings.filter((b) => b.card.defId === def.id).length;
  if (existing > 0) score -= 15 * existing;
  return score;
}
function strategicEvalRetainValue(card, G, pid) {
  const p = G.players[pid];
  const round = G.round;
  const remainingRounds = 9 - round;
  if (isConsumable(card)) {
    if (p.buildings.some((b) => b.card.defId === "agri_coop")) return 10;
    if (p.buildings.some((b) => b.card.defId === "gl_harvest_festival")) return 12;
    return 2;
  }
  const def = getCardDef(card.defId);
  const timing = getTimingMultiplier(def.id, round);
  let value = def.vp * timing;
  const chainValue = getEngineChainValue(G, pid, def.id);
  value += chainValue * 0.3;
  const cost = getConstructionCost(p, def.id, 0);
  if (p.hand.length - 1 >= cost) value += 8;
  if (p.buildings.some((b) => b.card.defId === def.id)) value -= 12;
  if (round <= 3 && def.cost >= 4 && getCardCategory(def.id) === "pure_vp") {
    value -= 10;
  }
  if (getCardCategory(def.id) === "bonus") {
    value += remainingRounds <= 3 ? 15 : 5;
  }
  return value;
}

// mecenat/match.ts
var RULESET = "m1";
var OBSERVATION = "m1";
var CARDS = ["__consumable__", ...getDeckDefs("mecenat").map((d) => d.id)];
var PUBLIC_WORKPLACES = [
  "quarry",
  "mine",
  "school",
  "carpenter",
  "stall",
  "market",
  "high_school",
  "supermarket",
  "university",
  "dept_store",
  "vocational",
  "expo"
];
var MOVE_NAMES = [
  "placeWorker",
  "placeWorkerOnBuilding",
  "selectBuildCard",
  "confirmBuildSelection",
  "toggleDiscard",
  "confirmDiscard",
  "togglePaydaySell",
  "confirmPaydaySell",
  "confirmPayday",
  "toggleDualCard",
  "confirmDualConstruction"
];
var ACTION_TARGETS = [...CARDS, ...PUBLIC_WORKPLACES];
var PHASES = ["work", "build", "discard", "payday", "cleanup", "dualConstruction"];
var DISCARD_ACTIONS = ["build_cost", "dual_build_cost", "draw", "mc_discard_money", "sell"];
var BUILD_ACTIONS = ["build", "mc_shrine_carpenter", "mc_architecture_firm", "mc_prefab_builder", "mc_earth_construction"];
var MOVES = NationalEconomy.moves;
var MAX_STEPS = 2500;
var OBSERVATION_SIZE = observationSize();
var COMPAT = {
  ruleset: RULESET,
  observation: OBSERVATION,
  observationSize: 0,
  cards: CARDS,
  publicWorkplaces: PUBLIC_WORKPLACES,
  moveNames: MOVE_NAMES,
  phases: PHASES,
  discardActions: DISCARD_ACTIONS,
  buildActions: BUILD_ACTIONS
};
COMPAT.observationSize = OBSERVATION_SIZE;
function workplaceKey(id) {
  return id.trim().replace(/_\d+$/, "");
}
function pushCounts(x, ids) {
  const start = x.length;
  for (let i = 0; i < CARDS.length; i++) x.push(0);
  for (const id of ids) {
    const index = CARDS.indexOf(id);
    if (index === -1) throw new Error("Unknown card " + id);
    x[start + index] += 0.25;
  }
}
function random(r) {
  r.rng = r.rng + 1831565813 >>> 0;
  let x = Math.imul(r.rng ^ r.rng >>> 15, 1 | r.rng);
  x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
  return ((x ^ x >>> 14) >>> 0) / 4294967296;
}
var mathRandomCalls = 0;
function withMathRandom(replacement, fn) {
  const saved = Math.random;
  Math.random = replacement;
  try {
    return fn();
  } finally {
    Math.random = saved;
  }
}
function forbidden() {
  mathRandomCalls++;
  throw new Error("Math.random used inside the engine");
}
function clonePlain(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(clonePlain);
  const out = {};
  for (const key of Object.keys(value)) out[key] = clonePlain(value[key]);
  return out;
}
var DeterminizeError = class extends Error {
};
var CONSUMABLE_ID = "__consumable__";
var MecenatMatch = class _MecenatMatch {
  constructor(seed, keepLog = false) {
    this.seed = seed;
    this.keepLog = keepLog;
    __publicField(this, "state");
    __publicField(this, "opponent");
    __publicField(this, "current");
    __publicField(this, "candidates");
    __publicField(this, "steps", 0);
    __publicField(this, "actions", []);
    __publicField(this, "initialSeat");
    __publicField(this, "baselineFallbacks", 0);
    __publicField(this, "cpuRedirects", 0);
    __publicField(this, "cpuPlan");
    /**
     * 捨て札の混ぜ直しの追跡（M3、docs/research-log.md 2026-12-14。写しのエンジンは変えない）。
     * Web の drawCards は、山札が空で捨て札があるときだけ G.deck = G.discard（配列ごと）で混ぜ直す。山札の配列が
     * 手の前と別のものになっていれば、混ぜ直しがあった（確実）。混ぜた札 R = 手の前の捨て札 ∪ この手で捨てた札
     * （確定の手の直前に選ばれていた自分の手札、ほかに手札から消えて建物にも職場にも手の後の捨て札にもない札）。
     * 混ぜ直しの後に捨てられた札は手の後の捨て札に残るので R から除く。
     * drawn[seat] = R のうち、その席の手札に入ったことのある札（各席は自分の引きを知っている）。
     * 決定化は R と drawn の種類別の枚数だけを使う。山札が R の外の札を含んだら、追跡を無効にする（探索は方策の手に戻る）。
     */
    __publicField(this, "reshuffle");
    /** 診断：山札が R の外の札を含んだ回数（真の状態との照合。探索は読まない：独立レビュー 2026-12-14 P1-1）。 */
    __publicField(this, "reshuffleMismatch", 0);
    __publicField(this, "reshuffleCount", 0);
    /** 追跡するか（決定化した世界と探索のロールアウトでは追跡しない：世界の中では決定化し直さない）。 */
    __publicField(this, "track", true);
    if (!Number.isInteger(seed)) throw new Error("dealSeed must be an integer");
    this.opponent = { rng: (seed ^ 3540078105) >>> 0, uid: 0 };
    this.state = withMathRandom(forbidden, () => NationalEconomy.setup({ ctx: { numPlayers: 4 } }, { version: "mecenat", dealSeed: seed }));
    if (!this.state.dealRuntime) throw new Error("dealRuntime missing");
    this.current = String(this.state.startPlayer);
    this.initialSeat = this.state.startPlayer;
    if (!keepLog) {
      this.state.stats = void 0;
      this.state.log.length = 0;
    }
  }
  /** テスト専用：合法手の一覧を通さず、エンジンに手をそのまま渡す（受け付けなければ例外）。 */
  forceStep(move) {
    if (!this.execute(this.state, move, true)) throw new Error("Engine refused " + JSON.stringify(move));
    Object.assign(this.state, clonePlain(this.state));
    this.candidates = void 0;
  }
  /** テスト専用：状態を書き換えたあと、手番を決めて合法手の控えを捨てる。 */
  forTest(actor) {
    this.current = String(actor);
    this.candidates = void 0;
  }
  get done() {
    return this.state.phase === "gameEnd";
  }
  /** 配牌の乱数（Web が状態の中に持つ）。観測・合法手には使わない。 */
  get runtime() {
    return this.state.dealRuntime;
  }
  /** オフライン対局の手番：Web は給料日・精算でも ctx.currentPlayer を精算中の席に移す。 */
  get actor() {
    return Number(this.current);
  }
  execute(state, move, commit) {
    const actor = this.actor;
    const ctx = { numPlayers: 4, currentPlayer: this.current, playOrderPos: actor };
    const events = {
      endTurn: ({ next } = {}) => {
        if (commit) this.current = next ?? String((actor + 1) % 4);
      }
    };
    const fn = MOVES[move[0]];
    if (!fn) throw new Error("Unknown move " + move[0]);
    return withMathRandom(forbidden, () => fn({ G: state, ctx, events, playerID: String(actor) }, move[1])) !== INVALID_MOVE2;
  }
  allows(move) {
    const trial = clonePlain({ ...this.state, log: [], stats: void 0 });
    return this.execute(trial, move, false);
  }
  /** 給料日・精算で、この席の処理が残っているか（Web の手番の条件と同じ）。 */
  pendingSettlement() {
    const g = this.state;
    const states = (g.phase === "payday" ? g.paydayState : g.phase === "cleanup" ? g.cleanupState : null)?.playerStates;
    if (!states) return true;
    const s = states[String(this.actor)];
    return s !== void 0 && s.confirmed === false && s.step !== "done";
  }
  prospective() {
    const g = this.state;
    const p = g.players[this.actor];
    const hand = p.hand.map((_, i) => i);
    if (g.phase === "work") {
      const publicMoves = g.publicWorkplaces.filter((w) => canPlacePublicWorkplace(g, p, w)).map((w) => ["placeWorker", w.id]);
      return publicMoves.concat(p.buildings.filter((b) => canPlaceOwnedWorkplace(g, p, b)).map((b) => ["placeWorkerOnBuilding", b.card.uid]));
    }
    if (g.phase === "build") {
      if (g.buildState?.action === "pioneer" && g.buildState.selectedCardIndex != null)
        return [["confirmBuildSelection"]];
      return hand.filter((i) => !isConsumable(p.hand[i])).map((i) => ["selectBuildCard", i]);
    }
    if (g.phase === "dualConstruction") {
      if (g.buildState?.action !== "mc_earth_construction") throw new Error("dualConstruction outside Earth Construction");
      const chosen = g.dualConstructionState.selectedCardIndices;
      if (chosen.length === 2) return [["confirmDualConstruction"]];
      const payable = (a, b) => a !== b && !isConsumable(p.hand[a]) && !isConsumable(p.hand[b]) && p.hand.length - 2 >= getMecenatEarthConstructionTotalCost(p, a, b);
      return hand.filter((i) => !chosen.includes(i) && !isConsumable(p.hand[i]) && (chosen.length ? payable(chosen[0], i) : hand.some((j) => payable(i, j)))).map((i) => ["toggleDualCard", i]);
    }
    const payday = g.paydayState?.playerStates[this.actor];
    if (g.phase === "payday" && payday?.step === "payday") {
      if (!payday.needsSelling) return [["confirmPayday"]];
      if (this.allows(["confirmPaydaySell"])) return [["confirmPaydaySell"]];
      const assets = p.buildings.map((b) => getCardDef(b.card.defId));
      const selected = payday.selectedBuildingIndices.map((i) => assets[i].vp);
      const available = assets.flatMap((def, i) => !def.unsellable && !payday.selectedBuildingIndices.includes(i) ? [[i, def.vp]] : []);
      const goal = payday.totalWage - p.money;
      const selectedTotal = selected.reduce((sum, vp) => sum + vp, 0);
      const availableTotal = available.reduce((sum, [, vp]) => sum + vp, 0);
      const canComplete = (rest, total, least) => {
        if (total >= goal) return total - least < goal;
        return rest.some((vp, i) => canComplete(rest.slice(i + 1), total + vp, Math.min(least, vp)));
      };
      return available.flatMap(([i, vp], j) => selectedTotal + availableTotal < goal || canComplete(
        available.filter((_, k) => k !== j).map(([, value]) => value),
        selectedTotal + vp,
        Math.min(vp, ...selected)
      ) ? [["togglePaydaySell", i]] : []);
    }
    const cleanup = payday?.step === "cleanup" ? payday : g.cleanupState?.playerStates[this.actor];
    const discarding = g.discardState;
    if (cleanup || discarding) {
      if (this.allows(["confirmDiscard"])) return [["confirmDiscard"]];
      const selected = cleanup?.selectedIndices ?? discarding.selectedIndices;
      const excluded = cleanup ? [] : [
        discarding.excludeCardUid,
        discarding.callbackData.buildCardUid2,
        ...discarding.excludeCardUids ?? []
      ];
      return hand.filter((i) => !selected.includes(i) && !excluded.includes(p.hand[i].uid)).map((i) => ["toggleDiscard", i]);
    }
    throw new Error("Unhandled phase " + g.phase);
  }
  describe(move) {
    const g = this.state;
    const p = g.players[this.actor];
    const [name, arg] = move;
    let target = "";
    let value = 0;
    if (name === "placeWorker") {
      const workplace = g.publicWorkplaces.find((w) => w.id === arg);
      target = workplace.fromBuildingDefId ?? workplaceKey(workplace.id);
      value = workplace.addedAtRound / 9;
    } else if (name === "placeWorkerOnBuilding") {
      target = p.buildings.find((b) => b.card.uid === arg).card.defId;
    } else if (typeof arg === "number") {
      target = (name === "togglePaydaySell" ? p.buildings[arg]?.card : p.hand[arg])?.defId ?? "";
    }
    const targetIndex = target ? ACTION_TARGETS.indexOf(target) : -1;
    if (target && targetIndex === -1) throw new Error("Unknown action target " + target);
    const nameIndex = MOVE_NAMES.indexOf(name);
    if (nameIndex === -1) throw new Error("Unknown move " + name);
    return [nameIndex + 1, targetIndex + 1, value];
  }
  legal() {
    if (this.done) return [];
    if (!this.candidates) {
      if (!this.pendingSettlement()) throw new Error("Actor has no pending settlement: " + this.diagnostic());
      this.candidates = this.prospective().filter((move) => this.state.phase === "work" || this.allows(move)).map((move) => ({ move, feature: this.describe(move) }));
      if (!this.candidates.length) throw new Error("No progress action: " + this.diagnostic());
    }
    return this.candidates;
  }
  diagnostic() {
    const g = this.state;
    return JSON.stringify({
      seed: this.seed,
      step: this.steps,
      actor: this.actor,
      phase: g.phase,
      round: g.round,
      build: g.buildState,
      discard: g.discardState,
      dual: g.dualConstructionState,
      payday: g.paydayState?.playerStates[this.actor]
    });
  }
  /** 観測は明示的な許可リストで作る（Web の playerView・ログは使わない）。 */
  observation() {
    return { x: this.features(), a: this.legal().map((c) => c.feature) };
  }
  /**
   * 観測 m1。入れるのは、手番の席から見える公開情報と自分の手札だけ：
   * - 全体：ラウンド、家計、山札の枚数、開始席、フェーズ、公開の捨て札（種類ごと）。
   * - 自分：所持金、未払い、手札上限、手札（種類ごと）、選択中のカード、保留中の選択の文脈（捨て札・建設・給料日）。
   * - 各席（自分から時計回り）：手札の枚数、消費財の枚数、醸造所の予約消費財（deferredConsumables）、労働者、
   *   勝利点トークン、建物（種類ごと）と配置済みの建物、所持金、未払い、現在の得点（calculateScores）。
   * - 公共の職場への配置（職場×相対席）、建物由来の職場（種類ごと、埋まっているもの）。
   * 入れないもの：dealRuntime、learnedMatch、カードの UID、相手の手札の種類と順番、山札の中身、相手の保留中の選択、
   * log・stats、lastPlacementEvent、finalScores、consumableCounter、playerNames、isOnline。
   */
  features() {
    if (this.done) throw new Error("Match ended");
    const g = this.state;
    const pid = this.actor;
    const p = g.players[pid];
    const seat = (offset) => g.players[(pid + offset) % 4];
    const x = [
      g.round / 9,
      g.household / 100,
      g.deck.length / 80,
      (g.startPlayer - pid + 4) % 4 / 3,
      p.money / 30,
      p.unpaidDebts / 20,
      p.maxHandSize / 10
    ];
    for (const v of PHASES) x.push(Number(v === g.phase));
    pushCounts(x, p.hand.map((c) => c.defId));
    const settlement = g.paydayState?.playerStates[pid] ?? g.cleanupState?.playerStates[pid];
    const selected = g.phase === "payday" || g.phase === "cleanup" ? settlement?.selectedIndices ?? [] : g.phase === "discard" ? g.discardState?.selectedIndices ?? [] : g.phase === "dualConstruction" ? g.dualConstructionState?.selectedCardIndices ?? [] : [];
    pushCounts(x, p.hand.filter((_, i) => selected.includes(i)).map((c) => c.defId));
    const scores = new Map(calculateScores(g).map((s) => [s.playerIndex, s.score]));
    for (let offset = 0; offset < 4; offset++) {
      const s = seat(offset);
      x.push(
        s.hand.length / 10,
        s.hand.filter(isConsumable).length / 10,
        (s.deferredConsumables ?? 0) / 8,
        s.workers / 6,
        s.availableWorkers / 6,
        s.robotWorkers / 5,
        s.vpTokens / 10,
        s.money / 30,
        s.unpaidDebts / 20,
        (scores.get((pid + offset) % 4) ?? 0) / 100
      );
      pushCounts(x, s.buildings.map((b) => b.card.defId));
      pushCounts(x, s.buildings.filter((b) => b.workerPlaced).map((b) => b.card.defId));
    }
    const score = (offset) => scores.get((pid + offset) % 4) ?? 0;
    x.push((score(0) - Math.max(score(1), score(2), score(3))) / 50);
    pushCounts(x, g.publicWorkplaces.filter((w) => w.fromBuildingDefId).map((w) => w.fromBuildingDefId));
    pushCounts(x, g.publicWorkplaces.filter((w) => w.fromBuildingDefId && w.workers.length).map((w) => w.fromBuildingDefId));
    const start = x.length;
    for (let i = 0; i < PUBLIC_WORKPLACES.length * 4; i++) x.push(0);
    for (const w of g.publicWorkplaces) {
      if (w.fromBuilding || w.fromBuildingDefId) continue;
      const index = PUBLIC_WORKPLACES.indexOf(workplaceKey(w.id));
      if (index === -1) throw new Error("Unknown public workplace " + w.id);
      for (const s of w.workers) x[start + index * 4 + (s - pid + 4) % 4] += 0.25;
    }
    for (let i = 0; i < PUBLIC_WORKPLACES.length; i++)
      x.push(Number(g.publicWorkplaces.some((w) => !w.fromBuildingDefId && workplaceKey(w.id) === PUBLIC_WORKPLACES[i])));
    pushCounts(x, g.discard.map((c) => c.defId));
    const ds = g.phase === "discard" ? g.discardState : null;
    x.push(ds ? (ds.count - ds.selectedIndices.length) / 10 : 0, ds ? ds.count / 10 : 0);
    for (const a of DISCARD_ACTIONS) x.push(Number(ds?.callbackAction === a));
    const building = ds ? p.hand.filter((c) => c.uid === ds.excludeCardUid || c.uid === ds.callbackData.buildCardUid2 || ds.excludeCardUids?.includes(c.uid)).map((c) => c.defId) : [];
    pushCounts(x, [...new Set(building)]);
    const bs = g.phase === "build" || g.phase === "dualConstruction" ? g.buildState : null;
    for (const a of BUILD_ACTIONS) x.push(Number(bs?.action === a));
    x.push(bs ? Math.min(bs.costReduction, 10) / 10 : 0, bs ? bs.drawAfterBuild / 5 : 0);
    const ps = g.phase === "payday" ? g.paydayState?.playerStates[pid] : void 0;
    x.push(
      Number(ps?.step === "payday"),
      Number(ps?.step === "cleanup"),
      Number(ps?.needsSelling ?? false),
      ps ? ps.totalWage / 30 : 0,
      ps ? Math.max(0, ps.totalWage - p.money) / 30 : 0
    );
    const sold = (ps?.selectedBuildingIndices ?? []).map((i) => p.buildings[i]?.card.defId).filter(Boolean);
    pushCounts(x, sold);
    x.push(sold.reduce((s, id) => s + getCardDef(id).vp, 0) / 30);
    const defs = p.buildings.map((b) => getCardDef(b.card.defId));
    x.push(
      defs.filter((d) => d.tags.includes("farm")).length / 3,
      defs.filter((d) => d.tags.includes("factory")).length / 2,
      defs.filter((d) => d.unsellable).length / 4,
      p.buildings.length / 6,
      Number(p.hand.length === 0),
      Math.max(0, p.workers - p.robotWorkers) / 5,
      getWagePerWorker(g.round) * Math.max(0, p.workers - p.robotWorkers) / 30
    );
    return x;
  }
  /**
   * Web の CPU（bots.ts）の手。乱数は相手用の系列に差し替える。
   * 選択の途中で、Web の CPU が研究側の合法手にない手（選び直し：一度選んでから外す、など）を選んだときは、
   * 試しの状態の上で Web の CPU を確定（confirm*）の直前まで進め、その確定の選択を研究側の合法手でたどる
   * （xhigh レビュー 2026-12-14：給料日の売却で Web の CPU と勝者が変わる例）。それでも合わなければ一様に選び、
   * baselineFallbacks に数える（候補の数によらない）。cpuRedirects は先読みでそろえた回数。
   */
  choose(strategy) {
    const candidates = this.legal();
    if (strategy === "random") return Math.floor(random(this.opponent) * candidates.length);
    const find = (name, arg) => candidates.findIndex((c) => c.move[0] === name && c.move[1] === arg);
    const plan = this.cpuPlan;
    if (plan && plan.actor === this.actor && plan.phase === this.state.phase) {
      const index2 = this.follow(plan.target, find);
      if (index2 !== -1) {
        if (candidates[index2].move[0].startsWith("confirm")) this.cpuPlan = void 0;
        return index2;
      }
    }
    this.cpuPlan = void 0;
    const decide2 = (state) => withMathRandom(() => random(this.opponent), () => decideCPUMove(clonePlain(state), String(this.actor), strategy));
    const choice = decide2(this.state);
    let index = find(choice?.moveName, choice?.args[0]);
    const selecting = ["discard", "payday", "cleanup", "dualConstruction"].includes(this.state.phase) && choice !== null && !choice.moveName.startsWith("confirm");
    if (index !== -1 && !selecting) return index;
    const target = this.cpuSelection(decide2, choice ? [choice.moveName, choice.args[0]] : void 0);
    if (target) {
      const direct = index;
      index = this.follow(target, find);
      if (index !== -1) {
        if (index !== direct) this.cpuRedirects++;
        if (!candidates[index].move[0].startsWith("confirm"))
          this.cpuPlan = { actor: this.actor, phase: this.state.phase, target };
        return index;
      }
    }
    this.baselineFallbacks++;
    return Math.floor(random(this.opponent) * candidates.length);
  }
  /** 確定の選択 target に向けた次の手（全部選んだら確定）。合法手になければ -1。 */
  follow(target, find) {
    const picked = this.selection(this.state);
    if (picked.length === target.length && target.every((i) => picked.includes(i)))
      return find("confirm" + this.confirmName());
    if (picked.some((i) => !target.includes(i))) return -1;
    for (const i of target) {
      if (picked.includes(i)) continue;
      const index = find(this.toggleName(), i);
      if (index !== -1) return index;
    }
    return -1;
  }
  toggleName() {
    const g = this.state;
    if (g.phase === "dualConstruction") return "toggleDualCard";
    if (g.phase === "payday" && g.paydayState?.playerStates[this.actor].step === "payday") return "togglePaydaySell";
    return "toggleDiscard";
  }
  confirmName() {
    const g = this.state;
    if (g.phase === "dualConstruction") return "DualConstruction";
    if (g.phase === "payday" && g.paydayState?.playerStates[this.actor].step === "payday") return "PaydaySell";
    return "Discard";
  }
  /** 選択中の番号（地球建設は選んだ順）。 */
  selection(g) {
    if (g.phase === "dualConstruction") return [...g.dualConstructionState.selectedCardIndices];
    const ps = g.paydayState?.playerStates[this.actor];
    if (g.phase === "payday" && ps?.step === "payday") return [...ps.selectedBuildingIndices];
    if (ps?.step === "cleanup") return [...ps.selectedIndices];
    const cs = g.cleanupState?.playerStates[this.actor];
    if (cs) return [...cs.selectedIndices];
    return [...g.discardState?.selectedIndices ?? []];
  }
  /** 試しの状態で Web の CPU を確定の直前まで進め、確定する選択を返す（選択の局面でなければ undefined）。 */
  cpuSelection(decide2, first) {
    if (!["discard", "payday", "cleanup", "dualConstruction"].includes(this.state.phase) || !first) return void 0;
    const trial = clonePlain({ ...this.state, log: [], stats: void 0 });
    let move = first;
    for (let k = 0; k < 64 && move; k++) {
      if (move[0].startsWith("confirm")) return this.selection(trial);
      if (!this.execute(trial, move, false)) return void 0;
      const next = decide2(trial);
      move = next ? [next.moveName, next.args[0]] : void 0;
    }
    return void 0;
  }
  step(index) {
    if (!Number.isInteger(index) || index < 0 || this.done) throw new Error("Illegal action index");
    const candidate = this.legal()[index];
    if (!candidate) throw new Error("Illegal action index");
    this.commitMove(candidate.move);
  }
  /** Web で受け付けた手を打ち直す（Web 用に足した口。step() と同じ処理で、混ぜ直しの追跡も続ける）。 */
  replayAcceptedMove(move) {
    if (this.done || !Object.prototype.hasOwnProperty.call(MOVES, move[0]) || move[0].startsWith("debug_"))
      throw new Error("Invalid recorded move");
    this.commitMove(move);
  }
  commitMove(move) {
    if (++this.steps > MAX_STEPS) throw new Error("Step limit: " + this.diagnostic());
    const before = this.track ? this.beforeStep(move) : void 0;
    if (!this.execute(this.state, move, true))
      throw new Error("Legal probe and commit disagreed: " + this.diagnostic());
    if (before) this.trackReshuffle(before);
    Object.assign(this.state, clonePlain(this.state));
    this.candidates = void 0;
    if (this.keepLog) this.actions.push(move);
    else this.state.log.length = 0;
  }
  beforeStep(move) {
    const g = this.state;
    const selected = move[0] === "confirmDiscard" ? this.selection(g) : [];
    const hand = g.players[this.actor].hand;
    return {
      actor: this.actor,
      deck: g.deck,
      discard: new Map(g.discard.map((c) => [c.uid, c.defId])),
      hands: [0, 1, 2, 3].map((s) => new Map(g.players[s].hand.filter((c) => !isConsumable(c)).map((c) => [c.uid, c.defId]))),
      confirmed: selected.map((i) => hand[i]).filter((c) => c && !isConsumable(c)).map((c) => c.uid)
    };
  }
  trackReshuffle(before) {
    const g = this.state;
    if (g.deck !== before.deck) {
      const placed = /* @__PURE__ */ new Set();
      for (const s of [0, 1, 2, 3]) {
        for (const c of g.players[s].hand) placed.add(c.uid);
        for (const b of g.players[s].buildings) placed.add(b.card.uid);
      }
      const after = new Set(g.discard.map((c) => c.uid));
      const byUid = new Map(before.discard);
      for (let s = 0; s < 4; s++)
        for (const [uid2, defId] of before.hands[s]) {
          const gone = !placed.has(uid2) && !after.has(uid2);
          if (gone || s === before.actor && before.confirmed.includes(uid2)) byUid.set(uid2, defId);
        }
      for (const uid2 of after) byUid.delete(uid2);
      const old = [0, 1, 2, 3].map((s) => g.players[s].hand.filter((c) => !isConsumable(c) && !byUid.has(c.uid)).length);
      this.reshuffle = { byUid, drawn: [0, 1, 2, 3].map(() => /* @__PURE__ */ new Set()), old };
      this.reshuffleCount++;
    }
    if (!this.reshuffle) return;
    for (let s = 0; s < 4; s++) {
      const hand = g.players[s].hand;
      for (const c of hand) if (this.reshuffle.byUid.has(c.uid)) this.reshuffle.drawn[s].add(c.uid);
      this.reshuffle.old[s] = Math.min(this.reshuffle.old[s], hand.filter((c) => !isConsumable(c)).length);
    }
    if (g.deck.some((c) => !this.reshuffle.byUid.has(c.uid))) this.reshuffleMismatch++;
  }
  /** 決定化：行動席から見える情報（観測、公開の履歴＝混ぜ直した札の種類、自分の引き）と rng だけで、見えない部分
   * （相手の手札の建物と並び、山札、配牌と相手の乱数、UID）を引き直した複製。相手の保留中の選択は消す。
   * DeterminizeError は矛盾（探索は方策の手に戻る）。 */
  determinize(rng) {
    const actor = this.actor;
    const copy = this.clone();
    const g = copy.state;
    const remaining = /* @__PURE__ */ new Map();
    for (const d of getDeckDefs("mecenat")) remaining.set(d.id, (remaining.get(d.id) ?? 0) + d.copies);
    const take = (defId) => {
      const n = (remaining.get(defId) ?? 0) - 1;
      if (n < 0) throw new DeterminizeError("card count below zero: " + defId);
      remaining.set(defId, n);
    };
    for (const c of g.players[actor].hand) if (!isConsumable(c)) take(c.defId);
    for (const c of g.discard) take(c.defId);
    for (const s of [0, 1, 2, 3]) for (const b of g.players[s].buildings) take(b.card.defId);
    for (const w of g.publicWorkplaces) if (w.fromBuildingDefId) take(w.fromBuildingDefId);
    const sorted = (counts) => {
      const list = [];
      for (const [defId, n] of [...counts].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
        for (let i = 0; i < n; i++) list.push(defId);
      return list;
    };
    const shuffled = (list) => {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random(rng) * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    };
    let next = 0;
    const card = (defId) => ({ uid: "d" + next++, defId });
    const deckSize = g.deck.length;
    let deck;
    const forced = /* @__PURE__ */ new Map();
    if (this.reshuffle) {
      const cap = /* @__PURE__ */ new Map();
      for (const defId of this.reshuffle.byUid.values()) cap.set(defId, (cap.get(defId) ?? 0) + 1);
      for (const uid2 of this.reshuffle.drawn[actor]) {
        const defId = this.reshuffle.byUid.get(uid2);
        cap.set(defId, cap.get(defId) - 1);
      }
      const candidates = /* @__PURE__ */ new Map();
      for (const [defId, n] of cap) {
        const k = Math.min(n, remaining.get(defId) ?? 0);
        if (k > 0) candidates.set(defId, k);
      }
      const fromR = shuffled(sorted(candidates));
      deck = fromR.splice(0, deckSize);
      if (deck.length < deckSize) throw new DeterminizeError("too few reshuffled candidates for the deck");
      for (const defId of deck) take(defId);
      for (let offset = 1; offset < 4; offset++) {
        const seat = (actor + offset) % 4;
        const buildings = g.players[seat].hand.filter((c) => !isConsumable(c)).length;
        const need = Math.max(0, buildings - this.reshuffle.old[seat]);
        const picked = fromR.splice(0, need);
        if (picked.length < need) throw new DeterminizeError("too few reshuffled candidates for the hands");
        for (const defId of picked) take(defId);
        forced.set(seat, picked);
      }
    } else deck = [];
    const pool = shuffled(sorted(remaining));
    if (!this.reshuffle) deck = pool.splice(0, deckSize);
    if (deck.length < deckSize) throw new DeterminizeError("too few unseen cards for the deck");
    g.deck = deck.map(card);
    for (let offset = 1; offset < 4; offset++) {
      const p = g.players[(actor + offset) % 4];
      const consumables = p.hand.filter(isConsumable).length;
      const fixed = forced.get((actor + offset) % 4) ?? [];
      const buildings = [...fixed, ...pool.splice(0, p.hand.length - consumables - fixed.length)];
      if (buildings.length < p.hand.length - consumables) throw new DeterminizeError("too few unseen cards for the hands");
      p.hand = shuffled([...buildings, ...Array(consumables).fill(CONSUMABLE_ID)]).map(card);
      const pid = String((actor + offset) % 4);
      const payday = g.paydayState?.playerStates[pid];
      if (payday) {
        payday.selectedIndices = [];
        payday.selectedBuildingIndices = [];
      }
      const cleanup = g.cleanupState?.playerStates[pid];
      if (cleanup) cleanup.selectedIndices = [];
    }
    g.playerNames = { 0: "P1", 1: "P2", 2: "P3", 3: "P4" };
    g.consumableCounter = 0;
    g.finalScores = null;
    g.dealRuntime = { rng: Math.floor(random(rng) * 4294967296) >>> 0, uid: 1e7 };
    copy.opponent.rng = Math.floor(random(rng) * 4294967296) >>> 0;
    copy.opponent.uid = 1e7;
    return copy;
  }
  /** 状態全体の独立な複製（真の状態を含む。決定化と探索の中だけで使う）。ログ・統計・表示用の情報は持たない。
   * 混ぜ直しの追跡は持たない（世界の中では決定化し直さない）。 */
  clone() {
    const copy = Object.create(_MecenatMatch.prototype);
    const state = clonePlain({
      ...this.state,
      log: [],
      stats: void 0,
      learnedMatch: void 0,
      lastPlacementEvent: null
    });
    Object.assign(copy, {
      state,
      opponent: { ...this.opponent },
      current: this.current,
      candidates: void 0,
      steps: this.steps,
      actions: [],
      initialSeat: this.initialSeat,
      baselineFallbacks: 0,
      cpuRedirects: 0,
      cpuPlan: void 0,
      reshuffle: void 0,
      reshuffleMismatch: 0,
      reshuffleCount: 0,
      track: false,
      seed: this.seed,
      keepLog: false
    });
    return copy;
  }
  /** 順位は Web の calculateScores の順（同点は開始席に近い席が上、グローリー r2 以降と同じ裁定）。 */
  result() {
    if (!this.done) throw new Error("Match still running");
    const scores = this.state.finalScores;
    const points = [...scores].sort((a, b) => a.playerIndex - b.playerIndex).map((s) => s.score);
    const distance = (seat) => (seat - this.state.startPlayer + 4) % 4;
    const order = [0, 1, 2, 3].sort((a, b) => points[b] - points[a] || distance(a) - distance(b));
    const ranks = [0, 0, 0, 0];
    order.forEach((seat, place) => {
      ranks[seat] = place + 1;
    });
    const winners = ranks.map((rank) => rank === 1);
    const rewards = ranks.map((rank) => (2.5 - rank) / 1.5);
    return {
      points,
      ranks,
      winners,
      rewards,
      steps: this.steps,
      startSeat: this.initialSeat,
      baselineFallbacks: this.baselineFallbacks,
      cpuRedirects: this.cpuRedirects
    };
  }
};
function observationSize() {
  const C = CARDS.length;
  return 7 + PHASES.length + 2 * C + 4 * (10 + 2 * C) + 1 + 2 * C + PUBLIC_WORKPLACES.length * 5 + C + 2 + DISCARD_ACTIONS.length + C + BUILD_ACTIONS.length + 2 + 5 + C + 1 + 7;
}

// policy.ts
var MOVE_DIM = 12;
var TARGET_DIM = 20;
var FEATURE_DIM = MOVE_DIM + TARGET_DIM + 1;
function tensor(spec, name, size) {
  const b64 = spec.tensors[name];
  if (b64 === void 0) throw new Error(`Missing tensor ${name}`);
  const bytes = Uint8Array.from(atob(b64), (char) => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  if (bytes.length !== size * 4) throw new Error(`Tensor ${name} has ${bytes.length / 4} values, expected ${size}`);
  const out = new Float64Array(size);
  for (let i = 0; i < size; i++) out[i] = view.getFloat32(i * 4, true);
  return out;
}
function loadNet(spec) {
  if (spec.ensemble) {
    if (spec.ensemble.length < 2) throw new Error("An ensemble needs at least two members");
    const members = spec.ensemble.map((m) => {
      if (m.ensemble) throw new Error("Nested ensembles are not supported");
      return loadNet(m);
    });
    if (members.some((m) => m.inputSize !== members[0].inputSize)) throw new Error("Ensemble members differ in input size");
    return { ...members[0], spec, members };
  }
  const n = spec.input_size, w = spec.width;
  if (!Number.isInteger(n) || !Number.isInteger(w) || n <= 0 || w <= 0) throw new Error("Invalid network shape");
  const arch = spec.arch ?? "dot";
  if (arch !== "dot" && arch !== "joint") throw new Error(`Unknown policy arch ${arch}`);
  const e0w = tensor(spec, "encoder.0.weight", w * n);
  const e0t = new Float64Array(n * w);
  for (let i = 0; i < w; i++) for (let j = 0; j < n; j++) e0t[j * w + i] = e0w[i * n + j];
  return {
    inputSize: n,
    width: w,
    e0t,
    e0b: tensor(spec, "encoder.0.bias", w),
    e2w: tensor(spec, "encoder.2.weight", w * w),
    e2b: tensor(spec, "encoder.2.bias", w),
    move: tensor(spec, "move.weight", 32 * MOVE_DIM),
    target: tensor(spec, "target.weight", 128 * TARGET_DIM),
    a0w: tensor(spec, "actions.0.weight", w * FEATURE_DIM),
    a0b: tensor(spec, "actions.0.bias", w),
    a2w: tensor(spec, "actions.2.weight", w * w),
    a2b: tensor(spec, "actions.2.bias", w),
    vw: tensor(spec, "value.weight", w),
    vb: tensor(spec, "value.bias", 1)[0],
    joint: arch === "joint" ? {
      sw: tensor(spec, "joint_state.weight", w * w),
      sb: tensor(spec, "joint_state.bias", w),
      ow: tensor(spec, "joint_out.weight", w),
      ob: tensor(spec, "joint_out.bias", 1)[0],
      s: new Float64Array(w)
    } : null,
    h1: new Float64Array(w),
    state: new Float64Array(w),
    f: new Float64Array(FEATURE_DIM),
    t1: new Float64Array(w),
    t2: new Float64Array(w),
    actionCache: /* @__PURE__ */ new Map(),
    spec,
    members: null
  };
}
function dense(w, b, x, out, tanh) {
  const rows = out.length, cols = x.length;
  for (let i = 0; i < rows; i++) {
    let s = b[i];
    const o = i * cols;
    for (let j = 0; j < cols; j++) s += w[o + j] * x[j];
    out[i] = tanh ? Math.tanh(s) : s;
  }
}
function forward(net, x, candidates) {
  if (net.members) {
    const logits2 = new Array(candidates.length).fill(0);
    let value2 = 0;
    for (const m of net.members) {
      const r = forward(m, x, candidates);
      for (let i = 0; i < logits2.length; i++) logits2[i] += r.logits[i];
      value2 += r.value;
    }
    const k = net.members.length;
    return { logits: logits2.map((l) => l / k), value: value2 / k };
  }
  const w = net.width, n = Math.min(net.inputSize, x.length);
  if (x.length < net.inputSize) throw new Error("Observation shorter than the policy input");
  const h1 = net.h1;
  h1.set(net.e0b);
  for (let j = 0; j < n; j++) {
    const v = x[j];
    if (v === 0) continue;
    const o = j * w;
    for (let i = 0; i < w; i++) h1[i] += net.e0t[o + i] * v;
  }
  for (let i = 0; i < w; i++) h1[i] = Math.tanh(h1[i]);
  dense(net.e2w, net.e2b, h1, net.state, true);
  const scale = 1 / Math.sqrt(w), f = net.f, state = net.state, joint = net.joint;
  if (joint) dense(joint.sw, joint.sb, state, joint.s, false);
  const logits = [];
  for (const c of candidates) {
    const mv = c[0], tg = c[1];
    if (!(mv >= 0 && mv < 32 && tg >= 0 && tg < 128)) throw new Error("Candidate index out of range");
    const key = `${mv},${tg},${c[2]}`;
    let t2 = net.actionCache.get(key);
    if (!t2) {
      for (let k = 0; k < MOVE_DIM; k++) f[k] = net.move[mv * MOVE_DIM + k];
      for (let k = 0; k < TARGET_DIM; k++) f[MOVE_DIM + k] = net.target[tg * TARGET_DIM + k];
      f[FEATURE_DIM - 1] = c[2];
      dense(net.a0w, net.a0b, f, net.t1, true);
      dense(net.a2w, net.a2b, net.t1, net.t2, false);
      t2 = Float64Array.from(net.t2);
      net.actionCache.set(key, t2);
    }
    let s = 0;
    for (let k = 0; k < w; k++) s += t2[k] * state[k];
    let logit = s * scale;
    if (joint) {
      let j = joint.ob;
      for (let k = 0; k < w; k++) j += joint.ow[k] * Math.tanh(joint.s[k] + t2[k]);
      logit += j;
    }
    logits.push(logit);
  }
  let value = net.vb;
  for (let k = 0; k < w; k++) value += net.vw[k] * state[k];
  return { logits, value };
}
function decide(net, x, candidates, rng) {
  const { logits, value } = forward(net, x, candidates);
  let max = -Infinity, best = 0;
  for (let i = 0; i < logits.length; i++) if (logits[i] > max) {
    max = logits[i];
    best = i;
  }
  let total = 0;
  for (const l of logits) total += Math.exp(l - max);
  const logZ = max + Math.log(total);
  let index = best;
  if (rng) {
    let u = rng() * total;
    index = logits.length - 1;
    for (let i = 0; i < logits.length; i++) {
      u -= Math.exp(logits[i] - max);
      if (u < 0) {
        index = i;
        break;
      }
    }
  }
  return { index, logProb: logits[index] - logZ, value };
}

// mecenat/search.ts
function rollout(world, move, net, actor) {
  const game = world.clone();
  game.step(move);
  while (!game.done) {
    const view = game.observation();
    game.step(decide(net, view.x, view.a, null).index);
  }
  return game.result().rewards[actor];
}
function searchDecide(match, net, options, rng) {
  const frame = match.observation();
  const plain = decide(net, frame.x, frame.a, null);
  const phases = options.phases ?? ["work"];
  if (frame.a.length < 2 || !phases.includes(match.state.phase)) return { ...plain, searched: false };
  const actor = match.actor;
  let considered = frame.a.map((_, i) => i);
  if (options.topk && options.topk < frame.a.length) {
    const { logits } = forward(net, frame.x, frame.a);
    considered = considered.sort((i, j) => logits[j] - logits[i] || i - j).slice(0, options.topk);
    if (!considered.includes(plain.index)) considered[considered.length - 1] = plain.index;
  }
  const samples = frame.a.map(() => []);
  const margin = options.margin ?? 0;
  const prunes = (w) => margin > 0 && w > 0 && (w === options.minWorlds || !!options.stages?.includes(w));
  const gain = (i) => samples[i].reduce((s, v, w) => s + v - samples[plain.index][w], 0) / samples[i].length;
  let rollouts = 0;
  for (let w = 0; w < options.worlds; w++) {
    if (prunes(w)) {
      considered = considered.filter((i) => i === plain.index || gain(i) > 1e-9);
      if (considered.length < 2) break;
    }
    let world;
    try {
      world = match.determinize(rng);
    } catch (error) {
      if (error instanceof DeterminizeError) return { ...plain, searched: false, fallback: "determinize" };
      throw error;
    }
    for (const i of considered) {
      samples[i].push(rollout(world, i, net, actor));
      rollouts++;
    }
  }
  let best = plain.index;
  const pairs = (i) => samples[i].map((v, w) => v - samples[plain.index][w]);
  if (margin > 0) {
    let bestGain = 0;
    for (const i of considered) {
      if (i === plain.index) continue;
      const d = pairs(i);
      if (d.length < 2) continue;
      const mean = d.reduce((s, v) => s + v, 0) / d.length;
      const se = Math.sqrt(d.reduce((s, v) => s + (v - mean) ** 2, 0) / (d.length - 1) / d.length);
      if (mean > margin * se && mean > 1e-9 && mean > bestGain) {
        bestGain = mean;
        best = i;
      }
    }
  } else {
    const mean = (i) => samples[i].reduce((s, v) => s + v, 0) / samples[i].length;
    for (const i of considered) if (samples[i].length && mean(i) > mean(best)) best = i;
  }
  const gainN = frame.a.map((_, i) => Math.min(samples[i].length, samples[plain.index].length));
  const gains = frame.a.map((_, i) => gainN[i] ? pairs(i).slice(0, gainN[i]).reduce((s, v) => s + v, 0) / gainN[i] : null);
  const gainSe = frame.a.map((_, i) => {
    if (gainN[i] < 2) return null;
    const d = pairs(i).slice(0, gainN[i]), m = gains[i];
    return Math.sqrt(d.reduce((s, v) => s + (v - m) ** 2, 0) / (gainN[i] - 1) / gainN[i]);
  });
  const value = samples[best].reduce((s, v) => s + v, 0) / Math.max(samples[best].length, 1);
  return { index: best, logProb: 0, value, searched: true, policyIndex: plain.index, gains, gainSe, gainN, rollouts };
}
export {
  DeterminizeError,
  MecenatMatch,
  decide,
  forward,
  loadNet,
  rollout,
  searchDecide
};
