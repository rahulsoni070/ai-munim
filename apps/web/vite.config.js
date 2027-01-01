import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // While developing, the website (5173) passes every /api call to Express (4000).
    // So the browser sees ONE address, and the login cookie just works.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:4000' },
  },
});
