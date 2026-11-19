import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { initAutoBackupOnClose } from './utils/autoBackup'
import './index.css'

// Register once, before render: the listener simply reads the JWT from
// localStorage at unload time, so it works for every logged-in session.
initAutoBackupOnClose();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
