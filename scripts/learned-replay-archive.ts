import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Plugin, ViteDevServer } from 'vite';
import { isLocalReplayAddress, LEARNED_REPLAY_ROUTE } from '../src/learnedReplayArchive';

const MAX_BYTES = 1024 * 1024;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
type Replay = { format: string; seed: number; startedAt: string; actions: unknown[]; finalScores?: unknown[] };

function parseReplay(json: string): Replay | null {
    const value: Replay | null = JSON.parse(json);
    if (!value || value.format !== 'national-economy-web.learned-replay.v1' ||
        !Number.isInteger(value.seed) || value.seed < 0 || value.seed > 0xffffffff ||
        typeof value.startedAt !== 'string' || !TIMESTAMP.test(value.startedAt) ||
        !Array.isArray(value.actions) || (value.finalScores !== undefined && !Array.isArray(value.finalScores))) return null;
    return value;
}

function archiveReplay(directory: string, replay: Replay, json: string) {
    const path = resolve(directory, `${replay.seed}-${replay.startedAt.replaceAll(':', '-')}.json`);
    if (existsSync(path)) {
        const previous = parseReplay(readFileSync(path, 'utf8'));
        if (previous && (previous.finalScores || previous.actions.length > replay.actions.length ||
            (previous.actions.length === replay.actions.length && !replay.finalScores))) return;
    }
    mkdirSync(directory, { recursive: true });
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
        writeFileSync(temp, json, { flag: 'wx' });
        renameSync(temp, path);
    } finally {
        rmSync(temp, { force: true });
    }
}

export function learnedReplayArchive(): Plugin {
    function configure(server: Pick<ViteDevServer, 'config' | 'middlewares'>) {
        const directory = resolve(server.config.root, 'match-logs');
        const endpoint = server.config.base + LEARNED_REPLAY_ROUTE;
        server.middlewares.use((req, res, next) => {
            const requestPath = req.url?.split('?')[0];
            if (requestPath !== endpoint) return next();
            const end = (status: number) => {
                res.statusCode = status;
                res.setHeader('Cache-Control', 'no-store');
                res.end();
            };
            if (req.method !== 'POST') return end(405);
            const origin = req.headers.origin;
            let originUrl: URL;
            try {
                if (!origin || !isLocalReplayAddress(req.socket.remoteAddress ?? '')) return end(403);
                originUrl = new URL(origin);
            } catch {
                return end(403);
            }
            if (originUrl.host !== req.headers.host || !isLocalReplayAddress(originUrl.hostname)) return end(403);
            if (req.headers['content-type']?.split(';')[0] !== 'application/json') return end(415);
            if (Number(req.headers['content-length']) > MAX_BYTES) return end(413);

            let bytes = 0;
            const chunks: Buffer[] = [];
            req.on('data', (chunk: Buffer) => {
                bytes += chunk.length;
                if (bytes <= MAX_BYTES) chunks.push(chunk);
                else if (!res.writableEnded) end(413);
            });
            req.on('error', () => { if (!res.writableEnded) end(400); });
            req.on('end', () => {
                if (res.writableEnded) return;
                const json = Buffer.concat(chunks).toString('utf8');
                let replay: Replay | null;
                try {
                    replay = parseReplay(json);
                } catch {
                    return end(400);
                }
                if (!replay) return end(400);
                try {
                    archiveReplay(directory, replay, json);
                    return end(204);
                } catch {
                    return end(503);
                }
            });
        });
    }
    return { name: 'learned-replay-archive', configureServer: configure, configurePreviewServer: configure };
}
