// メセナの先読み（研究側 glory-rl の mecenat/match.ts・search.ts・policy.ts）を、ブラウザ用の1ファイルにまとめる。
// 研究の採用版（2ad5873、M4b：64 世界。コードは 394c6ff と同じで、search.ts の戻り値に policyIndex が足されただけ）をそのまま使い、手で書き換えない。
// ブラウザ向けに変えるのは次の2つだけ（Glory の import-learned-search.mjs と同じ考え方）。
//   1. policy.ts の Buffer を atob と DataView に置き換える。
//   2. MecenatMatch に replayAcceptedMove を足す。Web で受け付けた手（取り消し・選び直しなど、研究の合法手の一覧に
//      無い手を含む）を、step() と同じ処理（混ぜ直しの追跡を含む）で打ち直す。step() 自体の動きは変えない。
// 使い方：node scripts/import-mecenat-search.mjs [../glory-rl]
//        node scripts/import-mecenat-search.mjs [../glory-rl] --check   （いまの写しが作り直しと同じか確かめる）
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

export const MECENAT_SEARCH_REVISION = '2ad5873';
const gitFile = (repo, file) => execFileSync('git', ['-C', repo, 'show', `${MECENAT_SEARCH_REVISION}:${file}`]);

async function replaceSource(temp, file, before, after) {
    const target = path.join(temp, file);
    const source = await readFile(target, 'utf8');
    if (source.split(before).length !== 2) throw new Error(`Unexpected ${file}: ${before}`);
    await writeFile(target, source.replace(before, () => after));
}

export async function stageMecenatSearch(temp, research) {
    await mkdir(path.join(temp, 'mecenat', 'web'), { recursive: true });
    const pin = JSON.parse(gitFile(research, 'mecenat/web/PIN.json').toString('utf8'));
    for (const file of Object.keys(pin.files)) await writeFile(path.join(temp, 'mecenat', 'web', file), gitFile(research, `mecenat/web/${file}`));
    for (const file of ['mecenat/match.ts', 'mecenat/search.ts', 'mecenat/perturb.ts', 'policy.ts']) {
        await writeFile(path.join(temp, file), gitFile(research, file));
    }
    return pin;
}

export async function adaptBrowserSources(temp) {
    const replace = (file, before, after) => replaceSource(temp, file, before, after);
    await replace('mecenat/match.ts', "        if (++this.steps > MAX_STEPS) throw new Error('Step limit: ' + this.diagnostic());",
        `        this.commitMove(candidate.move);
    }

    /** Web で受け付けた手を打ち直す（Web 用に足した口。step() と同じ処理で、混ぜ直しの追跡も続ける）。 */
    replayAcceptedMove(move: Move): void {
        if (this.done || !Object.prototype.hasOwnProperty.call(MOVES, move[0]) || move[0].startsWith('debug_'))
            throw new Error('Invalid recorded move');
        this.commitMove(move);
    }

    private commitMove(move: Move): void {
        if (++this.steps > MAX_STEPS) throw new Error('Step limit: ' + this.diagnostic());`);
    await replace('mecenat/match.ts', 'this.beforeStep(candidate.move)', 'this.beforeStep(move)');
    await replace('mecenat/match.ts', 'this.execute(this.state, candidate.move, true)', 'this.execute(this.state, move, true)');
    await replace('mecenat/match.ts', 'if (this.keepLog) this.actions.push(candidate.move);', 'if (this.keepLog) this.actions.push(move);');
    await replace('policy.ts', "const bytes = Buffer.from(b64, 'base64');",
        'const bytes = Uint8Array.from(atob(b64), char => char.charCodeAt(0));\n    const view = new DataView(bytes.buffer);');
    await replace('policy.ts', 'bytes.readFloatLE(i * 4)', 'view.getFloat32(i * 4, true)');
}

/** 写しの本文（先頭の注記を含む）を作る */
export async function generateMecenatSearchEngine(research) {
    const temp = await mkdtemp(path.join(tmpdir(), 'ne-mecenat-search-'));
    try {
        await stageMecenatSearch(temp, research);
        await adaptBrowserSources(temp);
        const result = await build({
            stdin: {
                contents: [
                    "export { MecenatMatch, DeterminizeError } from './mecenat/match';",
                    "export { searchDecide, rollout } from './mecenat/search';",
                    "export { loadNet, decide, forward } from './policy';",
                ].join('\n'),
                resolveDir: temp,
            },
            absWorkingDir: temp, write: false, bundle: true, platform: 'browser', format: 'esm', target: 'es2020',
            external: ['boardgame.io/core'], define: { __PROF__: 'false' }, logLevel: 'error',
        });
        return `// Generated from glory-rl ${MECENAT_SEARCH_REVISION} with scripts/import-mecenat-search.mjs.\n${result.outputFiles[0].text}`;
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const args = process.argv.slice(2);
    const research = path.resolve(args.find(a => !a.startsWith('--')) ?? '../glory-rl');
    const output = new URL('../src/mecenatSearchEngine.mjs', import.meta.url);
    const text = await generateMecenatSearchEngine(research);
    if (args.includes('--check')) {
        const current = (await readFile(output, 'utf8')).replace(/\r\n/g, '\n');
        if (current !== text.replace(/\r\n/g, '\n')) {
            console.error('src/mecenatSearchEngine.mjs differs from a fresh import of glory-rl ' + MECENAT_SEARCH_REVISION);
            process.exit(1);
        }
        console.log('src/mecenatSearchEngine.mjs matches glory-rl ' + MECENAT_SEARCH_REVISION);
    } else {
        await writeFile(output, text);
        console.log('wrote src/mecenatSearchEngine.mjs from glory-rl ' + MECENAT_SEARCH_REVISION);
    }
}
