import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/lexend'
import './index.css'
import { App } from './App.tsx'
import { removeLegacyKeys } from './services/storage'

// Apaga as chaves com o nome antigo (consumiq_*) que ficaram no navegador de quem testou antes.
removeLegacyKeys()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// PWA: registra o service worker só em produção (dev usa cache/network do Vite).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
