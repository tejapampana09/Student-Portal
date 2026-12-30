import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  build: { target: ['chrome90', 'safari15'], assetsInlineLimit: 0 },
  server: { fs: { allow: [fileURLToPath(new URL('../', import.meta.url))] } },
});
