import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/lexend'
import './index.css'
import { App } from './App.tsx'
import { removeLegacyKeys, removeStoredPersonalData } from './services/storage'
import { initLang } from './i18n'

// Apaga as chaves com o nome antigo (consumiq_*) que ficaram no navegador de quem testou antes.
removeLegacyKeys()
// Apaga CPF e data de nascimento que versões antigas guardavam no navegador (#36).
removeStoredPersonalData()
// Marca o idioma escolhido no <html lang> (#17).
initLang()

// As telas internas são baixadas sob demanda (#37). Depois de um deploy novo, os arquivos da versão
// antiga deixam de existir: quem estava com o app aberto recarrega UMA vez para pegar a versão nova,
// em vez de ficar com a tela em branco. (Se falhar de novo logo em seguida, deixa o erro aparecer.)
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('paggo_chunk_reload') ?? 0)
    if (Date.now() - last < 10_000) return
    sessionStorage.setItem('paggo_chunk_reload', String(Date.now()))
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})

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
