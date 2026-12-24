import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { ApiError } from './api/client'
import { Oops, reloadForUpdate } from './shell/Oops'
import './styles/fonts.css'
import './styles/app.css'

window.addEventListener('vite:preloadError', e => { if (reloadForUpdate()) e.preventDefault() })

/** Try once more after a dropped connection, never after a clear answer such as "not found". */
const retry = (n: number, e: Error) => n < 1 && !(e instanceof ApiError && e.status >= 400 && e.status < 500)
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry, refetchOnWindowFocus: false } } })
createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><BrowserRouter><Oops><App /></Oops></BrowserRouter></QueryClientProvider></StrictMode>,
)
