// ============================================================
// tokyoTypes.ts — ナショナルエコノミー：TOKYO 独立型定義
// 既存コア8ファイルには一切依存・干渉しない完全独立モジュール
// ============================================================

export type TokyoCardTag = 'farm' | 'factory';

export interface TokyoCardDef {
    id: string;
    name: string;
    shortName?: string;
    cost: number;
    vp: number;
    copies: number;
    tags: TokyoCardTag[];
    unsellable: boolean;
    /** 無料建設（タワマン再開発など）の対象外か */
    noFreeBuild?: boolean;
    effectText: string;
    /** フレーバー・東京ネタの一言タグ */
    flavorTag?: string;
    /** 看板の壊れカードかどうか（図鑑や演出用） */
    featured?: boolean;
    image: string;
}

export interface TokyoCard {
    uid: string;
    defId: string;
}

export interface TokyoBuildingSlot {
    card: TokyoCard;
    workerPlaced: boolean;
    /** 六本木ヒルズで買収した直後のラウンド（使用不可・山手線回収不可） */
    boughtThisRound?: boolean;
}

export interface TokyoWorkplace {
    id: string;
    name: string;
    effectText: string;
    multipleAllowed: boolean;
    workers: number[];
    specialEffect: string;
    addedAtRound: number;
    fromBuilding: boolean;
    fromBuildingDefId?: string;
    fromBuildingUid?: string;
}

export interface TokyoDiscardState {
    count: number;
    reason: string;
    selectedIndices: number[];
    callbackAction: string;
    callbackData: Record<string, number | string>;
    excludeCardUid?: string;
    excludeCardUids?: string[];
}

export interface TokyoBuildSelectState {
    costReduction: number;
    action: string; // 'build' | 'tk_shimokitazawa'
    selectedCardIndex?: number | null;
}

export interface TokyoDualConstructionState {
    selectedCardIndices: number[];
}

export interface TokyoShinjukuState {
    revealedCards: TokyoCard[];
}

export interface TokyoKasumigasekiTarget {
    ownerPid: string;
    buildingIndex: number;
    defId: string;
    cardName: string;
}

export interface TokyoKasumigasekiState {
    targets: TokyoKasumigasekiTarget[];
}

export interface TokyoYamanoteState {
    eligibleBuildingIndices: number[];
}

export interface TokyoRoppongiOption {
    workplaceId: string;
    defId: string;
    name: string;
    vp: number;
    price: number;
}

export interface TokyoRoppongiState {
    options: TokyoRoppongiOption[];
}

export interface TokyoTowamanState {
    eligibleDemolishIndices: number[];
    selectedDemolishIndex: number | null;
}

export type TokyoSettlementStep = 'payday' | 'cleanup' | 'done';

export interface TokyoPaydayPlayerState {
    step: TokyoSettlementStep;
    totalWage: number;
    wageDiscountApplied: number;
    needsSelling: boolean;
    selectedBuildingIndices: number[];
    excessCount: number;
    selectedIndices: number[];
    confirmed: boolean;
}

export interface TokyoPaydayState {
    wagePerWorker: number;
    playerStates: { [pid: string]: TokyoPaydayPlayerState };
    currentPlayerIndex: number;
    totalWage: number;
    selectedBuildingIndices: number[];
}

export interface TokyoPlayerState {
    hand: TokyoCard[];
    money: number;
    workers: number;
    availableWorkers: number;
    buildings: TokyoBuildingSlot[];
    unpaidDebts: number;
    maxHandSize: number;
    maxWorkers: number;
    /** Board.tsx 共通UI互換フィールド */
    vpTokens: number;
    robotWorkers: number;
    /** 山手線（コピー・公共化含む）を今ラウンド既に使用したか */
    yamanoteUsedThisRound: boolean;
    /** 渋谷スタートアップの今ラウンド賃金軽減額（最大$6） */
    wageDiscountThisRound: number;
    /** R6終了時点で労働者が5人だったか（麻布台ヒルズ追加点用） */
    hadFiveWorkersAtR6End: boolean;
    /** 情報流出で他プレイヤーに公開中の手札UID */
    revealedHandUids: string[];
}

export interface TokyoBuildingVPDetail {
    name: string;
    baseVP: number;
    bonusVP: number;
}

export interface TokyoScoreBreakdown {
    buildingVP: number;
    moneyVP: number;
    debtVP: number;
    bonusVP: number;
    total: number;
    buildingDetails: TokyoBuildingVPDetail[];
    rawDebts: number;
    exemptedDebts: number;
    hasNagatacho: boolean;
}

export interface TokyoPlayerRoundStat {
    round: number;
    money: number;
    currentVP: number;
    vp?: number;
    buildingsCount: number;
    workers: number;
    debts: number;
    handCount: number;
}

export interface TokyoStats {
    players: { [pid: string]: TokyoPlayerRoundStat[] };
}

export interface TokyoTelemetry {
    totalActions: number;
    publicSoldUses: number;
    universityUsesR6: number;
    universityUsesR7Plus: number;
    shinjukuUses: number;
    kasumigasekiUses: number;
    yamanoteUses: number;
    roppongiBuyouts: number;
    roppongiTotalVP: number;
    roppongiTotalPaid: number;
    roppongiFallbacks: number;
    towamanUses: number;
    towamanTotalBeforeVP: number;
    towamanTotalAfterVP: number;
    shibuyaScrambleUses: number;
    infoLeakUses: number;
    minHouseholdSeen: number;
}

export interface TokyoInfoLeakBanner {
    round: number;
    playerId: string;
    cardDefIds: string[];
}

export interface TokyoPlacementEvent {
    seq: number;
    playerId: string;
    moveName: 'placeWorker' | 'placeWorkerOnBuilding';
    targetId: string;
    label: string;
}

export type TokyoPhase =
    | 'work'
    | 'discard'
    | 'build'
    | 'dualConstruction'
    | 'shinjuku'
    | 'kasumigaseki'
    | 'yamanote'
    | 'roppongi'
    | 'towaman'
    | 'payday'
    | 'gameEnd';

export interface TokyoPendingPlacement {
    pid: string;
    kind: 'public' | 'building';
    workplaceId?: string;
    buildingUid?: string;
    yamanoteMarked?: boolean;
}

export interface TokyoGameState {
    version: 'tokyo';
    dealRuntime?: { rng: number; uid: number };
    seed?: number;
    players: { [key: string]: TokyoPlayerState };
    playerNames: Record<string, string>;
    publicWorkplaces: TokyoWorkplace[];
    household: number;
    round: number;
    phase: TokyoPhase;
    startPlayer: number;
    initialStartPlayer: number;
    deck: TokyoCard[];
    discard: TokyoCard[];
    consumableCounter: number;
    numPlayers: number;

    discardState: TokyoDiscardState | null;
    buildState: TokyoBuildSelectState | null;
    dualConstructionState: TokyoDualConstructionState | null;
    shinjukuState: TokyoShinjukuState | null;
    designOfficeState: TokyoShinjukuState | null;
    cleanupState: null;
    kasumigasekiState: TokyoKasumigasekiState | null;
    yamanoteState: TokyoYamanoteState | null;
    roppongiState: TokyoRoppongiState | null;
    towamanState: TokyoTowamanState | null;
    paydayState: TokyoPaydayState | null;
    pendingPlacement: TokyoPendingPlacement | null;

    activePlayer: number;
    log: { text: string; round: number }[];
    lastPlacementEvent: TokyoPlacementEvent | null;
    lastInfoLeak: TokyoInfoLeakBanner | null;
    finalScores: { playerIndex: number; score: number; breakdown: TokyoScoreBreakdown }[] | null;
    isOnline: boolean;
    stats: TokyoStats;
    telemetry: TokyoTelemetry;
}
