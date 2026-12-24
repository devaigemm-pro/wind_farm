import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@nivo')) return 'vendor-nivo'
          if (id.includes('d3-') || id.includes('d3/')) return 'vendor-d3'
          if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion'
          if (id.includes('@radix-ui')) return 'vendor-radix'
          if (id.includes('@tanstack')) return 'vendor-tanstack'
          if (id.includes('node_modules/ol/') || id.includes('node_modules/rbush') || id.includes('node_modules/quickselect')) return 'vendor-ol'
          if (id.includes('node_modules/zod')) return 'vendor-zod'
          if (id.includes('node_modules/recharts') || id.includes('node_modules/victory-vendor')) return 'vendor-recharts'
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react-router') || id.includes('node_modules/scheduler')) return 'vendor-react'
        },
      },
    },
  },
})
