// Primero que todo: el aviso de "se puede instalar" del navegador llega una sola vez.
import './lib/instalar'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { initServiceWorker } from './lib/sw-update'
import { aplicarPreferenciaTema, leerPreferenciaTema, seguirTemaDelSistema } from './lib/tema'

// Tema antes del primer render: sin parpadeo. Por defecto sigue el modo
// claro u oscuro del celular; en Ajustes se puede fijar. Ver src/lib/tema.ts.
aplicarPreferenciaTema(leerPreferenciaTema())
seguirTemaDelSistema()

// Registro del service worker + aviso de actualización (ver sw-update.ts).
initServiceWorker()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
