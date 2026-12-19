import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), tailwindcss()],
  build: {
    cssMinify: 'esbuild',
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['my-budget'],
    proxy: {
      '/api': 'http://127.0.0.1:8083',
    },
  },
})