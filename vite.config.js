import { defineConfig } from 'vite';
export default defineConfig({ root: 'client', base: './', publicDir: 'public', build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 }, server: { host: true, port: 5173, fs: { allow: ['..'] }, proxy: { '/ws': { target: 'ws://localhost:8080', ws: true } } } });
