// スマホ向けの画面の点検：各画面を iPhone の縦・横の大きさで撮り、問題になりやすい所を数える。
// 使い方：npm run build && npx vite preview --port 4173 を起動してから
//   node scripts/phone-audit.mjs <出力フォルダ> [URL]
// Edge でノッチ（セーフエリア）を再現する（CDP の Emulation.setSafeAreaInsetsOverride）。
// ステータスバーとホームバーの位置に、半透明の帯を重ねて撮る（重なりが目で分かるように）。
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUT = path.resolve(process.argv[2] ?? 'phone-audit');
const URL = process.argv[3] ?? 'http://localhost:4173/national-economy/';
const ONLY = process.env.AUDIT_ONLY ? process.env.AUDIT_ONLY.split(',') : null;

const DEVICES = [
    { id: 'p390', label: '縦 390×844（iPhone 15/16/17）', width: 390, height: 844, insets: { top: 59, bottom: 34, left: 0, right: 0 } },
    { id: 'p375', label: '縦 375×667（iPhone SE）', width: 375, height: 667, insets: { top: 20, bottom: 0, left: 0, right: 0 } },
    { id: 'l844', label: '横 844×390', width: 844, height: 390, insets: { top: 0, bottom: 21, left: 59, right: 59 } },
];

const title = page => page.frameLocator('iframe[title="タイトル画面"]');
const go = async (page, name) => { await title(page).locator(`[data-go="${name}"]`).click(); await page.waitForTimeout(700); };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const tapIf = async (locator) => { if (await locator.count()) await locator.first().click().catch(() => {}); };

async function startCopper(page) {
    await go(page, 'ローカル対戦');
    await button(page, 'CPU と対戦').click();
    await page.getByRole('button', { name: /Mécénat/ }).click();
    await button(page, 'ゲーム開始').click();
    // 自分の番まで待つ
    for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(500);
        if (/あなたの(手)?番/.test(await page.locator('body').innerText())) break;
    }
    await page.waitForTimeout(800);
}

// 撮る画面：[名前, その画面まで進める手順]
const SCREENS = [
    ['01-title', async () => {}],
    ['02-settings', async page => { await title(page).getByRole('button', { name: '設定' }).click(); await page.waitForTimeout(600); }],
    ['03-local-garnet', async page => go(page, 'ローカル対戦')],
    ['04-local-copper', async page => {
        await go(page, 'ローカル対戦');
        await button(page, 'CPU と対戦').click();
        await page.getByRole('button', { name: /Mécénat/ }).click();
    }],
    ['05-local-passplay', async page => { await go(page, 'ローカル対戦'); await button(page, 'みんなで対戦').click(); }],
    ['06-online-menu', async page => go(page, 'オンライン対戦')],
    ['07-cards', async page => go(page, 'カード一覧')],
    ['08-rules-1', async page => go(page, '遊び方')],
    ['09-rules-2', async page => { await go(page, '遊び方'); await page.getByRole('button', { name: '次のページ' }).click(); await page.waitForTimeout(600); }],
    ['10-game', startCopper],
    ['11-game-place', async page => {
        await startCopper(page);
        await page.locator('[data-workplace-id="quarry"]').first().click();
        await page.waitForTimeout(600);
    }],
    ['12-game-menu', async page => { await startCopper(page); await tapIf(button(page, 'メニュー')); await page.waitForTimeout(600); }],
    ['13-game-log', async page => { await startCopper(page); await page.locator('button[aria-label="対戦ログ"], button[aria-label="LOG"]').first().evaluate(b => b.click()).catch(() => {}); await page.waitForTimeout(600); }],
    ['14-game-hand', async page => {
        await startCopper(page);
        const card = page.locator('.hand-fan .hand-card, .ph-hand .hand-card, [class*="hand"] [class*="card"]').first();
        await card.click().catch(() => {});
        await page.waitForTimeout(600);
    }],
];

async function overlay(page, device) {
    await page.evaluate(({ insets }) => {
        if (document.getElementById('__audit_overlay')) return;
        const add = (style) => {
            const div = document.createElement('div');
            div.className = '__audit_band';
            div.setAttribute('style', 'position:fixed;z-index:2147483647;pointer-events:none;background:rgba(255,0,80,.28);' + style);
            document.documentElement.append(div);
        };
        const root = document.createElement('i'); root.id = '__audit_overlay'; document.documentElement.append(root);
        if (insets.top) add(`left:0;right:0;top:0;height:${insets.top}px`);
        if (insets.bottom) add(`left:0;right:0;bottom:0;height:${insets.bottom}px`);
        if (insets.left) add(`top:0;bottom:0;left:0;width:${insets.left}px`);
        if (insets.right) add(`top:0;bottom:0;right:0;width:${insets.right}px`);
    }, device);
}

async function measure(page, device) {
    return page.evaluate(({ width, height, insets }) => {
        const visible = el => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05
                && r.bottom > 0 && r.right > 0 && r.top < height && r.left < width;
        };
        const name = el => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.className || el.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 30);
        const interactive = [...document.querySelectorAll('button, a[href], [role="button"], input, select, [data-workplace-id]')].filter(visible);
        const smallTaps = interactive.map(el => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.width < 44 || r.height < 44)
            .map(({ el, r }) => `${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
        const unsafe = interactive.map(el => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.top < insets.top - 2 || r.bottom > height - insets.bottom + 2 || r.left < insets.left - 2 || r.right > width - insets.right + 2)
            .map(({ el, r }) => `${name(el)} (${Math.round(r.left)},${Math.round(r.top)})`);
        const texts = new Map();
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const t = n.textContent.trim();
            if (!t || !n.parentElement || !visible(n.parentElement)) continue;
            const size = parseFloat(getComputedStyle(n.parentElement).fontSize);
            if (size < 12) texts.set(t.slice(0, 20), Math.round(size * 10) / 10);
        }
        const overflowX = document.documentElement.scrollWidth - width;
        return {
            smallTaps: [...new Set(smallTaps)].slice(0, 25), smallTapCount: smallTaps.length,
            unsafe: [...new Set(unsafe)].slice(0, 15),
            tinyText: [...texts].slice(0, 20).map(([t, s]) => `${t}（${s}px）`), tinyTextCount: texts.size,
            overflowX: overflowX > 1 ? overflowX : 0,
        };
    }, device);
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
const report = [];
for (const device of DEVICES) {
    for (const [screen, steps] of SCREENS) {
        if (ONLY && !ONLY.some(o => screen.startsWith(o))) continue;
        const context = await browser.newContext({
            viewport: { width: device.width, height: device.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        });
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: device.insets });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e).slice(0, 120)));
        let failed = '';
        try {
            await page.goto(URL + '?audit=' + Date.now());
            await title(page).locator('[data-go="ローカル対戦"]').waitFor({ timeout: 15000 });
            await page.waitForTimeout(800);
            await steps(page);
            await page.waitForTimeout(500);
        } catch (e) { failed = String(e).split('\n')[0].slice(0, 160); }
        const metrics = await measure(page, device).catch(e => ({ error: String(e) }));
        await overlay(page, device);
        const file = `${device.id}-${screen}.png`;
        await page.screenshot({ path: path.join(OUT, file) });
        report.push({ device: device.id, screen, file, failed, errors, ...metrics });
        console.log(`${device.id} ${screen}: taps<44 ${metrics.smallTapCount ?? '?'}, text<12 ${metrics.tinyTextCount ?? '?'}, unsafe ${metrics.unsafe?.length ?? '?'}, overflowX ${metrics.overflowX ?? '?'}${failed ? ' FAILED ' + failed : ''}`);
        await context.close();
    }
}
await browser.close();
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
