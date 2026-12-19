import { test, expect, type Page } from '@playwright/test';

const BASE_URL = 'http://localhost:5173/national-economy/';
const titleScreen = (page: Page) => page.locator('.ne-home');
const LOCAL_MENU_BUTTON = '[data-go="ローカル対戦"]';
const ONLINE_MENU_BUTTON = '[data-go="オンライン対戦"]';
const ROUND_LABEL = 'div.household-meta-label:has-text("ROUND")';
const LOG_TOGGLE_BUTTON = 'button[aria-label="対局ログ"]';

test('@landscape-phone タイトルを切り替えて選択を保存する', async ({ page }) => {
    await page.goto(BASE_URL);
    await titleScreen(page).getByRole('button', { name: '設定' }).tap();
    await expect(page.getByRole('heading', { name: '表示' })).toBeVisible();
    for (const [name, id] of [['人形', '1'], ['街', '2'], ['壁', '3'], ['時代', '4']] as const) {
        await page.getByRole('button', { name, exact: true }).tap();
        await expect(page.locator('iframe[title="タイトル画面"]')).toHaveAttribute('src', new RegExp(`/title/t${id}\\.html$`));
        await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('dialog', { name: '設定' })).toBeVisible();
    }
    await page.getByRole('button', { name: '壁', exact: true }).tap();
    await page.reload();
    await expect(page.locator('iframe[title="タイトル画面"]')).toHaveAttribute('src', /\/title\/t3\.html$/);
    await titleScreen(page).locator('[data-go="カード一覧"]').tap();
    await expect(page.getByRole('heading', { name: 'カード一覧' })).toBeVisible();
});

test('@landscape-phone 設定は最後までスクロールでき、読込中に閉じても演出が再開する', async ({ page }) => {
    await page.goto(BASE_URL);
    await titleScreen(page).getByRole('button', { name: '設定' }).tap();
    const body = page.locator('.sheet-scroll');
    await page.locator('.desk-sheet').evaluate(async dialog => {
        await Promise.all(dialog.getAnimations().map(animation => animation.finished));
    });
    const dimensions = await body.evaluate(element => ({
        height: element.clientHeight,
        content: element.scrollHeight,
        panelBottom: element.closest('.desk-sheet')!.getBoundingClientRect().bottom,
    }));
    expect(dimensions.content).toBeGreaterThan(dimensions.height);
    expect(dimensions.panelBottom).toBeLessThanOrEqual(402);
    await body.evaluate(element => { element.scrollTop = element.scrollHeight; });
    expect(await body.evaluate(element => element.scrollTop)).toBeGreaterThan(0);

    await expect(page.getByRole('heading', { name: '表示' })).toBeVisible();
    let releaseImage!: () => void;
    const imageBlocked = new Promise<void>(resolve => { releaseImage = resolve; });
    let imageRequested!: () => void;
    const requested = new Promise<void>(resolve => { imageRequested = resolve; });
    await page.route('**/title/era_mid.webp', async route => {
        imageRequested();
        await imageBlocked;
        await route.continue();
    });
    await page.getByRole('button', { name: '壁', exact: true }).tap();
    await page.getByRole('button', { name: '時代', exact: true }).tap();
    await requested;
    await page.getByRole('button', { name: '閉じる', exact: true }).tap();
    releaseImage();
    const frame = page.frameLocator('iframe[title="タイトル画面"]');
    await expect(frame.locator('html')).not.toHaveClass(/title-paused/);
    await expect.poll(async () => page.locator('iframe').evaluate((element: HTMLIFrameElement) =>
        element.contentDocument?.readyState)).toBe('complete');
    await expect(frame.locator('html')).not.toHaveClass(/title-paused/);
});

async function openLocalSetup(page: Page): Promise<void> {
    await page.goto(BASE_URL);
    await titleScreen(page).locator(LOCAL_MENU_BUTTON).click();
    await expect(page.locator('.desk')).toBeVisible();
    await expect(page.getByRole('button', { name: 'ゲーム開始', exact: true })).toBeVisible();
}

async function startDefaultLocalGame(page: Page): Promise<void> {
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).click();
    await expect(page.locator('.game-layout')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.public-top-bar')).toBeVisible({ timeout: 15000 });
    await expect(page.locator(LOG_TOGGLE_BUTTON)).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.area-opponents .inline-log')).toHaveCount(0);
}

test('① タイトル画面が正しく表示される', async ({ page }) => {
    await page.goto(BASE_URL);

    await expect(titleScreen(page).locator('h1')).toBeVisible();
    await expect(titleScreen(page).locator(LOCAL_MENU_BUTTON)).toBeVisible();
    await expect(titleScreen(page).locator(ONLINE_MENU_BUTTON)).toBeVisible();
});

test('② ローカル対戦画面は作品選択・上達モード・開始のみに簡略化されている', async ({ page }) => {
    await openLocalSetup(page);
    await expect(page.getByRole('button', { name: /Basic/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Mécénat/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Glory/ })).toBeVisible();
    await expect(page.getByRole('group', { name: '上達モード' })).toBeVisible();
    await expect(page.locator('.desk')).toContainText('おすすめの行動を表示');

    // §2.3 / §2.4: 内部モデル名・不要な設定・端末回覧モードが存在しない
    const text = await page.locator('.desk').innerText();
    for (const forbidden of ['Garnet', 'Bronze', 'Copper', '従来CPU', 'みんなで', '学習AI', '詳細設定', '追加待ち時間', '最有力', '抽選', 'P1']) {
        expect(text).not.toContain(forbidden);
    }

    // 無印では学習済みAI未対応のため上達モードが非表示になり、メセナ・グローリーで再表示される
    await page.getByRole('button', { name: /Basic/ }).click();
    await expect(page.getByRole('group', { name: '上達モード' })).toHaveCount(0);
    await page.getByRole('button', { name: /Mécénat/ }).click();
    await expect(page.getByRole('group', { name: '上達モード' })).toBeVisible();
});

test('③ ゲームを開始するとゲーム画面が表示される', async ({ page }) => {
    await startDefaultLocalGame(page);
    await expect(page.locator(ROUND_LABEL).first()).toBeVisible({ timeout: 10000 });
});

test('④ ゲーム画面に公共職場が表示される', async ({ page }) => {
    await startDefaultLocalGame(page);
    await expect(page.locator(ROUND_LABEL).first()).toBeVisible({ timeout: 10000 });

    const buttons = page.locator('button');
    const count = await buttons.count();
    expect(count).toBeGreaterThan(0);
});

test('⑤ 設定画面から「戻る」でトップに戻る', async ({ page }) => {
    await openLocalSetup(page);
    await page.getByRole('button', { name: '戻る', exact: true }).click();

    await expect(titleScreen(page).locator('h1')).toBeVisible();
    await expect(titleScreen(page).locator(LOCAL_MENU_BUTTON)).toBeVisible();
});

// 人間の席（P1）を、画面のボタンだけで打つ。置ける職場を押し、案内が出たらカードを選んで確定する
async function playHumanSeat(page: Page, timeout: number): Promise<void> {
    await page.mouse.move(0, 0);
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (await page.getByRole('heading', { name: '対局結果' }).isVisible().catch(() => false)) return;
        await page.evaluate(() => {
            const vis = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
            const design = document.querySelector('.ne-design-dialog');
            if (design && vis(design)) {
                const ok = [...design.querySelectorAll<HTMLButtonElement>('button.ne-dialog-btn-primary')].find(x => vis(x) && !x.disabled);
                if (ok) { ok.click(); return; }
                const card = [...design.querySelectorAll<HTMLElement>('.ne-design-card')].find(vis);
                card?.click();
                return;
            }
            const bar = [...document.querySelectorAll('.inline-info-bar, .buildings-info-bar')].find(vis);
            if (bar) {
                const ok = [...bar.querySelectorAll<HTMLButtonElement>('button.ne-action-confirm, button.btn-primary')].find(x => vis(x) && !x.disabled);
                if (ok) { ok.click(); return; }
                const pick = [...document.querySelectorAll<HTMLElement>('.hand-fan .hand-card:not([data-selected]), .my-buildings-scroll .hand-card-playable:not([data-selected])')].find(vis);
                pick?.click();
                return;
            }
            const target = [...document.querySelectorAll<HTMLElement>('.workplace-available, .hand-card-playable')].find(vis);
            target?.click();
        });
        const place = page.getByRole('button', { name: 'ここに置く', exact: true });
        if (await place.isVisible().catch(() => false)) await place.click().catch(() => {});
        await page.waitForTimeout(120);
    }
}

test('⑥ 無印CPU戦を人間の席も操作して最後まで進め、リザルトと対局ログが表示される', async ({ page }) => {
    test.setTimeout(300000);

    await page.addInitScript(() => {
        localStorage.setItem('ne_anim_speed', 'fastest');
    });
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Basic/ }).click();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).click();
    await expect(page.locator(ROUND_LABEL).first()).toBeVisible({ timeout: 10000 });
    await playHumanSeat(page, 260000);
    await expect(page.getByRole('heading', { name: '対局結果' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=P1').first()).toBeVisible();

    // 最終順位の各行に得点（例「41 VP」）が出る
    const ranking = page.getByRole('list', { name: '最終順位' });
    await expect(ranking.getByRole('listitem')).toHaveCount(4);
    expect(await ranking.innerText()).toMatch(/-?\d+\s?VP/);

    // リザルト画面から対局ログが最前面に開ける（z-index 修正確認）
    await page.getByRole('button', { name: /ゲームログ|対局ログ/ }).click();
    const logDialog = page.locator('.ne-log-dialog');
    await expect(logDialog).toBeVisible();
    await logDialog.getByRole('button', { name: '閉じる', exact: true }).click();
    await expect(logDialog).toHaveCount(0);
});

test('⑦ worker drag ghost matches worker token size', async ({ page }) => {
    await page.addInitScript(() => {
        Math.random = () => 0.01;
        localStorage.setItem('ne_anim_speed', 'fastest');
    });
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Basic/ }).click();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).click();
    await expect(page.locator('.game-layout')).toBeVisible({ timeout: 10000 });

    await page.addStyleTag({
        content: '.worker-token{animation:none !important;transform:none !important;}',
    });

    const worker = page.locator('.worker-token.draggable').first();
    await expect(worker).toBeVisible({ timeout: 10000 });
    const workerBox = await worker.boundingBox();
    expect(workerBox).not.toBeNull();
    if (!workerBox) return;

    await page.mouse.move(workerBox.x + workerBox.width / 2, workerBox.y + workerBox.height / 2);
    await page.mouse.down();

    const ghost = page.locator('.worker-drag-ghost');
    await expect(ghost).toBeVisible({ timeout: 10000 });
    const ghostBox = await ghost.boundingBox();
    expect(ghostBox).not.toBeNull();
    if (!ghostBox) return;

    expect(Math.abs(ghostBox.width - workerBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(ghostBox.height - workerBox.height)).toBeLessThanOrEqual(1);

    await page.mouse.up();
});

test('@tablet tablet touch ui is applied on iPad landscape', async ({ page }) => {
    await startDefaultLocalGame(page);

    const boardRoot = page.locator('.game-layout.mobile-touch-ui');
    await expect(boardRoot).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.public-top-bar')).toBeVisible({ timeout: 10000 });
    await expect(page.locator(LOG_TOGGLE_BUTTON)).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.area-opponents .inline-log')).toHaveCount(0);
    await expect(page.locator(ROUND_LABEL).first()).toBeVisible({ timeout: 10000 });

    const hasHorizontalOverflow = await page.evaluate(() => {
        const root = document.scrollingElement ?? document.documentElement;
        return (root.scrollWidth - window.innerWidth) > 16;
    });
    expect(hasHorizontalOverflow).toBe(false);
});

test('@phone phone touch ui is applied on iPhone 12', async ({ page }) => {
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).click();

    const boardRoot = page.locator('.game-layout.phone-portrait');
    await expect(boardRoot).toBeVisible({ timeout: 15000 });
    await expect(boardRoot.locator('.ph-topbar')).toBeVisible();
    await expect(boardRoot.locator('.ph-topbar')).toContainText('ラウンド');
    await expect(boardRoot.locator('.ph-opp')).toHaveCount(3);
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await expect(page.getByRole('button', { name: '対局ログ' })).toBeVisible();
    // 重複していた「CPUの設定」メニューは廃止済み
    await expect(page.getByRole('button', { name: 'CPUの設定' })).toHaveCount(0);
    await page.getByRole('button', { name: '閉じる', exact: true }).tap();
    await boardRoot.locator('.ph-opp').first().tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: '閉じる', exact: true }).tap();

    const myBuildingsStyles = await page.locator('.my-buildings-scroll').evaluate((el) => {
        const scrollTouchAction = getComputedStyle(el).touchAction;
        const overflowX = getComputedStyle(el).overflowX;
        const probe = document.createElement('div');
        probe.className = 'hand-card building-card-in-field';
        el.appendChild(probe);
        const cardTouchAction = getComputedStyle(probe).touchAction;
        probe.remove();
        return { scrollTouchAction, overflowX, cardTouchAction };
    });
    expect(myBuildingsStyles.scrollTouchAction).toContain('pan-x');
    expect(myBuildingsStyles.overflowX).toBe('auto');
    expect(myBuildingsStyles.cardTouchAction).toContain('pan-x');

    const hasHorizontalOverflow = await page.evaluate(() => {
        const root = document.scrollingElement ?? document.documentElement;
        return (root.scrollWidth - window.innerWidth) > 16;
    });
    expect(hasHorizontalOverflow).toBe(false);
});

for (const viewport of [{ width: 874, height: 402 }, { width: 780, height: 340 }]) {
    test(`@landscape-phone 横持ちで手札・職場・詳細を操作できる (${viewport.width}×${viewport.height})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.addInitScript(() => {
            Math.random = () => 0.01;
            localStorage.setItem('ne_anim_speed', 'fastest');
            // 即配置オン（タップで即時配置）の回帰
            localStorage.setItem('ne_instant_place', '1');
        });
        await openLocalSetup(page);
        await expect(page.getByRole('button', { name: 'ゲーム開始', exact: true })).toBeInViewport({ ratio: 1 });
        await page.getByRole('button', { name: /Basic/ }).tap();
        await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
        await expect(page.locator('.game-layout.phone-landscape')).toBeVisible();
        await expect(page.locator('.ph-opp')).toHaveCount(3);
        await expect(page.locator('.ph-topbar .ph-shovel')).toBeVisible();
        const menuBounds = await page.getByRole('button', { name: 'メニュー', exact: true }).boundingBox();
        expect(menuBounds!.width).toBeGreaterThanOrEqual(44);
        expect(menuBounds!.height).toBeGreaterThanOrEqual(44);
        const handCard = page.locator('.hand-fan .hand-card').first();
        const handBounds = await handCard.boundingBox();
        expect(handBounds).not.toBeNull();
        expect(handBounds!.y).toBeLessThan(viewport.height - 24);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);

        const quarry = page.locator('[data-workplace-id="quarry"]');
        await expect(quarry).toHaveClass(/workplace-available/);

        await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
        await page.getByRole('button', { name: 'ラウンドと職場の早見表', exact: true }).tap();
        await expect(page.getByRole('dialog', { name: 'ラウンド職場早見表' })).toBeVisible();
        await page.getByRole('button', { name: '閉じる', exact: true }).tap();

        // 配置可能な職場はタップで即時配置し、使用済みは駒で表示
        await quarry.tap();
        await expect(quarry.locator('.ph-chip')).toBeVisible();
        await expect(quarry.locator('.ph-hanko')).toHaveCount(0);
        // 使用済みの職場をタップすると詳細シートが開き「使用中です」と確認できる
        await quarry.tap();
        await expect(page.getByRole('dialog', { name: '採石場' })).toContainText('使用中です');
        await page.getByRole('button', { name: '閉じる', exact: true }).tap();

        // CPU3人の手番後に再度自分の手番へ戻り、複数配置可（鉱山）もタップで即時配置できる
        await expect(page.locator('.ph-topbar.is-my-turn')).toBeVisible({ timeout: 15000 });
        await page.locator('[data-workplace-id="mine"]').tap();
        await expect(page.locator('[data-workplace-id="mine"] .ph-chip')).toBeVisible();
        await expect(page.locator('[data-workplace-id="mine"] .ph-hanko')).toHaveCount(0);
    });
}

test('@landscape-phone 旧localStorage残存時でもグローリー4人戦を最強AIで開始し内部リプレイを記録する', async ({ page }) => {
    await page.addInitScript(() => {
        // §8.1: 旧設定（2人・みんなで・copper・探索なし・抽選・追加待ち時間）を残存させる
        localStorage.setItem('ne-local-setup-v1', JSON.stringify({
            version: 'glory',
            numPlayers: 2,
            opponentMode: 'seats',
            mode: 'pass',
            seats: ['human', 'human', 'human', 'human'],
            mecenatModel: 'copper',
            garnetSearch: false,
            garnetSelection: 'sample',
            cpuMoveDelay: 2000,
        }));
        localStorage.setItem('ne_anim_speed', 'fastest');
        const randomValues = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = array => {
            if (array instanceof Uint32Array && array.length === 1) {
                array[0] = 7;
                return array;
            }
            return randomValues(array);
        };
    });
    await openLocalSetup(page);
    const model = page.waitForResponse(response => response.url().endsWith('/ai/glory-r3-v3.json'));
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    expect((await model).ok()).toBe(true);
    await expect(page.locator('.phone-landscape .ph-opp')).toHaveCount(3);
    await expect(page.locator('.ph-turn-strip')).toHaveCount(0);
    await expect(page.locator('.phone-landscape .ph-opp.active, .ph-topbar.is-my-turn')).toHaveCount(1);
    await expect(page.locator('.area-my-field')).toHaveAttribute('data-player-id', '0');
    await expect(page.locator('.ph-topbar[data-player-id="0"] .ph-money')).toBeVisible();
    // 盤面にも内部モデル名が出ない
    expect(await page.locator('.game-layout').innerText()).not.toContain('Garnet');
    await expect.poll(() => page.evaluate(() => {
        const key = localStorage.getItem('ne-learned-replay-latest');
        const replay = key ? JSON.parse(localStorage.getItem(key) ?? '{}') : null;
        return replay ? { selection: replay.selection, hasSearch: replay.searchSeed !== undefined } : null;
    })).toEqual({ selection: 'argmax', hasSearch: true });
});

test('@landscape-phone 給料日の支出と新しいラウンドが表示される', async ({ page }) => {
    await page.addInitScript(() => {
        Math.random = () => 0.01;
        localStorage.setItem('ne_anim_speed', 'fastest');
        localStorage.setItem('ne_instant_place', '1');
    });
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Basic/ }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await expect(page.locator('.game-layout')).toBeVisible({ timeout: 10000 });
    // 第1ラウンドの自分のワーカー2体を配置し、CPU3人の進行を経て第2ラウンドへ
    for (const workplace of ['quarry', 'mine']) {
        await expect(page.locator('.ph-topbar.is-my-turn')).toBeVisible({ timeout: 15000 });
        await page.locator(`[data-workplace-id="${workplace}"]`).tap();
        await page.waitForTimeout(150);
    }
    // 給料日に自動確認バーが出た場合も確定する
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
        const txt = await page.locator('.ph-topbar-left').innerText().catch(() => '');
        if (txt.includes('第2ラウンド')) break;
        const confirmBtn = page.locator('.buildings-info-bar button.ne-action-confirm, .buildings-info-bar button.btn-primary, .inline-info-bar button.ne-action-confirm');
        if (await confirmBtn.first().isVisible().catch(() => false)) {
            await confirmBtn.first().tap().catch(() => {});
        }
        await page.waitForTimeout(150);
    }
    await expect(page.locator('.ph-topbar-left')).toContainText('第2ラウンド');
});

test('@landscape-phone カード一覧で絞り込み、詳細を閉じても検索が残る', async ({ page }) => {
    await page.goto(BASE_URL);
    await titleScreen(page).locator('[data-go="カード一覧"]').tap();
    await page.getByRole('button', { name: 'グローリー', exact: true }).tap();
    const search = page.getByRole('searchbox', { name: 'カードを検索' });
    await search.fill('蒸気工場');
    const result = page.getByRole('button', { name: '蒸気工場', exact: true });
    await expect(result).toBeVisible();
    await expect(result.locator('.cg-list-name')).toHaveCount(0);
    await result.tap();
    const details = page.getByRole('dialog', { name: '蒸気工場' });
    await expect(details).not.toContainText('基本コスト');
    await expect(details).toContainText('建物カード4枚引く');
    await details.getByRole('button', { name: '閉じる', exact: true }).tap();
    await expect(details).not.toBeVisible();
    await expect(search).toHaveValue('蒸気工場');
    await page.getByRole('button', { name: 'リスト', exact: true }).tap();
    await expect(page.locator('.cg-list')).toContainText('建物カード4枚引く');
    await expect(result).toContainText('コスト 2');
    await page.getByRole('button', { name: '戻る', exact: true }).tap();
    await expect(titleScreen(page).locator(LOCAL_MENU_BUTTON)).toBeVisible();
});

for (const [workerMode, description] of [['working', 'Workerで'], ['unavailable', 'Workerが起動しなくても'], ['timeout', 'Workerが応答しなくても']] as const) {
    test(`@landscape-phone 探索あり戦で${description}対戦が進む`, async ({ page }) => {
        await page.addInitScript(workerMode => {
            localStorage.setItem('ne_anim_speed', 'fastest');
            const randomValues = crypto.getRandomValues.bind(crypto);
            let seedCall = 0;
            crypto.getRandomValues = array => {
                if (array instanceof Uint32Array && array.length === 1) {
                    array[0] = seedCall++ === 0 ? 7 : 549103;
                    return array;
                }
                return randomValues(array);
            };
            if (workerMode === 'timeout') {
                const setTimeout = window.setTimeout.bind(window);
                window.setTimeout = (callback, ms, ...args) => setTimeout(callback, ms === 12_000 ? 100 : ms, ...args);
            }
            const NativeWorker = window.Worker;
            window.Worker = class extends NativeWorker {
                constructor(url: URL | string, options?: WorkerOptions) {
                    const isSearch = String(url).includes('learnedSearchWorker');
                    if (isSearch && workerMode === 'unavailable') throw new Error('Test: search worker unavailable');
                    super(url, options);
                    if (isSearch && workerMode === 'timeout') {
                        this.postMessage = () => {};
                        const terminate = this.terminate.bind(this);
                        this.terminate = () => {
                            document.documentElement.dataset.searchReply = 'terminated';
                            terminate();
                        };
                    }
                    if (isSearch) this.addEventListener('message', ({ data }) => {
                        document.documentElement.dataset.searchReply = 'index' in data ? 'ok' : data.error;
                    });
                }
            };
        }, workerMode);
        await openLocalSetup(page);
        await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
        if (workerMode !== 'unavailable') {
            await expect(page.locator('html')).toHaveAttribute('data-search-reply', workerMode === 'timeout' ? 'terminated' : 'ok', { timeout: 15_000 });
        }
        await expect.poll(() => page.evaluate(() => {
            const key = localStorage.getItem('ne-learned-replay-latest');
            const replay = key && JSON.parse(localStorage.getItem(key) ?? '{}');
            return replay?.actions?.length > 0 ? replay.searchSeed : null;
        }), { timeout: 15_000 }).toBe(549103);
        await expect(page.locator('.learned-match-error')).toHaveCount(0);
    });
}

test('@landscape-phone CPUの配置をメニューで止め、新確認ダイアログで途中終了しても内部対局ログが残る', async ({ page }) => {
    await page.addInitScript(() => {
        const fillRandomValues = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = array => {
            if (array instanceof Uint32Array && array.length === 1) {
                array[0] = 7;
                return array;
            }
            return fillRandomValues(array);
        };
        const NativeWorker = window.Worker;
        window.Worker = class extends NativeWorker {
            constructor(url: URL | string, options?: WorkerOptions) {
                super(url, options);
                if (String(url).includes('learnedSearchWorker')) this.postMessage = request => {
                    const index = request.expected.moves.findIndex((move: string[]) => move[1] === 'quarry');
                    setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: { position: request.position, index } })), 180);
                };
            }
        };
    });
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await expect(page.locator('.game-layout')).toBeVisible();
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    const firstMove = () => page.evaluate(() => {
        const key = localStorage.getItem('ne-learned-replay-latest');
        return key ? JSON.parse(localStorage.getItem(key) ?? '{}').actions?.[0]?.args?.[0] ?? null : null;
    });
    await page.getByRole('button', { name: '対局を終了', exact: true }).tap();
    const exit = page.getByRole('dialog', { name: '対局を終了しますか？' });
    await expect(exit).toBeVisible();
    await expect(exit).toContainText('この対局は途中から再開できません。');
    // §5.1: 共通デザイン（.ne-dialog）＆ボタン文字サイズが適正（--fs 縮小バグなし）
    await expect(exit).toHaveClass(/ne-dialog/);
    const cancelBtn = exit.getByRole('button', { name: '対局に戻る' });
    const fontSize = await cancelBtn.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(13);

    await cancelBtn.tap();
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await page.getByRole('button', { name: '設定', exact: true }).tap();
    await page.getByRole('group', { name: '演出・CPUの速度' }).getByRole('button', { name: '最速', exact: true }).tap();
    await page.getByRole('button', { name: '閉じる', exact: true }).tap();
    await expect.poll(firstMove).toBe('quarry');
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await page.getByRole('button', { name: '対局を終了', exact: true }).tap();
    await exit.getByRole('button', { name: '対局を終了', exact: true }).tap();
    await expect(titleScreen(page).locator(LOCAL_MENU_BUTTON)).toBeVisible();
    expect(await firstMove()).toBe('quarry');
});

test('@landscape-phone 縦持ちでは案内が建物・手札に重ならず、職場はカードの上からも縦に送れる', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => {
        Math.random = () => 0.01;
        localStorage.setItem('ne_anim_speed', 'fastest');
        localStorage.setItem('ne_instant_place', '1');
    });
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Basic/ }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await expect(page.locator('.game-layout.phone-portrait')).toBeVisible();
    const tray = page.locator('.workplaces-area');
    expect(await tray.locator('.workplace-card').first().evaluate(el => getComputedStyle(el).touchAction)).toBe('pan-y');
    const handBox = (await page.locator('.my-hand-section').boundingBox())!;
    expect(handBox.height).toBeGreaterThanOrEqual(136);
    expect(handBox.height).toBeLessThanOrEqual(170);
    expect(handBox.y + handBox.height).toBeGreaterThanOrEqual(874 - 20);
    const firstRowCols = await tray.evaluate(el => {
        const cards = [...el.querySelectorAll<HTMLElement>('.workplace-card, .building-card-in-field')].filter(c => c.offsetParent !== null);
        const y0 = cards[0]?.getBoundingClientRect().y ?? 0;
        return cards.filter(c => Math.abs(c.getBoundingClientRect().y - y0) < 4).length;
    });
    expect(firstRowCols).toBe(4);

    await page.locator('[data-workplace-id="carpenter"]').tap();
    const bar = page.locator('.buildings-info-bar');
    await expect(bar).toBeVisible();
    const barBox = (await bar.boundingBox())!;
    const trayBox = (await tray.boundingBox())!;
    const buildingsBox = (await page.locator('.my-buildings-section').boundingBox())!;
    expect(barBox.x).toBeLessThanOrEqual(12);
    expect(barBox.x + barBox.width).toBeGreaterThanOrEqual(402 - 12);
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(buildingsBox.y + 1);
    expect(barBox.y).toBeGreaterThanOrEqual(trayBox.y + trayBox.height - 1);
});

test('@landscape-phone 縦持ちメセナ上達モード：手番切替で職場4列とカード寸法が跳ねず、直接推論のおすすめが即表示される', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => {
        localStorage.setItem('ne_instant_place', '1');
        const randomValues = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = array => {
            if (array instanceof Uint32Array && array.length === 1) { array[0] = 7; return array; }
            return randomValues(array);
        };
    });
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Mécénat/ }).tap();
    await page.getByRole('group', { name: '上達モード' }).getByRole('button', { name: 'オン', exact: true }).tap();
    const bronzeModel = page.waitForResponse(response => response.url().endsWith('/ai/mecenat-m1-bronze.json'));
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    expect((await bronzeModel).ok()).toBe(true);
    await expect(page.locator('.game-layout.phone-portrait')).toBeVisible({ timeout: 20_000 });

    const snap = () => page.evaluate(() => {
        const cards = [...document.querySelectorAll<HTMLElement>('.workplaces-area .workplace-card, .workplaces-area .building-card-in-field')]
            .filter(el => el.offsetParent !== null);
        const r0 = cards[0]!.getBoundingClientRect();
        const cols = cards.filter(c => Math.abs(c.getBoundingClientRect().y - r0.y) < 4).length;
        const hint = document.querySelector('.assist-hint-bar')!.getBoundingClientRect();
        const layout = document.querySelector('.game-layout')!.getBoundingClientRect();
        return {
            cols,
            cardW: Math.round(r0.width * 10) / 10,
            cardH: Math.round(r0.height * 10) / 10,
            hintH: Math.round(hint.height * 10) / 10,
            layoutBottom: Math.round(layout.bottom),
            bodyBg: getComputedStyle(document.body).backgroundColor,
            layoutBg: getComputedStyle(document.querySelector('.game-layout')!).backgroundColor,
        };
    });

    // 相手の手番（内部モデル名 Bronze が出ない）
    const opp = await snap();
    expect(opp.cols).toBe(4);
    expect(opp.hintH).toBe(32);
    expect(opp.layoutBottom).toBe(874);
    expect(opp.bodyBg).toBe(opp.layoutBg);
    expect(await page.locator('.assist-hint-bar').innerText()).not.toContain('Bronze');

    // 自分の手番＆直接推論おすすめ確定（先読み探索なし）
    await expect(page.locator('.ph-topbar.is-my-turn')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.assist-hint-bar')).toContainText('おすすめ', { timeout: 10_000 });
    await expect(page.locator('.assist-hint-bar')).not.toContainText('準備中', { timeout: 10_000 });
    const hintText = await page.locator('.assist-hint-bar').innerText();
    expect(hintText).not.toMatch(/平均|1位|世界|先読み|候補度|Bronze/);

    const mine = await snap();
    expect(mine.cols).toBe(4);
    expect(mine.cardW).toBe(opp.cardW);
    expect(mine.cardH).toBe(opp.cardH);
    expect(mine.hintH).toBe(opp.hintH);

    // 計測メトリクスで searchMs === 0（先読み探索なし）を確認
    await expect.poll(() => page.evaluate(() => (window as any).__nePerfMetrics?.adviceSummary?.()?.latest?.searchMs ?? null)).toBe(0);

    // 盤面の視覚的強調が出ており、探索詳細ダイアログや判定トーストは出ない
    await expect(page.locator('.assist-badge').first()).toBeVisible();
    await page.locator('[data-workplace-id="mine"]').tap();
    await expect(page.locator('.assist-toast')).toHaveCount(0);
});

test('@landscape-phone グローリー上達モード：おすすめマークと1行ヒントが直接推論で即表示され操作をブロックしない', async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => {
        localStorage.setItem('ne_anim_speed', 'fastest');
    });
    await openLocalSetup(page);
    await page.getByRole('group', { name: '上達モード' }).getByRole('button', { name: 'オン', exact: true }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await page.locator('.game-layout').waitFor({ timeout: 20_000 });
    await expect(page.locator('.ph-topbar.is-my-turn')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.assist-pill')).toHaveCount(0);
    await expect(page.locator('.assist-badge').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('[data-assist-recommended="true"]').first()).toBeVisible();
    const hintText = await page.locator('.assist-hint-bar').innerText();
    expect(hintText).toContain('おすすめ');
    expect(hintText).not.toMatch(/1位見込み|候補度|平均|Garnet|先読み/);

    // 探索なし確認
    await expect.poll(() => page.evaluate(() => (window as any).__nePerfMetrics?.adviceSummary?.()?.latest?.searchMs ?? null)).toBe(0);

    // おすすめカードをタップして正常に操作できる
    await page.locator('[data-assist-recommended="true"]').first().tap();
    await expect(page.locator('.assist-toast')).toHaveCount(0);
});

test('@landscape-phone ホームから設定の階層を戻り、音量と演出を復元する', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto(BASE_URL);
    await page.getByRole('button', { name: '設定', exact: true }).tap();
    const settings = page.getByRole('dialog', { name: '設定', exact: true });
    await settings.getByRole('slider').first().fill('0.42');
    await settings.getByRole('button', { name: '街', exact: true }).tap();
    await settings.getByRole('button', { name: /BGMの曲/ }).tap();
    await expect(page.getByRole('dialog', { name: 'BGMの曲' })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'BGMの曲' })).toHaveCount(0);
    await expect(settings).toBeVisible();
    await page.goBack();
    await expect(settings).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.home-scene iframe')).toHaveAttribute('src', /t2.html$/);
    await page.getByRole('button', { name: '設定', exact: true }).tap();
    await expect(settings.getByRole('slider').first()).toHaveValue('0.42');
});

test('@landscape-phone 作品と上達モードを復元し、対戦中のカード一覧から同じ盤面に戻る', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Mécénat/ }).tap();
    await page.getByRole('group', { name: '上達モード' }).getByRole('button', { name: 'オン', exact: true }).tap();
    await page.reload();
    await expect(page.getByRole('button', { name: /Mécénat/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('group', { name: '上達モード' }).getByRole('button', { name: 'オン', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: /Basic/ }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    const board = page.locator('.game-layout');
    await expect(board).toBeVisible();
    await board.evaluate(el => el.setAttribute('data-qa-instance', 'original'));
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await page.getByRole('button', { name: '設定', exact: true }).tap();
    await page.getByRole('button', { name: 'カード一覧', exact: true }).tap();
    await expect(page.locator('.cg-grid-item').first()).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog', { name: '設定', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.locator('.desk-sheet')).toHaveCount(0);
    await expect(board).toHaveAttribute('data-qa-instance', 'original');
});

test('@landscape-phone カード一覧の詳細で再読込した後も一度でホームに戻れる', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto('./');
    await page.getByRole('button', { name: 'カード一覧' }).click();
    await page.locator('.cg-grid-item').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.reload();
    await expect(page.locator('.cg-grid-item').first()).toBeVisible();
    await page.getByRole('button', { name: '戻る', exact: true }).click();
    await expect(page.locator('.ne-home')).toBeVisible();
});

test('@landscape-phone カード詳細を閲覧中でもCPUが進行し、自分の手番になっても強制終了されない', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => localStorage.setItem('ne_instant_place', '1'));
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Basic/ }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await expect(page.locator('.game-layout.phone-portrait')).toBeVisible({ timeout: 10000 });
    // 相手（CPU 3人）の番に詳細を開くため、自分の番を待って1人置き、手番を渡してから開く
    await expect(page.locator('.ph-topbar.is-my-turn')).toBeVisible({ timeout: 20000 });
    await page.locator('[data-workplace-id="quarry"]').tap();
    await expect(page.locator('.ph-topbar.is-my-turn')).toHaveCount(0, { timeout: 5000 });

    // 手札カードをタップして詳細シートを開く（非選択フェーズなので詳細シートが開く）
    await page.locator('.hand-fan .hand-card').first().tap();
    const sheet = page.locator('.ph-sheet');
    await expect(sheet).toBeVisible();
    // 自分の手番になっても詳細シートが勝手に閉じられず、手番通知が表示される
    await expect(sheet.locator('.ph-sheet-turn-notice')).toBeVisible({ timeout: 20000 });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: '閉じる', exact: true }).tap();
    await expect(sheet).toHaveCount(0);

    // 設定画面で3段階の演出速度（標準 / 高速 / 最速）を切り替えられる
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await page.getByRole('button', { name: '設定', exact: true }).tap();
    const speedGroup = page.getByRole('group', { name: '演出・CPUの速度' });
    await expect(speedGroup).toBeVisible();
    await speedGroup.getByRole('button', { name: '高速', exact: true }).tap();
    await expect(speedGroup.getByRole('button', { name: '高速', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await speedGroup.getByRole('button', { name: '標準', exact: true }).tap();
    await expect(speedGroup.getByRole('button', { name: '標準', exact: true })).toHaveAttribute('aria-pressed', 'true');
});


// ===== 盤面の即配置スイッチ・長押しの浮き上がり・メニューの遊び方（2026-12-19） =====
async function startPortraitBasic(page: Page, init?: () => void) {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => {
        Math.random = () => 0.01;
        localStorage.setItem('ne_anim_speed', 'fastest');
    });
    if (init) await page.addInitScript(init);
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Basic/ }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await expect(page.locator('.game-layout.phone-portrait')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.ph-topbar.is-my-turn')).toBeVisible({ timeout: 20000 });
}

test('@landscape-phone 即配置オフ（既定）：職場をタップすると説明が出て、「やめる」では置かず「ここに置く」で置く', async ({ page }) => {
    await startPortraitBasic(page);
    const toggle = page.getByRole('switch', { name: /即配置/ });
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(toggle).toContainText('即配置');
    const tb = (await toggle.boundingBox())!;
    expect(tb.height).toBeGreaterThanOrEqual(44);
    expect(tb.x + tb.width).toBeLessThanOrEqual(402);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);

    const quarry = page.locator('[data-workplace-id="quarry"]');
    await quarry.tap();
    const sheet = page.getByRole('dialog', { name: '採石場' });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('.ph-sheet-turn-notice')).toHaveCount(0);
    await sheet.getByRole('button', { name: 'やめる', exact: true }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(quarry.locator('.ph-chip')).toHaveCount(0);

    await quarry.tap();
    await page.getByRole('dialog', { name: '採石場' }).getByRole('button', { name: 'ここに置く', exact: true }).tap();
    await expect(quarry.locator('.ph-chip')).toBeVisible();
});

test('@landscape-phone 即配置オン：1タップで置け、設定は再読み込み後も残る', async ({ page }) => {
    await startPortraitBasic(page);
    const toggle = page.getByRole('switch', { name: /即配置/ });
    await toggle.tap();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => localStorage.getItem('ne_instant_place'))).toBe('1');

    const quarry = page.locator('[data-workplace-id="quarry"]');
    await quarry.tap();
    await expect(page.locator('.ph-sheet')).toHaveCount(0);
    await expect(quarry.locator('.ph-chip')).toBeVisible();

    // 新しい対局でもオンのまま
    await page.goto(BASE_URL);
    await openLocalSetup(page);
    await page.getByRole('button', { name: /Basic/ }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await expect(page.getByRole('switch', { name: /即配置/ })).toHaveAttribute('aria-checked', 'true');
});

test('@landscape-phone 長押しでカードが画面内に浮き上がり、離すと戻る。配置もスクロールの誤判定も起きない', async ({ page }) => {
    // 即配置オンでも、長押しでは置かれないことを確かめる
    await startPortraitBasic(page, () => localStorage.setItem('ne_instant_place', '1'));
    const mine = page.locator('[data-workplace-id="mine"]');
    const box = (await mine.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(650);
    const lift = page.locator('.ph-lift-card');
    await expect(lift).toBeVisible();
    await expect(lift).toHaveAttribute('data-lift-title', '鉱山');
    const lb = (await lift.boundingBox())!;
    expect(lb.x).toBeGreaterThanOrEqual(0);
    expect(lb.y).toBeGreaterThanOrEqual(0);
    expect(lb.x + lb.width).toBeLessThanOrEqual(402);
    expect(lb.y + lb.height).toBeLessThanOrEqual(874);
    expect(lb.width).toBeGreaterThan(box.width * 2);
    await page.mouse.up();
    await expect(page.locator('.ph-lift-layer')).toHaveCount(0);
    await page.waitForTimeout(250);
    await expect(mine.locator('.ph-chip')).toHaveCount(0);
    await expect(page.locator('.ph-sheet')).toHaveCount(0);

    // 指を動かした（スクロール）ときは、浮き上がりも配置も起きない
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 30, { steps: 4 });
    await page.waitForTimeout(600);
    await expect(page.locator('.ph-lift-layer')).toHaveCount(0);
    await page.mouse.up();
    await page.waitForTimeout(250);
    await expect(mine.locator('.ph-chip')).toHaveCount(0);

    // 手札も長押しで浮き上がる（建設などは起きない）
    const hand = page.locator('.hand-fan .hand-card').first();
    const hb = (await hand.boundingBox())!;
    await page.mouse.move(hb.x + hb.width / 2, hb.y + 30);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await expect(page.locator('.ph-lift-card')).toBeVisible();
    const hl = (await page.locator('.ph-lift-card').boundingBox())!;
    expect(hl.y + hl.height).toBeLessThanOrEqual(874);
    await page.mouse.up();
    await expect(page.locator('.ph-lift-layer')).toHaveCount(0);
});

test('@landscape-phone メニューから遊び方を開いて閉じても、対局はそのまま続く', async ({ page }) => {
    await startPortraitBasic(page, () => localStorage.setItem('ne_instant_place', '1'));
    const quarry = page.locator('[data-workplace-id="quarry"]');
    await quarry.tap();
    await expect(quarry.locator('.ph-chip')).toBeVisible();
    const roundBefore = await page.locator('.ph-topbar-left').innerText();
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await page.getByRole('button', { name: '遊び方', exact: true }).tap();
    const guide = page.getByRole('dialog', { name: '遊び方' });
    await expect(guide).toBeVisible();
    await expect(guide.getByText('ゲームの目的と準備').first()).toBeVisible();
    await guide.getByRole('button', { name: '戻る', exact: true }).tap();
    await expect(guide).toHaveCount(0);
    await expect(page.locator('.game-layout.phone-portrait')).toBeVisible();
    await expect(quarry.locator('.ph-chip')).toBeVisible();
    expect(await page.locator('.ph-topbar-left').innerText()).toBe(roundBefore);
});

// ===== チュートリアル（4人戦・あなた＋CPU3人）（2026-12-19） =====
test('@landscape-phone チュートリアル：4人戦で始まり、説明を進めると案内どおりに置けて、案内は対象や手札を隠さず、いつでも終えられる', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => {
        Math.random = () => 0.01;
        localStorage.setItem('ne_anim_speed', 'fastest');
        // 普段は即配置オンの人でも、チュートリアルは説明を読んでから置く
        localStorage.setItem('ne_instant_place', '1');
    });
    await page.goto(BASE_URL);
    await titleScreen(page).locator('[data-go="チュートリアル"]').click();
    await expect(page.locator('.game-layout.phone-portrait')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.ph-opp')).toHaveCount(3);
    await expect(page.getByRole('switch', { name: /即配置/ })).toHaveAttribute('aria-checked', 'false');

    const layer = page.locator('.tut-layer');
    const card = page.locator('.tut-card');
    await expect(card).toContainText('ようこそ');
    for (const label of ['次へ', '次へ', '次へ', 'はじめる']) {
        await card.getByRole('button', { name: label, exact: true }).tap();
    }
    await expect(layer).toHaveAttribute('data-tutorial-step', /^place-/, { timeout: 30000 });

    // 案内のカードは、触る場所（枠）とも手札とも重ならない
    const ring = page.locator('.tut-ring-action');
    await expect(ring).toBeVisible();
    const overlaps = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const cardBox = (await card.boundingBox())!;
    expect(overlaps(cardBox, (await ring.boundingBox())!)).toBe(false);
    expect(overlaps(cardBox, (await page.locator('.hand-fan-container').boundingBox())!)).toBe(false);
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(874);

    // 枠の場所をタップ → 職場の説明（案内は引っ込む）→「ここに置く」
    const target = (await layer.getAttribute('data-tutorial-target'))!;
    const chipsBefore = await page.locator(`${target} .ph-chip`).count();
    await page.locator(target).tap();
    await expect(page.locator('.ph-sheet')).toBeVisible();
    await expect(card).toHaveCount(0);
    await page.locator('.ph-sheet').getByRole('button', { name: 'ここに置く', exact: true }).tap();
    await expect(page.locator(`${target} .ph-chip`)).toHaveCount(chipsBefore + 1);

    // 小さくして開き直せ、「案内を終える」で消える（対戦は続く）
    await expect(card).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: '案内を小さくする' }).tap();
    await page.getByRole('button', { name: '案内を開く' }).tap();
    await card.getByRole('button', { name: '案内を終える' }).tap();
    await expect(layer).toHaveCount(0);
    await expect(page.locator('.game-layout')).toBeVisible();
});
