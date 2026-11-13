import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/plus-jakarta-sans'
import 'katex/dist/katex.min.css'
import './index.css'
import App from './App.jsx'
import Splash from './components/Splash.jsx'
import { VaultProvider } from './lib/vault.jsx'

createRoot(document.getElementById('root')).render(
  <VaultProvider>
    <Splash />
    <App />
  </VaultProvider>
)
