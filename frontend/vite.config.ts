import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({plugins:[react(),tailwindcss()],server:{port:5173,strictPort:true,watch:{ignored:['**/test-results/**','**/playwright-report/**']},proxy:{'/api':'http://127.0.0.1:8100'}},build:{rollupOptions:{output:{manualChunks:{charts:['recharts'],forms:['react-hook-form','zod','@hookform/resolvers'],vendor:['react','react-dom','react-router-dom','@tanstack/react-query']}}}},test:{environment:'jsdom',setupFiles:['./src/test-setup.ts'],include:['src/**/*.test.{ts,tsx}']}});

