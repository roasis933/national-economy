import { test, expect } from '@playwright/test';

// Live PeerJS test. Keep separate from the offline acceptance suite.
test('招待リンクから別プレイヤーが参加し、両端末でプレイを開始する', async ({browser,baseURL})=>{
    test.setTimeout(90000);
    const options = {viewport:{width:402,height:874}, hasTouch:true};
    const host = await browser.newPage(options);
    const guest = await browser.newPage(options);
    try {
        await host.goto(baseURL!);
        await host.getByRole('button',{name:'オンライン対戦'}).click();
        await host.locator('.onl-name-input').fill('はる');
        await host.getByRole('button',{name:/ルームを作成/}).click();
        const code = host.locator('.onl-room-code');
        await expect(code).toHaveText(/^\d{4}$/,{timeout:20000});
        await expect(host.locator('.onl-footer button')).toBeDisabled();
        const invite = new URL(baseURL!);
        invite.searchParams.set('room', (await code.innerText()).trim());
        await guest.goto(invite.href);
        await expect(guest.locator('.onl-code-input')).toHaveValue(invite.searchParams.get('room')!);
        await guest.locator('.onl-name-input').fill('そら');
        await guest.getByRole('button',{name:'参加する'}).click();
        await expect(host.locator('.onl-arena')).toContainText('そら',{timeout:20000});
        await expect(guest.locator('.onl-arena')).toContainText('はる');
        await expect(guest.getByRole('button',{name:'ゲーム開始'})).toHaveCount(0);
        await host.getByRole('button',{name:'ゲーム開始'}).click();
        for (const page of [host,guest]) {
            await expect(page.locator('.game-layout')).toBeVisible({timeout:15000});
            await expect(page.locator('.ph-opp')).toHaveCount(1);
        }
    } finally {
        await guest.close();
        await host.close();
    }
});

test('空席を飛ばして人数を減らせず、交代参加後に全席で開始できる', async ({browser,baseURL})=>{
    test.setTimeout(90000);
    const pages = await Promise.all(Array.from({length:4},()=>browser.newPage({viewport:{width:402,height:874}, hasTouch:true})));
    const [host,first,third,replacement] = pages;
    try {
        await host.goto(baseURL!);
        await host.getByRole('button',{name:'オンライン対戦'}).click();
        await host.getByRole('button',{name:/ルームを作成/}).click();
        const code = host.locator('.onl-room-code');
        await expect(code).toHaveText(/^\d{4}$/,{timeout:20000});
        await host.getByRole('button',{name:'3人', exact:true}).click();
        const invite = new URL(baseURL!);
        invite.searchParams.set('room', (await code.innerText()).trim());
        const table = host.locator('.onl-arena');
        async function join(page: typeof host, name:string) {
            await page.goto(invite.href);
            await page.locator('.onl-name-input').fill(name);
            await page.getByRole('button',{name:'参加する'}).click();
            await expect(table).toContainText(name,{timeout:20000});
        }
        await join(first,'うみ');
        await join(third,'りく');
        await first.close();
        await expect(table).not.toContainText('うみ',{timeout:20000});
        await expect(host.getByRole('button',{name:'2人',exact:true})).toBeDisabled();
        await expect(host.locator('.onl-footer button')).toBeDisabled();
        await join(replacement,'つき');
        await host.getByRole('button',{name:'ゲーム開始'}).click();
        for (const page of [host,third,replacement]) {
            await expect(page.locator('.ph-opp')).toHaveCount(2,{timeout:15000});
        }
    } finally {
        await Promise.all(pages.map(page=>page.close()));
    }
});

test('トウキョウ：ホストと参加者で対局し、新宿駅の選択がホスト経由で両端末に反映され、再接続しても続く', async ({browser,baseURL})=>{
    test.setTimeout(120000);
    const options = {viewport:{width:402,height:874}, hasTouch:true};
    const host = await browser.newPage(options);
    const guest = await browser.newPage(options);
    try {
        await host.goto(baseURL!);
        await host.getByRole('button',{name:'オンライン対戦'}).click();
        await host.locator('.onl-name-input').fill('はる');
        await host.getByRole('button',{name:/ルームを作成/}).click();
        const code = host.locator('.onl-room-code');
        await expect(code).toHaveText(/^\d{4}$/,{timeout:20000});
        await host.getByRole('group',{name:'ゲームバージョン'}).getByRole('button',{name:/Tokyo/}).click();
        await expect(host.getByRole('group',{name:'ゲームバージョン'}).getByRole('button',{name:/Tokyo/})).toHaveAttribute('aria-pressed','true');
        const invite = new URL(baseURL!);
        invite.searchParams.set('room', (await code.innerText()).trim());
        await guest.goto(invite.href);
        await guest.locator('.onl-name-input').fill('そら');
        await guest.getByRole('button',{name:'参加する'}).click();
        await expect(host.locator('.onl-arena')).toContainText('そら',{timeout:20000});
        // 参加者のロビーにもトウキョウと表示される
        await expect(guest.locator('body')).toContainText('トウキョウ');
        await host.getByRole('button',{name:'ゲーム開始'}).click();
        for (const page of [host,guest]) {
            await expect(page.locator('.game-layout')).toBeVisible({timeout:15000});
            await expect(page.locator('.ph-opp')).toHaveCount(1);
            await expect(page.locator('[data-workplace-id="shinjuku"]')).toBeVisible();
            // 開始の通知は3秒で自動的に閉じる
            await expect(page.getByRole('dialog',{name:'ゲーム開始'})).toHaveCount(0,{timeout:6000});
        }
        // 手番の人が新宿駅に置き、公開された3枚から1枚を選んで確定する（特殊モーダルの操作）
        await expect.poll(async()=> (await host.locator('.ph-topbar.is-my-turn').count()) + (await guest.locator('.ph-topbar.is-my-turn').count()),{timeout:20000}).toBe(1);
        const actor = (await host.locator('.ph-topbar.is-my-turn').count()) ? host : guest;
        const watcher = actor === host ? guest : host;
        const handBefore = await actor.locator('.hand-fan .hand-card').count();
        await actor.locator('[data-workplace-id="shinjuku"]').tap();
        await actor.getByRole('dialog',{name:'新宿駅'}).getByRole('button',{name:'ここに置く',exact:true}).tap();
        const modal = actor.getByRole('dialog',{name:'新宿駅'});
        await expect(modal.locator('.ne-design-card')).toHaveCount(3,{timeout:10000});
        // 相手の端末には選択モーダルが出ない
        await expect(watcher.locator('.ne-design-card')).toHaveCount(0);
        await modal.locator('.ne-design-card').first().tap();
        await modal.getByRole('button',{name:'確定',exact:true}).tap();
        await expect(modal).toHaveCount(0);
        await expect(actor.locator('.hand-fan .hand-card')).toHaveCount(handBefore + 1,{timeout:10000});
        for (const page of [actor,watcher]) {
            await expect(page.locator('[data-workplace-id="shinjuku"] .ph-chip')).toBeVisible({timeout:10000});
        }
        // 参加者が再読み込みしても、同じ席で対局に戻れる
        await guest.reload();
        const rejoin = guest.getByRole('button',{name:'参加する'});
        if (await rejoin.isVisible({timeout:5000}).catch(()=>false)) await rejoin.click();
        await expect(guest.locator('.game-layout')).toBeVisible({timeout:20000});
        await expect(guest.locator('[data-workplace-id="shinjuku"] .ph-chip')).toBeVisible({timeout:15000});
    } finally {
        await guest.close();
        await host.close();
    }
});

test('空席をCPUで埋めて、ホスト＋参加者＋CPU2人の4人で対局が進み、途中から来た人はCPUの席に入れない', async ({browser,baseURL})=>{
    test.setTimeout(150000);
    const options = {viewport:{width:402,height:874}, hasTouch:true};
    const host = await browser.newPage(options);
    const guest = await browser.newPage(options);
    const late = await browser.newPage(options);
    try {
        for (const page of [host, guest]) await page.addInitScript(() => localStorage.setItem('ne_anim_speed', 'fastest'));
        await host.goto(baseURL!);
        await host.getByRole('button',{name:'オンライン対戦'}).click();
        await host.locator('.onl-name-input').fill('はる');
        await host.getByRole('button',{name:/ルームを作成/}).click();
        const code = host.locator('.onl-room-code');
        await expect(code).toHaveText(/^\d{4}$/,{timeout:20000});
        await host.getByRole('button',{name:'4人', exact:true}).click();
        await expect(host.locator('.onl-footer button')).toBeDisabled();
        await host.getByRole('button',{name:'空席をCPUで埋める'}).click();
        await expect(host.locator('.onl-footer button')).toHaveText('ゲーム開始（CPU 3人）');
        const invite = new URL(baseURL!);
        invite.searchParams.set('room', (await code.innerText()).trim());
        await guest.goto(invite.href);
        await guest.locator('.onl-name-input').fill('そら');
        await guest.getByRole('button',{name:'参加する'}).click();
        await expect(host.locator('.onl-arena')).toContainText('そら',{timeout:20000});
        await expect(host.locator('.onl-footer button')).toHaveText('ゲーム開始（CPU 2人）');
        // 参加者のロビーにも CPU の席が見える
        await expect(guest.locator('.onl-arena')).toContainText('CPU 3');
        // 人の席は両方とも CPU に代行させて、対局が進むことだけを見る
        await host.getByRole('button',{name:'自分の手番をCPUに任せる'}).first().click();
        await guest.getByRole('button',{name:'自分の手番をCPUに任せる'}).first().click();
        await host.getByRole('button',{name:/^ゲーム開始/}).click();
        for (const page of [host, guest]) {
            await expect(page.locator('.game-layout')).toBeVisible({timeout:15000});
            await expect(page.locator('.ph-opp-name', {hasText:'CPU 4'})).toHaveCount(1);
        }
        await expect(host.locator('.ph-topbar-left')).toContainText('第3', {timeout:100000});
        await expect(guest.locator('.ph-topbar-left')).toContainText('第3', {timeout:20000});

        // 対局中に招待リンクから来た人は、CPU の席に入れない
        await late.goto(invite.href);
        await late.locator('.onl-name-input').fill('りく');
        await late.getByRole('button',{name:'参加する'}).click();
        await expect(late.getByText('対局はすでに始まっています')).toBeVisible({timeout:20000});
        await expect(late.locator('.game-layout')).toHaveCount(0);
    } finally {
        await late.close();
        await guest.close();
        await host.close();
    }
});
