import { defineConfig } from 'vite';

export default defineConfig({
  // Caminhos relativos: a pasta dist/ funciona em qualquer subdiretório.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
