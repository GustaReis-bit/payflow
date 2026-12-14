import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  envDir: '../..',
  plugins: [react(), tailwindcss()],
  // Porta fixa: precisa bater com WEB_ORIGIN, a única origem liberada no CORS da API.
  server: { port: 5173, strictPort: true },
});
