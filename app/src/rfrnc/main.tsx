import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './rfrnc.css'
import { RfrncApp } from './RfrncApp'
import { initAnalytics } from '../lib/analytics'
import { loadCatalog } from './data'

// rfrnc.html already preloads the catalog; starting the parse here means it is
// usually ready by the time React first asks for it
void loadCatalog()
initAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RfrncApp />
  </StrictMode>,
)
