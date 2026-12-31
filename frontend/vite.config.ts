import { defineConfig } from 'vite';

const FRONTEND_PORT = 5410;
const BACKEND_PORT = Number(process.env.FORMBLOCKS_BACKEND_PORT) || 8410;

const proxy = {
  '/api': {
    target: `http://127.0.0.1:${BACKEND_PORT}`,
    changeOrigin: true,
    ws: true,
  },
};

export default defineConfig({
  root: '.',
  publicDir: 'public',
  server: {
    port: FRONTEND_PORT,
    host: false,
    strictPort: true,
    proxy,
  },
  preview: {
    port: FRONTEND_PORT + 1,
    host: false,
    strictPort: true,
    proxy,
  },
  build: {
    outDir: 'dist',
    sourcemap: process.env.FORMBLOCKS_MAPS === '1',
    target: 'es2022',
  },
});
