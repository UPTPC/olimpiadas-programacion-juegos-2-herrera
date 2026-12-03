import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // Rutas relativas obligatorias para despliegue en GitHub Pages
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser']
        }
      }
    }
  }
});
