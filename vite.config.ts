import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Dois pontos de entrada: a interface (popup + painel lateral compartilham o mesmo HTML)
// e o service worker. Nomes de saída fixos porque o manifest os referencia diretamente.
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome120',
    sourcemap: mode === 'development',
    minify: mode !== 'development',
    modulePreload: false,
    rollupOptions: {
      input: {
        app: resolve(import.meta.dirname, 'app.html'),
        background: resolve(import.meta.dirname, 'src/background/index.ts'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js'),
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
}));
