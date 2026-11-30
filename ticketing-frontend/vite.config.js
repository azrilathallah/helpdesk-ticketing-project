import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'


// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/ticketing/',
  server: {
    allowedHosts: ['qas-ibsapps.ibsmulti.com', '172.19.8.110'],
    watch: process.env.CHOKIDAR_USEPOLLING === 'true'
      ? { usePolling: true, interval: 500 }
      : undefined,
  },
})
