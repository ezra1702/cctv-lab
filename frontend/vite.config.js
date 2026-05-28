import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: true, // Listen on all local interfaces to allow local network access
    allowedHosts: true, // Allow dynamic localtunnel or ngrok hosts
    proxy: {
      '/api': 'http://localhost:5000',
      '/stream': {
        target: 'ws://localhost:5000',
        ws: true
      }
    }
  }
});
