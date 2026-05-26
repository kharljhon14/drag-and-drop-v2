import path from 'path';
import fs from 'fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const isDev = command === 'serve';

  return {
    plugins: [
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true
      }),
      react(),
      tailwindcss()
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src')
      }
    },
    server: isDev
      ? {
          host: 'dev.zesty.io',
          port: 5173,
          https: {
            key: fs.readFileSync(path.resolve(__dirname, './certs/dev.zesty.io-key.pem')),
            cert: fs.readFileSync(path.resolve(__dirname, './certs/dev.zesty.io.pem'))
          }
        }
      : undefined
  };
});
