import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import App from '../src/App'
import { Oops } from '../src/shell/Oops'
import '../src/styles/fonts.css'
import '../src/styles/app.css'
import './preview.css'
import { Start, Strip, type Begin } from './Start'

// Nothing survives a reload, so every visit starts at the front door.
if (window.location.pathname !== import.meta.env.BASE_URL) window.history.replaceState(null, '', import.meta.env.BASE_URL)
const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchOnWindowFocus: false } } })

function Preview() {
  const [on, setOn] = useState<Begin | null>(null)
  if (!on) return <Start onBegin={b => { window.history.replaceState(null, '', import.meta.env.BASE_URL.replace(/\/$/, '') + b.path); setOn(b) }} />
  return <BrowserRouter basename={import.meta.env.BASE_URL}><Oops><App /></Oops><Strip demo={on.demo} /></BrowserRouter>
}
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}><Preview /></QueryClientProvider></StrictMode>)
