import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run build` writes the UI straight into the Java resources folder,
// so `mvn package` bundles it inside devtracker.jar.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: '../backend/src/main/resources/web',
    emptyOutDir: true,
    target: 'es2020', // JavaFX 21 WebView supports it; less down-converted code = smaller files
    chunkSizeWarningLimit: 2000,
  },
  server: {
    port: 5173,
    // during development the Java API runs on port 7070 (see run-dev.bat)
    proxy: { '/api': 'http://127.0.0.1:7070' },
  },
});
