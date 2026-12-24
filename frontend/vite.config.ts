import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    global: 'globalThis',
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/websocket': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        ws: true,
      },
      '/service-health/gateway': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        rewrite: () => '/actuator/health',
      },
      '/service-health/user': {
        target: 'http://localhost:8081',
        changeOrigin: true,
        rewrite: () => '/actuator/health',
      },
      '/service-health/market': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        rewrite: () => '/actuator/health',
      },
      '/service-health/order': {
        target: 'http://localhost:8083',
        changeOrigin: true,
        rewrite: () => '/actuator/health',
      },
      '/service-health/portfolio': {
        target: 'http://localhost:8084',
        changeOrigin: true,
        rewrite: () => '/actuator/health',
      },
      '/service-health/notification': {
        target: 'http://localhost:8085',
        changeOrigin: true,
        rewrite: () => '/actuator/health',
      },
      '/service-health/ai': {
        target: 'http://localhost:8086',
        changeOrigin: true,
        rewrite: () => '/health',
      },
    },
  },
});
