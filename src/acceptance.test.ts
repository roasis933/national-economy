import { test, expect, type Page } from '@playwright/test';

const BASE_URL = 'http://localhost:5173/national-economy/';
const titleScreen = (page: Page) => page.locator('.ne-home');
const LOCAL_MENU_BUTTON = '[data-go="ローカル対戦"]';
const ONLINE_MENU_BUTTON = '[data-go="オンライン対戦"]';
const ROUND_LABEL = 'div.household-meta-label:has-text("ROUND")';
const LOG_TOGGLE_BUTTON = 'button[aria-label="LOG"]';

test('@landscape-phone タイトルを切り替えて選択を保存する', async ({ page }) => {
    await page.goto(BASE_URL);
    await titleScreen(page).getByRole('button', { name: '設定' }).tap();
    await expect(page.getByRole('heading', {name:'表示'})).toBeVisible();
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
    await expect(page.getByRole('heading', { name: 'カード図鑑' })).toBeVisible();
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

    await expect(page.getByRole('heading', {name:'表示'})).toBeVisible();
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

async function openDetails(page: Page) {
    const toggle = page.locator('.ls-details-toggle');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
}

async function startDefaultLocalGame(page: Page): Promise<void> {
    await openLocalSetup(page);
    await page.locator('text=ゲーム開始').click();
    await expect(page.locator('.game-layout')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.public-top-bar')).toBeVisible({ timeout: 10000 });
    await expect(page.locator(LOG_TOGGLE_BUTTON)).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.area-opponents .inline-log')).toHaveCount(0);
}

test('① タイトル画面が正しく表示される', async ({ page }) => {
    await page.goto(BASE_URL);

    await expect(titleScreen(page).locator('h1')).toBeVisible();
    await expect(titleScreen(page).locator(LOCAL_MENU_BUTTON)).toBeVisible();
    await expect(titleScreen(page).locator(ONLINE_MENU_BUTTON)).toBeVisible();
});

test('② ローカル対戦ボタンを押すと設定画面に移動する', async ({ page }) => {
    await openLocalSetup(page);
    // 人数と版の選択は「CPU と対戦」の欄にある（最初に開くのは Garnet 戦の欄）
    await page.getByRole('button', { name: 'CPU と対戦', exact: true }).click();

    await expect(page.locator('button:has-text("2")').first()).toBeVisible();
    await expect(page.locator('button:has-text("3")').first()).toBeVisible();
    await expect(page.locator('button:has-text("4")').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Basic/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Glory/ })).toBeVisible();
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

test('⑤ 設定画面から「メニューに戻る」でトップに戻る', async ({ page }) => {
    await openLocalSetup(page);
    await page.getByRole('button',{name:'戻る',exact:true}).click();

    await expect(titleScreen(page).locator('h1')).toBeVisible();
    await expect(titleScreen(page).locator(LOCAL_MENU_BUTTON)).toBeVisible();
});

// 人間の席（P1）を、画面のボタンだけで打つ。置ける職場を押し、案内が出たらカードを選んで確定する
async function playHumanSeat(page: Page, timeout: number): Promise<void> {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        if (await page.getByRole('heading', { name: '対局結果' }).isVisible().catch(() => false)) return;
        await page.evaluate(() => {
            const vis = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
            const bar = [...document.querySelectorAll('.inline-info-bar, .buildings-info-bar')].find(vis);
            if (bar) {
                const ok = [...bar.querySelectorAll<HTMLButtonElement>('button.btn-primary')].find(x => vis(x) && !x.disabled);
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
        await page.waitForTimeout(150);
    }
}

test('⑥ CPU戦を人間の席も操作して最後まで進め、ゲーム終了画面が表示される', async ({ page }) => {
    test.setTimeout(300000);

    // ローカル対戦では P1 は必ず人間（全員 CPU の対戦はない）。P1 を画面から操作して最後まで進める
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'CPU と対戦', exact: true }).click();

    await openDetails(page);
    const speedSlider = page.locator('input[type="range"]');
    if (await speedSlider.count() > 0) {
        await speedSlider.first().evaluate((el: HTMLInputElement) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '0');
            el.dispatchEvent(new Event('input', { bubbles: true }));
        });
    }

    await page.locator('text=ゲーム開始').click();
    await expect(page.locator(ROUND_LABEL).first()).toBeVisible({ timeout: 10000 });
    await playHumanSeat(page, 280000);
    await expect(page.getByRole('heading', { name: '対局結果' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=P1').first()).toBeVisible();

    // 最終順位の各行に得点（例「41 VP」）が出る
    const ranking = page.getByRole('list', { name: '最終順位' });
    await expect(ranking.getByRole('listitem')).toHaveCount(4);
    expect(await ranking.innerText()).toMatch(/-?\d+\s?VP/);
});

test('⑦ worker drag ghost matches worker token size', async ({ page }) => {
    await startDefaultLocalGame(page);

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
    await page.getByRole('button',{name:'ゲーム開始',exact:true}).click();

    const boardRoot = page.locator('.game-layout.phone-portrait');
    await expect(boardRoot).toBeVisible({ timeout: 10000 });
    await expect(boardRoot.locator('.ph-topbar')).toBeVisible();
    await expect(boardRoot.locator('.ph-topbar')).toContainText('ラウンド');
    await expect(boardRoot.locator('.ph-opp')).toHaveCount(3);
    await page.getByRole('button',{name:'メニュー',exact:true}).tap();
    await expect(page.getByRole('button',{name:'対戦の記録'})).toBeVisible();
    await page.getByRole('button',{name:'閉じる',exact:true}).tap();
    await boardRoot.locator('.ph-opp').first().tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button',{name:'閉じる',exact:true}).tap();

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
        await page.addInitScript(() => { Math.random = () => 0.01; });
        await openLocalSetup(page);
        await expect(page.getByRole('button', { name: 'ゲーム開始', exact: true })).toBeInViewport({ ratio: 1 });
        await page.getByRole('button', { name: 'みんなで対戦', exact: true }).tap();
        await page.getByRole('button', { name: '4人', exact: true }).tap();
        await page.getByRole('button', { name: /Glory/ }).tap();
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

        // Phase 3 (§12): 配置可能な職場はタップで即時配置し、使用済みは駒で表示（常設の「使用中」スタンプなし）
        await quarry.tap();
        await expect(quarry.locator('.ph-chip')).toBeVisible();
        await expect(quarry.locator('.ph-hanko')).toHaveCount(0);
        // 使用済みの職場をタップすると詳細シートが開き「使用中です」と確認できる
        await quarry.tap();
        await expect(page.getByRole('dialog', { name: '採石場' })).toContainText('使用中です');
        await page.getByRole('button', { name: '閉じる', exact: true }).tap();

        // 複数配置可（鉱山）もタップで即時配置
        await page.locator('[data-workplace-id="mine"]').tap();
        await expect(page.locator('[data-workplace-id="mine"] .ph-chip')).toBeVisible();
        await expect(page.locator('[data-workplace-id="mine"] .ph-hanko')).toHaveCount(0);
    });
}

test('@landscape-phone 学習AIに切り替えると4人戦を開始して対局を記録する', async ({ page }) => {
    await page.addInitScript(() => {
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
    await expect(page.locator('.ls-seat-chip-role')).toHaveText(['あなた', 'Garnet', 'Garnet', 'Garnet']);
    await page.getByRole('button', { name: 'みんなで対戦', exact: true }).tap();
    await expect(page.getByRole('button', { name: /Glory/ })).toBeVisible();
    await page.getByRole('button', { name: 'Garnet と対戦', exact: true }).tap();
    await openDetails(page);
    await page.getByRole('combobox', { name: 'AIの手の選び方' }).selectOption('sample');
    await openDetails(page);
    await page.getByRole('slider', { name: /AIの追加待ち時間/ }).fill('2000');
    const model = page.waitForResponse(response => response.url().endsWith('/ai/glory-r3-v3.json'));
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    expect((await model).ok()).toBe(true);
    await expect(page.locator('.phone-landscape .ph-opp')).toHaveCount(3);
    // Phase 3 (§7): 常設手番帯は廃止し、手番プレイヤー領域の強調（.active）で識別する
    await expect(page.locator('.ph-turn-strip')).toHaveCount(0);
    await expect(page.locator('.phone-landscape .ph-opp.active, .ph-topbar.is-my-turn')).toHaveCount(1);
    await expect(page.locator('.area-my-field')).toHaveAttribute('data-player-id', '0');
    await expect(page.locator('.ph-topbar[data-player-id="0"] .ph-money')).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
        const key = localStorage.getItem('ne-learned-replay-latest');
        return key ? JSON.parse(localStorage.getItem(key) ?? '{}').selection : null;
    })).toBe('sample');
});

test('@landscape-phone 給料日の支出と新しいラウンドが表示される', async ({ page }) => {
    await page.addInitScript(() => { Math.random = () => 0.01; });
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'みんなで対戦', exact: true }).tap();
    await page.getByRole('button', { name: '2人', exact: true }).tap();
    await page.getByRole('button', { name: /Basic/ }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    for (const workplace of ['quarry', 'mine', 'mine', 'mine']) {
        await page.locator(`[data-workplace-id="${workplace}"]`).tap();
        await page.waitForTimeout(200);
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
        await expect(page.getByRole('button', { name: '速い（探索なし）', exact: true })).toHaveAttribute('aria-pressed', 'true');
        await page.getByRole('button', { name: '強い（先読みあり）', exact: true }).tap();
        await openDetails(page);
        await page.getByRole('slider', { name: /AIの追加待ち時間/ }).fill('0');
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

test('@landscape-phone CPUの配置をメニューで止め、途中終了しても対局ログが残る', async ({ page }) => {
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
    await page.getByRole('button', { name: '強い（先読みあり）', exact: true }).tap();
    await openDetails(page);
    await page.getByRole('slider', { name: /AIの追加待ち時間/ }).fill('500');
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
    await exit.getByRole('button', { name: '対局に戻る' }).tap();
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await page.getByRole('button', { name: 'CPUの設定', exact: true }).tap();
    await page.getByRole('button', { name: '最速', exact: true }).tap();
    await page.getByRole('button', { name: '保存して閉じる', exact: true }).tap();
    await expect.poll(firstMove).toBe('quarry');
    await page.getByRole('button', { name: 'メニュー', exact: true }).tap();
    await page.getByRole('button', { name: '対局を終了', exact: true }).tap();
    await exit.getByRole('button', { name: '対局を終了', exact: true }).tap();
    await expect(titleScreen(page).locator(LOCAL_MENU_BUTTON)).toBeVisible();
    expect(await firstMove()).toBe('quarry');
});

test('@landscape-phone 縦持ちでは案内が建物・手札に重ならず、職場はカードの上からも縦に送れる', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => { Math.random = () => 0.01; });
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'みんなで対戦', exact: true }).tap();
    await page.getByRole('button', { name: '4人', exact: true }).tap();
    await page.getByRole('button', { name: /Glory/ }).tap();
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
    expect(firstRowCols).toBe(5);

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

test('@landscape-phone 縦持ちメセナ上達モード：手番切替で職場5列とカード寸法が跳ねず、1行ヒントはタップで詳細、判定はヘッダーに重ならない', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 402, height: 874 });
    await page.addInitScript(() => {
        const randomValues = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = array => {
            if (array instanceof Uint32Array && array.length === 1) { array[0] = 7; return array; }
            return randomValues(array);
        };
    });
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'Mécénat（メセナ）' }).tap();
    await page.getByRole('button', { name: /Bronze/ }).tap();
    await page.getByRole('button', { name: 'オン', exact: true }).tap();
    await openDetails(page);
    await page.locator('input[type="range"]').first().fill('1500');
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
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

    // 相手の手番
    const opp = await snap();
    expect(opp.cols).toBe(5);
    expect(opp.hintH).toBe(32);
    expect(opp.layoutBottom).toBe(874);
    expect(opp.bodyBg).toBe(opp.layoutBg);

    // 自分の手番＆推奨確定
    await expect(page.locator('.ph-topbar.is-my-turn')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.assist-hint-bar')).toContainText('推奨', { timeout: 45_000 });
    const mine = await snap();
    expect(mine.cols).toBe(5);
    expect(mine.cardW).toBe(opp.cardW);
    expect(mine.cardH).toBe(opp.cardH);
    expect(mine.hintH).toBe(opp.hintH);

    // タップで詳細シートが開き、閉じられる
    await page.locator('.assist-hint-bar').tap();
    const detail = page.getByRole('dialog', { name: 'AI先読みの詳細' });
    await expect(detail).toBeVisible();
    await detail.getByRole('button', { name: '閉じる', exact: true }).tap();
    await expect(detail).toHaveCount(0);

    // 着手後の判定トーストはヘッダー（.ph-topbar）に重ならない
    await page.locator('[data-workplace-id="mine"]').tap();
    const toast = page.locator('.assist-toast');
    await expect(toast).toBeVisible({ timeout: 30_000 });
    const toastBox = (await toast.boundingBox())!;
    const topbarBox = (await page.locator('.ph-topbar').boundingBox())!;
    expect(toastBox.y).toBeGreaterThanOrEqual(topbarBox.y + topbarBox.height);
});

test('@landscape-phone 上達モード：候補手の勝率がカードの札に常に出て、選んだ手が判定される', async ({ page }) => {
    test.setTimeout(120_000);
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'オン', exact: true }).tap();
    await openDetails(page);
    await page.getByRole('slider', { name: /AIの追加待ち時間/ }).fill('0');
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await page.locator('.game-layout').waitFor({ timeout: 20_000 });
    // ボタンなし：上達モードならヒントは常に出る
    await expect(page.locator('.assist-pill')).toHaveCount(0);
    // カード外枠の小さな推奨マークと、職場トレイ下の専用ヒント行が出る
    await expect(page.locator('.assist-badge').first()).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.assist-hint-bar')).toContainText(/1位見込み|候補度/);
    await expect(page.locator('.assist-panel')).toHaveCount(0);
    // 推奨マーク（カード左上角）のすぐ右下にあるカード本体をタップする
    const box = (await page.locator('.assist-badge[data-place="0"]').first().boundingBox())!;
    await page.mouse.click(box.x + 28, box.y + 36);
    const place = page.getByRole('button', { name: 'ここに置く', exact: true });
    if (await place.isVisible().catch(() => false)) {
        // 拡大表示の上には札を重ねない
        await expect(page.locator('.assist-badge')).toHaveCount(0);
        await place.tap();
    }
    const toast = page.locator('.assist-toast');
    await expect(toast).toHaveText(/最善|好手/, { timeout: 30_000 });
    const toastBox = (await toast.boundingBox())!;
    const topbarBox = (await page.locator('.ph-topbar').boundingBox())!;
    expect(toastBox.y).toBeGreaterThanOrEqual(topbarBox.y + topbarBox.height);
});

test('@landscape-phone ホームから設定の階層を戻り、音量と演出を復元する', async ({page}) => {
    await page.setViewportSize({width:402,height:874});
    await page.goto(BASE_URL);
    await page.getByRole('button',{name:'設定',exact:true}).tap();
    const settings = page.getByRole('dialog',{name:'設定',exact:true});
    await settings.getByRole('slider').first().fill('0.42');
    await settings.getByRole('button',{name:'街',exact:true}).tap();
    await settings.getByRole('button',{name:/BGMの曲/}).tap();
    await expect(page.getByRole('dialog',{name:'BGMの曲'})).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog',{name:'BGMの曲'})).toHaveCount(0);
    await expect(settings).toBeVisible();
    await page.goBack();
    await expect(settings).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.home-scene iframe')).toHaveAttribute('src',/t2.html$/);
    await page.getByRole('button',{name:'設定',exact:true}).tap();
    await expect(settings.getByRole('slider').first()).toHaveValue('0.42');
});

test('@landscape-phone 席別設定を復元し、対戦中の図鑑から同じ盤面に戻る',async ({page})=>{
    await page.setViewportSize({width:402,height:874});
    await openLocalSetup(page);
    await page.getByRole('button',{name:/Basic/}).tap();
    await page.getByRole('button',{name:'4人',exact:true}).tap();
    const seats = (n:number)=>page.getByRole('group',{name:'P'+n+'の担当'});
    await seats(2).getByText('人間',{exact:true}).tap();
    await seats(3).getByText('戦略',{exact:true}).tap();
    await page.reload();
    await expect(seats(2).getByText('人間',{exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(seats(3).getByText('戦略',{exact:true})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'みんなで対戦'}).tap();
    await page.getByRole('button',{name:'ゲーム開始'}).tap();
    const board = page.locator('.game-layout');
    await expect(board).toBeVisible();
    await board.evaluate(el=>el.setAttribute('data-qa-instance','original'));
    await page.getByRole('button',{name:'メニュー',exact:true}).tap();
    await page.getByRole('button',{name:'設定',exact:true}).tap();
    await page.getByRole('button',{name:'カード一覧',exact:true}).tap();
    await expect(page.locator('.cg-grid-item').first()).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog',{name:'設定',exact:true})).toBeVisible();
    await page.goBack();
    await expect(page.locator('.desk-sheet')).toHaveCount(0);
    await expect(board).toHaveAttribute('data-qa-instance','original');
});

test('@landscape-phone 図鑑の詳細で再読込した後も一度でホームに戻れる', async ({page})=>{
    await page.setViewportSize({width:402,height:874});
    await page.goto('./');
    await page.getByRole('button',{name:'カード一覧'}).click();
    await page.locator('.cg-grid-item').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.reload();
    await expect(page.locator('.cg-grid-item').first()).toBeVisible();
    await page.getByRole('button',{name:'戻る',exact:true}).click();
    await expect(page.locator('.ne-home')).toBeVisible();
});

test('@landscape-phone カード詳細を閲覧中でもCPUが進行し、自分の手番になっても強制終了されない', async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await openLocalSetup(page);
    await page.getByRole('button', { name: 'CPU と対戦', exact: true }).tap();
    await page.getByRole('button', { name: 'ゲーム開始', exact: true }).tap();
    await expect(page.locator('.game-layout.phone-portrait')).toBeVisible({ timeout: 10000 });

    // 手札カードをタップして詳細シートを開く（非選択フェーズなので詳細シートが開く）
    await page.locator('.hand-fan .hand-card').first().tap();
    const sheet = page.locator('.ph-sheet');
    await expect(sheet).toBeVisible();
    // 自分の手番になっても詳細シートが勝手に閉じられず、手番通知が表示される
    await expect(sheet.locator('.ph-sheet-turn-notice')).toBeVisible({ timeout: 15000 });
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
