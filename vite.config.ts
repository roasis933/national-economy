import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'
import { learnedReplayArchive } from './scripts/learned-replay-archive'

export default defineConfig({
    plugins: [react(), tailwindcss(), learnedReplayArchive()],
    base: '/national-economy/',
    build: {
        rollupOptions: {
            input: {
                main: resolve(__dirname, 'index.html'),
                guide: resolve(__dirname, 'guide.html'),
                test: resolve(__dirname, 'test.html'),
            },
        },
    },
    server: {
        host: true,  // LANアクセスを許可（0.0.0.0でリッスン）
        fs: {
            deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/match-logs/**'],
        },
    },
})
