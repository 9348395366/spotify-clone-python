import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      // forward API and static asset requests to the Flask backend during dev
      '/api': 'http://localhost:5000',
      '/music': 'http://localhost:5000',
      '/assets': 'http://localhost:5000',
      '/verify_mobile': 'http://localhost:5000',
      '/favorite': 'http://localhost:5000',
      '/favorites': 'http://localhost:5000',
      '/ai_query': 'http://localhost:5000'
    }
  }
})
