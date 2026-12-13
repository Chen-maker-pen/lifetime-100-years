import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        thazin: fileURLToPath(new URL('./thazin.html', import.meta.url)),
        farm: fileURLToPath(new URL('./farm.html', import.meta.url)),
        mandalay: fileURLToPath(new URL('./mandalay.html', import.meta.url)),
      },
    },
  },
});
