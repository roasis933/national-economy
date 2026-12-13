// スマホ横向きの確認用：Edge を「指で触る端末」として開く（npm run phone）。
// Alt+1〜4 で端末の大きさを切り替える。切り替えても対戦はそのまま、窓の大きさも自動で合わせる。
// 開発サーバー（npm run dev）を先に起動しておくこと。窓を閉じると終わる。
// 窓は一番左のモニターに出す（PHONE_MONITOR=main で主モニター）。拡大率はモニターに収まる最大にする（PHONE_SCALE で指定も可）。
import { execSync } from 'node:child_process';
import { chromium, devices } from '@playwright/test';

const URL = process.argv[2] ?? 'http://localhost:5173/national-economy/';
const PRESETS = [
    { key: '1', name: 'iPhone 17 横', width: 874, height: 402 },
    { key: '2', name: 'iPhone 17 Pro Max 横', width: 956, height: 440 },
    { key: '3', name: 'iPhone SE 横', width: 667, height: 375 },
    { key: '4', name: '小さめの Android 横', width: 800, height: 360 },
];
// 窓の枠・タブ・アドレスバーのぶん（拡大前の大きさ。Edge で実測）
const FRAME_W = 22;
const FRAME_H = 92;
const MARKER = '--phone-preview-window'; // 窓を探すための目印（Edge は知らない引数を無視する）

function powershell(script) {
    script = "$ProgressPreference = 'SilentlyContinue'; " + script;
    return execSync('powershell -NoProfile -EncodedCommand ' + Buffer.from(script, 'utf16le').toString('base64'), { encoding: 'utf8' });
}

// モニターの一覧（Windows の作業領域、実ピクセル）
function listMonitors() {
    try {
        const out = powershell("Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Screen]::AllScreens | ForEach-Object { '{0},{1},{2},{3},{4}' -f $_.WorkingArea.X,$_.WorkingArea.Y,$_.WorkingArea.Width,$_.WorkingArea.Height,$_.Primary }");
        return out.trim().split(String.fromCharCode(10)).map(line => {
            const [x, y, w, h, primary] = line.trim().split(',');
            return { x: +x, y: +y, w: +w, h: +h, primary: primary === 'True' };
        });
    } catch {
        return [];
    }
}

const monitors = listMonitors();
const monitor = process.env.PHONE_MONITOR === 'main'
    ? monitors.find(m => m.primary)
    : [...monitors].sort((a, b) => a.x - b.x)[0];
const maxW = Math.max(...PRESETS.map(p => p.width)) + FRAME_W;
const maxH = Math.max(...PRESETS.map(p => p.height)) + FRAME_H;
const fitScale = monitor ? Math.min((monitor.w - 24) / maxW, (monitor.h - 24) / maxH) : 2.4;
const SCALE = Number(process.env.PHONE_SCALE ?? Math.min(2.4, Math.floor(fitScale * 10) / 10));

// 窓を指定のモニターへ移す。Edge の座標は拡大率の影響でずれるので、Windows の機能で実ピクセル指定で動かす
function moveWindowToMonitor() {
    if (!monitor) return;
    try {
        powershell([
            "Add-Type -Name W -Namespace U -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetWindowPos(System.IntPtr h, System.IntPtr a, int x, int y, int cx, int cy, uint f);'",
            `$p = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -match '${MARKER}' -and $_.CommandLine -notmatch '--type=' } | Select-Object -First 1`,
            '$h = (Get-Process -Id $p.ProcessId).MainWindowHandle',
            `[U.W]::SetWindowPos($h, [System.IntPtr]::Zero, ${monitor.x + 12}, ${monitor.y + 12}, 0, 0, 0x0015) | Out-Null`,
        ].join('; '));
    } catch (e) {
        console.log('窓の移動に失敗しました:', e.message);
    }
}

const ua = devices['iPhone 13 landscape'].userAgent;
const browser = await chromium.launch({
    channel: 'msedge',
    headless: false,
    args: [`--force-device-scale-factor=${SCALE}`, `--window-size=${PRESETS[0].width + FRAME_W},${PRESETS[0].height + FRAME_H}`, MARKER],
});
const ctx = await browser.newContext({ userAgent: ua, viewport: { width: PRESETS[0].width, height: PRESETS[0].height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const { windowId } = await cdp.send('Browser.getWindowForTarget');

async function applyPreset(preset) {
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: preset.width + FRAME_W, height: preset.height + FRAME_H } });
    await page.setViewportSize({ width: preset.width, height: preset.height });
    await page.evaluate(({ name, width, height }) => window.__phonePreviewToast?.(`${name}  ${width}×${height}`), preset).catch(() => {});
}

await page.exposeBinding('__phonePreviewSet', async (_src, key) => {
    const preset = PRESETS.find(p => p.key === key);
    if (preset) await applyPreset(preset);
});

// ページを読み直しても効くように、キー操作と表示はページの読み込みごとに入れる
await page.addInitScript(() => {
    window.__phonePreviewToast = (text) => {
        let el = document.getElementById('__phone-preview-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = '__phone-preview-toast';
            el.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:2147483647;padding:6px 12px;border-radius:6px;background:#000c;color:#fff;font:12px system-ui;pointer-events:none;transition:opacity .3s';
            document.documentElement.appendChild(el);
        }
        el.textContent = text;
        el.style.opacity = '1';
        clearTimeout(window.__phonePreviewTimer);
        window.__phonePreviewTimer = setTimeout(() => { el.style.opacity = '0'; }, 1400);
    };
    window.addEventListener('keydown', (e) => {
        if (e.altKey && /^[1-9]$/.test(e.key)) {
            e.preventDefault();
            window.__phonePreviewSet?.(e.key);
        }
    }, true);
});

await page.goto(URL);
moveWindowToMonitor();
await applyPreset(PRESETS[0]);
console.log(`scale=${SCALE} Alt+1-4: ` + PRESETS.map(p => `${p.key}=${p.width}x${p.height}`).join(' / '));
await new Promise(resolve => browser.on('disconnected', resolve));
