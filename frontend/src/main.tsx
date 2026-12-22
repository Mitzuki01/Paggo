import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/lexend'
import './index.css'
import { App } from './App.tsx'
import { removeLegacyKeys, removeStoredPersonalData } from './services/storage'

// Apaga as chaves com o nome antigo (consumiq_*) que ficaram no navegador de quem testou antes.
removeLegacyKeys()
// Apaga CPF e data de nascimento que versões antigas guardavam no navegador (#36).
removeStoredPersonalData()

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
