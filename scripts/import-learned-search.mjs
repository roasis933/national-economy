import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const revision = '873a43e';
const upstreamRevision = '431c0ed4cb9f2331edb6356ed8abe53fa4423e34';
const gitFile = (repo, rev, file) => execFileSync('git', ['-C', repo, 'show', `${rev}:${file}`]);

async function replaceSource(temp, file, before, after) {
    const target = path.join(temp, file);
    const source = await readFile(target, 'utf8');
    if (source.split(before).length !== 2) throw new Error(`Unexpected ${file}: ${before}`);
    await writeFile(target, source.replace(before, () => after));
}

export async function stagePinnedSearch(temp, research, upstream) {
    await mkdir(path.join(temp, 'vendor'), { recursive: true });
    for (const name of ['game', 'types', 'cards', 'base_cards', 'glory_cards', 'bots']) {
        await writeFile(path.join(temp, 'vendor', `${name}.ts`), gitFile(upstream, upstreamRevision, `src/${name}.ts`));
    }
    execFileSync('git', ['apply'], { cwd: path.join(temp, 'vendor'), input: gitFile(research, revision, 'engine.patch') });
    for (const name of ['environment', 'policy', 'profile', 'runtime', 'search', 'search_pool']) {
        await writeFile(path.join(temp, `${name}.ts`), gitFile(research, revision, `${name}.ts`));
    }
    await replaceSource(temp, 'environment.ts', "'./vendor/node_modules/boardgame.io/core'", "'boardgame.io/core'");
}

async function adaptBrowserSources(temp) {
    const replace = (file, before, after) => replaceSource(temp, file, before, after);
    // Match.step and human replay share the same commit and reshuffle tracking.
    await replace('environment.ts', 'private execute(state: GameState, runtime: Runtime, move: Move, commit: boolean)',
        'private execute(state: GameState, runtime: Runtime, move: Move, commit: boolean, webReplay = false)');
    await replace('environment.ts', 'playerID: String(actor)}, move[1])', 'playerID: String(actor), webReplay}, move[1])');
    await replace('environment.ts', '        if (++this.steps > MAX_STEPS)', `        this.commitMove(candidate.move);
    }

    replayAcceptedMove(move: Move): void {
        if (this.done || !Object.prototype.hasOwnProperty.call(MOVES, move[0]) || move[0].startsWith('debug_'))
            throw new Error('Invalid recorded move');
        this.commitMove(move, true);
    }

    private commitMove(move: Move, webReplay = false): void {
        if (++this.steps > MAX_STEPS)`);
    await replace('environment.ts', 'this.execute(this.state, this.runtime, candidate.move, true)', 'this.execute(this.state, this.runtime, move, true, webReplay)');
    await replace('environment.ts', 'if (this.keepLog) this.actions.push(candidate.move);', 'if (this.keepLog) this.actions.push(move);');
    // Recorded moves obey the Web rule. Hypothetical rollouts retain the evaluated research engine.
    await replace('vendor/game.ts', 'confirmDiscard: ({ G, ctx, events, playerID }) =>',
        'confirmDiscard: ({ G, ctx, events, playerID, webReplay }) =>');
    await replace('vendor/game.ts', "ds.reason.includes('モダニズム')", `webReplay
                ? ds.callbackAction === 'build_cost' && G.buildState?.action === 'gl_modernism_construction'
                : ds.reason.includes('モダニズム')`);

    await replace('policy.ts', "const bytes = Buffer.from(b64, 'base64');",
        'const bytes = Uint8Array.from(atob(b64), char => char.charCodeAt(0));\n    const view = new DataView(bytes.buffer);');
    await replace('policy.ts', 'bytes.readFloatLE(i * 4)', 'view.getFloat32(i * 4, true)');
    await writeFile(path.join(temp, 'search_pool.ts'), `export function searchPool(): never {
    throw new Error('Parallel Node rollouts are unavailable in the browser');
}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const temp = await mkdtemp(path.join(tmpdir(), 'ne-search-source-'));
    try {
        await stagePinnedSearch(temp, path.resolve(process.argv[2] ?? '../glory-rl'), path.resolve(process.argv[3] ?? '.'));
        await adaptBrowserSources(temp);
        const result = await build({
            stdin: { contents: "export { Match } from './environment'; export { loadNet } from './policy'; export { searchDecide } from './search';",
                resolveDir: temp },
            absWorkingDir: temp, write: false, bundle: true, platform: 'browser', format: 'esm', target: 'es2020',
            external: ['boardgame.io/core'], define: { __PROF__: 'false' },
        });
        const output = new URL('../src/learnedSearchEngine.mjs', import.meta.url);
        await writeFile(output, `// Generated from glory-rl ${revision} with scripts/import-learned-search.mjs.\n${result.outputFiles[0].text}`);
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
}
