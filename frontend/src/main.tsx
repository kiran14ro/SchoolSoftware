import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { initAutoBackupOnClose } from './utils/autoBackup'
import './index.css'

// Every launch from the start script opens /login?fresh=1: drop any JWT left
// over from a previous run so the login page is always shown first.
const launchUrl = new URL(window.location.href);
if (launchUrl.searchParams.get('fresh') === '1') {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  launchUrl.searchParams.delete('fresh');
  window.history.replaceState(
    {},
    '',
    launchUrl.pathname + (launchUrl.search || '') + launchUrl.hash,
  );
}

// Register once, before render: the listener simply reads the JWT from
// localStorage at unload time, so it works for every logged-in session.
initAutoBackupOnClose();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
