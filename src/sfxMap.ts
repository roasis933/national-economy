// ============================================================
// sfxMap.ts – どのカード（職場）にどの系統の音を鳴らすかの対応表（ここ1か所だけ）
// 音のファイルは public/audio/sfx/card_<系統>.mp3（scripts/build-sfx.py で作る）
// ============================================================
import { CONSUMABLE_DEF_ID } from './cards';

export type CardSfxFamily =
    | 'build' | 'factory' | 'mine' | 'school' | 'shop' | 'cafe' | 'theater'
    | 'farm' | 'fire' | 'office' | 'house' | 'rail' | 'monument' | 'automaton' | 'crowd';

export const CARD_SFX_FAMILIES: CardSfxFamily[] = [
    'build', 'factory', 'mine', 'school', 'shop', 'cafe', 'theater',
    'farm', 'fire', 'office', 'house', 'rail', 'monument', 'automaton', 'crowd',
];

/** カード（建物）の id → 音の系統 */
export const CARD_SFX_BY_DEF: Record<string, CardSfxFamily> = {
    // --- 基本カード ---
    farm: 'farm',
    slash_burn: 'fire',
    coffee_shop: 'cafe',
    design_office: 'office',
    factory: 'factory',
    construction_co: 'build',
    warehouse: 'house',
    law_office: 'office',
    orchard: 'farm',
    company_housing: 'house',
    real_estate: 'office',
    pioneer: 'build',
    restaurant: 'cafe',
    large_farm: 'farm',
    agri_coop: 'farm',
    general_contractor: 'build',
    steel_mill: 'factory',
    mansion: 'house',
    chemical_plant: 'factory',
    labor_union: 'crowd',
    auto_factory: 'factory',
    headquarters: 'office',
    dual_construction: 'build',
    railroad: 'rail',
    // --- 栄光（拡張）カード ---
    gl_relic: 'monument',
    gl_village: 'farm',
    gl_colonist: 'build',
    gl_studio: 'factory',
    gl_steam_factory: 'factory',
    gl_poultry_farm: 'farm',
    gl_skyscraper: 'build',
    gl_game_cafe: 'cafe',
    gl_cotton_farm: 'farm',
    gl_museum: 'theater',
    gl_monument: 'monument',
    gl_consumers_coop: 'shop',      // 消費者組合：お店の仲間として扱う
    gl_automaton: 'automaton',
    gl_coal_mine: 'mine',
    gl_modernism_construction: 'build',
    gl_theater: 'theater',
    gl_guild_hall: 'office',        // ギルドホール：組合の事務所として判子の音
    gl_ivory_tower: 'monument',
    gl_refinery: 'factory',
    gl_teleporter: 'build',
    gl_revolution_square: 'crowd',
    gl_harvest_festival: 'farm',
    gl_tech_exhibition: 'monument',
    gl_greenhouse: 'farm',
    gl_temple_of_purification: 'monument',
    gl_locomotive_factory: 'factory',
    // --- メセナ（全27種） ---
    mc_potato_field: 'farm',
    mc_cafeteria: 'cafe',
    mc_ironworks: 'factory',
    mc_cemetery: 'monument',
    mc_shrine_carpenter: 'build',
    mc_old_town: 'house',
    mc_architecture_firm: 'build',
    mc_vegetable_garden: 'farm',
    mc_food_factory: 'factory',
    mc_lottery: 'shop',
    mc_fish_farm: 'farm',
    mc_accounting_office: 'office',
    mc_tourist_ranch: 'farm',
    mc_research_lab: 'school',
    mc_train_station: 'rail',
    mc_prefab_builder: 'build',
    mc_earth_construction: 'build',
    mc_brewery: 'cafe',
    mc_botanical_garden: 'farm',
    mc_shipyard: 'factory',
    mc_industrial_park: 'factory',
    mc_museum: 'theater',
    mc_amusement_park: 'theater',
    mc_export_port: 'shop',
    mc_petrochemical_complex: 'factory',
    mc_investment_bank: 'office',
    mc_cathedral: 'monument',
    // --- TOKYO（全28種） ---
    tk_nerima_farm: 'farm',
    tk_jiro: 'cafe',
    tk_soba: 'cafe',
    tk_shimokitazawa: 'build',
    tk_info_leak: 'office',
    tk_ota_factory: 'factory',
    tk_toyosu: 'farm',
    tk_shibuya_scramble: 'crowd',
    tk_nagatacho: 'office',
    tk_akihabara: 'shop',
    tk_kasumigaseki: 'office',
    tk_yamanote: 'rail',
    tk_roppongi: 'office',
    tk_towaman: 'build',
    tk_yoyogi: 'farm',
    tk_tsukiji: 'shop',
    tk_keihin: 'factory',
    tk_marunouchi: 'build',
    tk_kabukicho: 'theater',
    tk_shibuya_startup: 'factory',
    tk_bigsight: 'crowd',
    tk_ginza: 'shop',
    tk_haneda: 'rail',
    tk_ueno_zoo: 'farm',
    tk_shutoko: 'rail',
    tk_azabudai: 'monument',
    tk_skytree: 'monument',
    tk_tokyo_tower: 'monument',
};

/** 公共の職場（最初からある職場・ラウンドで増える職場）の id → 音の系統 */
export const WORKPLACE_SFX_BY_ID: Record<string, CardSfxFamily> = {
    quarry: 'mine',
    mine: 'mine',
    school: 'school',
    carpenter: 'build',
    ruins: 'monument',
    shinjuku: 'rail',
    stall: 'shop',
    market: 'shop',
    high_school: 'school',
    supermarket: 'shop',
    university: 'school',
    dept_store: 'shop',
    vocational: 'school',
    expo: 'shop',
};

/** カードの id から音の系統を引く（消費財や伏せたカードは音なし） */
export function cardSfxFamily(defId: string | undefined | null): CardSfxFamily | null {
    if (!defId || defId === CONSUMABLE_DEF_ID || defId === 'HIDDEN') return null;
    return CARD_SFX_BY_DEF[defId] ?? null;
}

/** 公共職場から音の系統を引く。売却された建物はカードの id で引く。
 *  追加の大工は "carpenter_2 " のように番号と空白が付くので取り除く。 */
export function workplaceSfxFamily(wp: { id: string; fromBuildingDefId?: string } | undefined | null): CardSfxFamily | null {
    if (!wp) return null;
    if (wp.fromBuildingDefId) return cardSfxFamily(wp.fromBuildingDefId);
    const base = wp.id.trim().replace(/_\d+$/, '');
    return WORKPLACE_SFX_BY_ID[base] ?? null;
}
