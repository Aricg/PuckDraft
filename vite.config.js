import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// The API lives in server.js. While developing, run it next to Vite: see the README.
const api = 'http://127.0.0.1:3000';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: { '/api': api, '/auth': api, '/uploads': api },
  },
});
