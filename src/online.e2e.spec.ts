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
