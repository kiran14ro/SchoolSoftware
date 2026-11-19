import { API_URL } from './constants';

/**
 * Fire-and-forget backup when the user closes the tab/window.
 *
 * `navigator.sendBeacon` is the browser API built for this exact case: the
 * request is queued and survives the page being torn down.  It cannot set an
 * Authorization header or a CSRF token, so the JWT is sent in a text/plain
 * body (a "simple" CORS request, so no preflight) and the backend verifies it.
 *
 * `pagehide` is used instead of `beforeunload`: it fires on tab close, browser
 * close and mobile navigation, and only once per document lifecycle, which
 * avoids sending two beacons on a normal unload.  Refresh/page navigation also
 * fire it, so the backend throttles repeat backups.
 */
const AUTO_BACKUP_URL = `${API_URL.replace(/\/+$/, '')}/backup/auto/`;

let registered = false;

function sendAutoBackup() {
  const token = localStorage.getItem('access_token');
  if (!token || typeof navigator.sendBeacon !== 'function') return;

  const body = new Blob([JSON.stringify({
    token,
    // Used by the backend when the access token has already expired.
    refresh: localStorage.getItem('refresh_token') || '',
  })], {
    type: 'text/plain;charset=UTF-8',
  });
  navigator.sendBeacon(AUTO_BACKUP_URL, body);
}

export function initAutoBackupOnClose() {
  if (registered || typeof window === 'undefined') return;
  registered = true;
  window.addEventListener('pagehide', sendAutoBackup);
}
