import '@fontsource-variable/bodoni-moda'
import '@fontsource-variable/hanken-grotesk'
import './styles/index.css'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './app/install'

createRoot(document.getElementById('root')!).render(<App />)
