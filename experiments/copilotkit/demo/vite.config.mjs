import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({ server: { host: '127.0.0.1', port: 5173, strictPort: true,
  fs: { strict:true, allow:[fileURLToPath(new URL('.',import.meta.url))] },
  proxy: { '/api/copilotkit': { target: 'http://127.0.0.1:8200' }, '/api/playground': { target: 'http://127.0.0.1:8200' }, '/api/guidance': { target: 'http://127.0.0.1:8200' } } } });
