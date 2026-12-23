import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Rolldown (vite 8): separa os vendors pesados em chunks paralelos —
    // o navegador baixa react/recharts/icons em paralelo com o código do app.
    // Os gráficos (charts) só são pedidos quando o Início abre: as telas internas são carregadas
    // sob demanda (React.lazy no App e no HomeLayout, #37). `codeSplitting` substitui o antigo
    // `advancedChunks`, que o Rolldown marcou como obsoleto.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[/](react|react-dom|scheduler|react-router[^/]*)[/]/ },
            { name: 'charts', test: /node_modules[/](recharts|d3-[^/]*)[/]/ },
            { name: 'icons', test: /node_modules[/]react-icons[/]/ },
            { name: 'motion', test: /node_modules[/](motion|framer-motion)[/]/ },
          ],
        },
      },
    },
  },
  server: {
    // Túneis de apresentação (trycloudflare etc.) trocam de hostname a cada execução.
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
