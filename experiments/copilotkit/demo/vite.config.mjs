import { defineConfig } from 'vite';
export default defineConfig({ server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api/copilotkit': { target: 'http://127.0.0.1:8200' }, '/api/playground': { target: 'http://127.0.0.1:8200' } } } });
