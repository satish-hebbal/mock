import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './rfrnc.css'
import { RfrncApp } from './RfrncApp'
import { initAnalytics } from '../lib/analytics'
import { loadCatalog } from './data'

// rfrnc.html already preloads the catalog; starting the parse here means it is
// usually ready by the time React first asks for it
void loadCatalog()
initAnalytics()

// /rfrnc/logo is a scratch page for trying the wordmark in other fonts
const LogoLab = lazy(() => import('./LogoLab').then((m) => ({ default: m.LogoLab })))
const lab = /^\/rfrnc\/logo\/?$/.test(location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {lab ? (
      <Suspense fallback={null}>
        <LogoLab />
      </Suspense>
    ) : (
      <RfrncApp />
    )}
  </StrictMode>,
)
