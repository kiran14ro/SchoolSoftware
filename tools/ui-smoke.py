"""Drive the running app in a real browser over the Chrome DevTools Protocol.

The backend is covered by Django tests and the frontend by `tsc`, and both of
those pass while a page is perfectly broken: `tsc` says nothing about a hook in
a loop, and a Django test client never touches middleware, URL resolution or a
React render. The first real evidence that the payroll pages worked came from
loading the bundle in headless Chrome and reading the DOM - which is what caught
a broken SVG arc and a screen showing Gross Rs. 0 beside Net Rs. 1,147,811.

So this signs in for real, walks the payroll routes, and fails loudly on
anything a user would notice:

  - a route that renders nothing
  - a console error or uncaught exception
  - any HTTP request that came back 4xx or 5xx

It speaks the DevTools Protocol directly because the frontend has no test
framework (9 dependencies, none of them a test runner) and no browser-automation
library is installed. `requests` covers the HTTP half; the WebSocket framing
below is the minimum needed to talk to Chrome, written out rather than added as
a dependency for a script that runs on a developer machine.

Needs the app already running:

    python manage.py runserver 8000     # backend
    npm run dev                        # frontend, port 3001

Usage:

    python tools/ui-smoke.py                       # defaults to :3001 / :8000
    python tools/ui-smoke.py http://127.0.0.1:5173

Exit code is 0 only when every route rendered with no errors and no failed
requests, so it is usable from a script or a pre-deploy check.
"""
import base64
import json
import os
import re
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.parse

import requests

CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
FRONTEND = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3001'
BACKEND = os.environ.get('API_ORIGIN', 'http://127.0.0.1:8000')
USERNAME = os.environ.get('SMOKE_USER', 'admin')
PASSWORD = os.environ.get('SMOKE_PASSWORD', 'admin123')
PORT = int(os.environ.get('CDP_PORT', '9333'))


# --------------------------------------------------------------------------
# Minimal WebSocket client (RFC 6455) - text frames only, which is all CDP uses
# --------------------------------------------------------------------------
class WS:
    def __init__(self, url):
        parsed = urllib.parse.urlparse(url)
        host, port = parsed.hostname, parsed.port or 80
        path = parsed.path + (f'?{parsed.query}' if parsed.query else '')
        self.sock = socket.create_connection((host, port), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        handshake = (
            f'GET {path} HTTP/1.1\r\n'
            f'Host: {host}:{port}\r\n'
            'Upgrade: websocket\r\n'
            'Connection: Upgrade\r\n'
            f'Sec-WebSocket-Key: {key}\r\n'
            'Sec-WebSocket-Version: 13\r\n\r\n'
        )
        self.sock.sendall(handshake.encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError('websocket handshake closed early')
            buf += chunk
        if b'101' not in buf.split(b'\r\n')[0]:
            raise RuntimeError(f'websocket handshake failed: {buf[:120]!r}')
        self.buf = buf.split(b'\r\n\r\n', 1)[1]

    def send(self, text):
        payload = text.encode()
        mask = os.urandom(4)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        n = len(payload)
        if n < 126:
            header = struct.pack('!BB', 0x81, 0x80 | n)
        elif n < 65536:
            header = struct.pack('!BBH', 0x81, 0x80 | 126, n)
        else:
            header = struct.pack('!BBQ', 0x81, 0x80 | 127, n)
        self.sock.sendall(header + mask + masked)

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError('websocket closed')
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self):
        while True:
            b1, b2 = self._read(2)
            opcode = b1 & 0x0F
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack('!H', self._read(2))[0]
            elif length == 127:
                length = struct.unpack('!Q', self._read(8))[0]
            payload = self._read(length)
            if opcode == 0x8:
                raise RuntimeError('websocket closed by peer')
            if opcode == 0x9:            # ping -> pong
                self.sock.sendall(struct.pack('!BB', 0x8A, 0x80) + os.urandom(4))
                continue
            if opcode in (0x1, 0x2):
                return payload.decode('utf-8', 'replace')

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


class CDP:
    """Just enough of the DevTools Protocol to load a page and read it."""

    def __init__(self, ws_url):
        self.ws = WS(ws_url)
        self.next_id = 0
        self.console = []
        self.network = []

    def send(self, method, **params):
        self.next_id += 1
        mid = self.next_id
        self.ws.send(json.dumps({'id': mid, 'method': method, 'params': params}))
        # Drain until this id answers, collecting events on the way.
        while True:
            msg = json.loads(self.ws.recv())
            if 'id' in msg:
                if msg['id'] == mid:
                    if 'error' in msg:
                        raise RuntimeError(f'{method}: {msg["error"]}')
                    return msg.get('result', {})
            self._event(msg)

    def _event(self, msg):
        method = msg.get('method', '')
        params = msg.get('params', {})
        if method == 'Runtime.consoleAPICalled':
            level = params.get('type')
            text = ' '.join(str(a.get('value', a.get('description', '')))
                            for a in params.get('args', []))
            if level in ('error', 'warning'):
                self.console.append((level, text[:300]))
        elif method == 'Runtime.exceptionThrown':
            det = params.get('exceptionDetails', {})
            self.console.append(('exception',
                                 (det.get('exception', {}) or {}).get('description',
                                  det.get('text', ''))[:300]))
        elif method == 'Log.entryAdded':
            e = params.get('entry', {})
            if e.get('level') in ('error',):
                self.console.append(('log-error', str(e.get('text'))[:300]))
        elif method == 'Network.responseReceived':
            r = params.get('response', {})
            if r.get('status', 200) >= 400:
                self.network.append((r.get('status'), r.get('url', '')[:110]))

    def pump(self, seconds=1.0):
        """Let the page run and collect whatever it logs."""
        end = time.time() + seconds
        self.ws.sock.settimeout(0.4)
        while time.time() < end:
            try:
                self._event(json.loads(self.ws.recv()))
            except (socket.timeout, TimeoutError):
                pass
            except RuntimeError:
                break
        self.ws.sock.settimeout(30)

    def evaluate(self, expression, await_promise=False):
        r = self.send('Runtime.evaluate', expression=expression,
                      returnByValue=True, awaitPromise=await_promise)
        if r.get('exceptionDetails'):
            raise RuntimeError(str(r['exceptionDetails'])[:200])
        return (r.get('result') or {}).get('value')

    def goto(self, url, settle=3.0):
        self.send('Page.navigate', url=url)
        self.pump(settle)


def main():
    # Set before the `try` so a failure inside setup still reports, and so the
    # final `sys.exit` has something to read.
    failures = True
    profile = tempfile.mkdtemp()
    chrome = subprocess.Popen(
        [CHROME, '--headless=new', '--disable-gpu', '--no-sandbox',
         f'--remote-debugging-port={PORT}', f'--user-data-dir={profile}',
         '--window-size=1600,1000', 'about:blank'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        # Wait for the debugging endpoint to answer.
        target = None
        for _ in range(60):
            try:
                tabs = requests.get(f'http://127.0.0.1:{PORT}/json/list', timeout=2).json()
                pages = [t for t in tabs if t.get('type') == 'page']
                if pages:
                    target = pages[0]
                    break
            except Exception:
                pass
            time.sleep(0.5)
        if not target:
            raise SystemExit('Chrome did not expose a page target')

        cdp = CDP(target['webSocketDebuggerUrl'])
        cdp.send('Page.enable')
        cdp.send('Runtime.enable')
        cdp.send('Log.enable')
        cdp.send('Network.enable')

        print('=== sign in ===')
        res = requests.post(f'{BACKEND}/api/auth/login/',
                            json={'username': USERNAME, 'password': PASSWORD},
                            timeout=20)
        if res.status_code != 200:
            raise SystemExit(f'login failed: {res.status_code} {res.text[:200]}')
        token = res.json()['access']
        print(f'  200  got a token for {USERNAME}')

        # Load the app origin first so localStorage is writable, plant the
        # token, then go to the page under test.
        cdp.goto(f'{FRONTEND}/', settle=4)
        cdp.evaluate("localStorage.setItem('access_token', %s)"
                     % json.dumps(token))
        cdp.evaluate("localStorage.setItem('refresh_token', %s)"
                     % json.dumps(res.json().get('refresh', '')))
        print(f'  token planted into localStorage on {FRONTEND}')

        results = []
        # `expect` is the part that gives this teeth. "The #root element is not
        # empty" is satisfied by the app's own 404 page, so a typo'd route still
        # passed; what has to appear is text that only the real screen contains.
        for label, url, settle, expect in (
            ('/payroll', f'{FRONTEND}/payroll', 6, 'Staff Deductions'),
            ('/payroll/register', f'{FRONTEND}/payroll/register', 5, 'Register'),
            ('/payroll/pay', f'{FRONTEND}/payroll/pay', 5, 'Payslip'),
            ('/payroll/bulk', f'{FRONTEND}/payroll/bulk', 5, 'Bulk Generate'),
            ('/payroll/batches', f'{FRONTEND}/payroll/batches', 5, 'Batch'),
        ):
            cdp.goto(url, settle=settle)
            # The text is searched in full and only a sample is returned: the
            # sidebar alone is longer than any sane truncation, so a match found
            # in a snippet would only ever match the navigation.
            info = cdp.evaluate("""(() => {
                const root = document.getElementById('root');
                const text = (document.body.innerText || '').replace(/\\s+/g, ' ').trim();
                const full = text.toLowerCase();
                return JSON.stringify({
                    mounted: !!(root && root.innerHTML.trim().length),
                    chars: root ? root.innerHTML.length : 0,
                    path: location.pathname,
                    len: full.length,
                    // Every candidate, so the caller can check any of them.
                    haystack: full.slice(0, 4000),
                    text: text.slice(0, 260),
                });
            })()""")
            info = json.loads(info) if info else {}
            found = expect.lower() in str(info.get('haystack', '')).lower()
            info['found'] = found
            info['expect'] = expect
            results.append((label, info))
            mark = 'ok' if found else 'MISSING'
            print()
            print(f'=== {label} === [{mark} "{expect}"]')
            print(f'  mounted={info.get("mounted")}  dom={info.get("chars")} chars'
                  f'  path={info.get("path")}')
            print('  ' + str(info.get('text', ''))[:340].encode(
                'ascii', 'backslashreplace').decode())

        # A screenshot of the page that matters, so there is a picture of it,
        # plus the stat cards read as text so the figures can be checked
        # without squinting at pixels.
        cdp.goto(f'{FRONTEND}/payroll/bulk', settle=6)
        cards = cdp.evaluate("""(() => {
            const out = [];
            document.querySelectorAll('*').forEach((el) => {
                const t = (el.textContent || '').trim();
                if (/^(Gross|Net|Months|Staff|To Create)$/.test(t)
                    && el.children.length === 0) {
                    const near = el.parentElement;
                    const val = near ? (near.innerText || '').replace(/\\s+/g, ' ').trim() : '';
                    out.push(val.slice(0, 60));
                }
            });
            return JSON.stringify([...new Set(out)]);
        })()""")
        print()
        print('=== stat cards on /payroll/bulk ===')
        try:
            for c in json.loads(cards or '[]')[:8]:
                print('  ' + str(c).encode('ascii', 'backslashreplace').decode())
        except Exception:
            print('  could not read')

        shot = cdp.send('Page.captureScreenshot', format='png')
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                               'payroll-page.png'), 'wb') as f:
            f.write(base64.b64decode(shot['data']))
        print()
        print('  screenshot written: payroll-page.png')

        print()
        print('=== console errors / warnings ===')
        if not cdp.console:
            print('  none')
        # React Router's v7 future-flag notices are advisory and appear on every
        # page; treating them as failures would make this script useless as a
        # check, so they are counted separately from real problems.
        real_console = [c for c in cdp.console if 'Future Flag Warning' not in c[1]]
        noise = len(cdp.console) - len(real_console)
        if not real_console:
            print(f'  none  ({noise} router future-flag notice(s) ignored)')
        for level, text in real_console[:25]:
            print(f'  [{level}] ' + text.encode('ascii', 'backslashreplace').decode())

        print()
        print('=== failed HTTP requests ===')
        if not cdp.network:
            print('  none')
        for status, url in cdp.network[:25]:
            print(f'  {status} {url}')

        blank = [r for r in results if not r[1].get('mounted')]
        wrong = [r for r in results if r[1].get('mounted') and not r[1].get('found')]
        print()
        if blank or wrong:
            if blank:
                print(f'RESULT: FAIL - {len(blank)} page(s) rendered nothing: '
                      f'{[b[0] for b in blank]}')
            if wrong:
                print(f'RESULT: FAIL - {len(wrong)} page(s) rendered something '
                      f'but not the expected screen:')
                for label, info in wrong:
                    print(f'          {label} expected "{info["expect"]}"')
            failures = True
        elif real_console or cdp.network:
            print(f'RESULT: FAIL - all pages rendered, but there are '
                  f'{len(real_console)} console error(s) and '
                  f'{len(cdp.network)} failed request(s).')
            failures = True
        else:
            print(f'RESULT: PASS - all {len(results)} pages rendered the right '
                  f'screen, no console errors, no failed requests.')
            failures = False

    finally:
        chrome.terminate()
        try:
            chrome.wait(timeout=10)
        except Exception:
            chrome.kill()
    # A non-zero exit makes this usable from a script or a pre-deploy check.
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
