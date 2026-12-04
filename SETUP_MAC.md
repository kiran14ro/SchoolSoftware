# SchoolSoftware — MacBook ma chalaune tarika

**छोटो उत्तर:** `start.bat` Windows batch file हो, macOS मा चल्दैन। यसको सट्टा `start_mac.sh` प्रयोग गर्नुहोस्।

**Offline-first:** `backend/venv_mac/` र `frontend/node_modules/` project सँगै छन्। Script ले कहिल्यै `pip install` वा `npm install` गर्दैन, त्यसैले इन्टरनेट नभए पनि सुरु हुन्छ। Google Fonts CDN हटाइएको छ; AI पनि offline मा local school data बाट उत्तर दिन्छ।

## 1) एक पटक मात्र — prerequisites install गर्नुहोस्

यो Mac मा sudo password नभएकोले Homebrew लाई **user-space** मा राखिएको छ:

```
~/.homebrew/bin/brew
```

PATH मा थप্ন चाहेमा `~/.zprofile` मा यो राख्नुहोस्:

```bash
export PATH="$HOME/.homebrew/bin:$PATH"
export PATH="$(echo $HOME/.homebrew/opt/postgresql@*/bin | head -1):$PATH"
```

अहिले यो Mac मा install भएका छन् (sudo बिना):

| Software | ठेगाना |
|---|---|
| Python 3.12 | `~/.homebrew/bin/python3.12` |
| Node 20 + npm 10 | `~/.local/node/bin` (prebuilt binary) |
| PostgreSQL 16 | `~/.homebrew/opt/postgresql@16/bin` |
| pango | `~/.homebrew` (Homebrew) |

`~/.zprofile` मा यो राख्नुहोस् (वा `start_mac.sh` चलाउँदा यो आफै PATH मा थप्छ):

```bash
export PATH="$HOME/.local/node/bin:$PATH"
export PATH="$HOME/.homebrew/bin:$PATH"
export PATH="$HOME/.homebrew/opt/postgresql@16/bin:$PATH"
```

`start_mac.sh` ले यी सबै PATH आफै सेट गर्छ, त्यसैले manually गर्नै पर्दैन।

- **Python 3.10+** — Django backend को लागि
- **Node 18+** — React/Vite frontend को लागि
- **PostgreSQL** — project को database (SQLite होइन; `examination` migration मा PostgreSQL-specific SQL छ)
- **pango** — PDF/receipt generation (weasyprint) को लागि
- Redis चाहिँ अहिले आवश्यक छैन (`USE_REDIS_CACHE` off छ)

## 2) Project chalauनुहोस्

**Finder बाट (सजिलो):** `/Users/alex/schoolSoftware/schoolSoftware` खोलेर **`Start SchoolSoftware.command`** मा double-click गर्नुहोस्। Terminal खुलेर सबै आफै सुरु हुन्छ र browser पनि खुल्छ।

**Terminal बाट भने:**

```bash
cd /Users/alex/schoolSoftware/schoolSoftware
bash start_mac.sh
```

यो script ले automatically:

1. Backend/Frontend का लागि सबै dependencies **offline bundle** बाट प्रयोग गर्छ (कुनै install चाहिँदैन)
2. PostgreSQL start गर्छ (चलेको छैन भने)
3. `backend/.env` भित्रको `DATABASE_URL` बाट user/password/db पढेर Postgres role + database बनाउँछ
4. पुरानो run ले ओगटेको `:8000` / `:3001` ports खाली गर्छ
5. `migrate` गर्छ, login users र **Auto (Free) AI** तयार गर्छ
6. Backend (`:8000`) र Frontend (`:3001`) दुवै start गर्छ
7. दुवै server तयार भएपछि **browser आफै खोलेर login page** देखाउँछ

खुल्ने ठेगाना: **http://localhost:3001/login** (auto-login नभए manually login गर्नुहोस्)

```
accountant / accountant123
admin      / admin123
```

रोक्न: terminal मा `Ctrl+C`।  
Logs: `backend_mac.log`, `frontend_mac.log`।

## 3) पुरानो data restore गर्ने (button छ ✅)

UI मा जानुहोस्:

```
http://localhost:3001/settings  (sidebar → System → System Settings)  →  Backup tab  →  "♻️ Restore old database"
```

त्यहाँ `backend/db_backups/backups/backup_*.json` भएको सबै पुराना full backup देखिन्छन्।  
फाइल छानेर **"♻️ Restore old data"** थिचेपछि confirm सोध्छ र पुरानो डाटा ल्याउँछ (हालको डाटा overwrite हुन्छ)।

- restore भएपछिlogin नयाँ/पुरानो दुवै काम गर्छ: `admin / admin123`, `accountant / accountant123`
- `financials_wipe_*.json` जस्ता आंशिक (financials-only) dump लाई **अलगै restore गर्न मिल्दैन** — त्यसमा students/academic-year IDs हुँदैनन्। त्यसैले UI मा full `backup_*.json` मात्र देखाइन्छ।
- CLI बाट गर्न चाहेमा:

```bash
cd /Users/alex/schoolSoftware/schoolSoftware/backend
./venv_mac/bin/python manage.py loaddata db_backups/backups/backup_20261120_155558_637.json
```

## 4) Manually चलाउन चाहेमा (script नचलाइकन)

```bash
# Terminal 1 — database
brew services start postgresql@16

# Terminal 2 — backend (bundled venv, no install)
cd /Users/alex/schoolSoftware/schoolSoftware/backend
./venv_mac/bin/python manage.py migrate --noinput
./venv_mac/bin/python manage.py runserver 0.0.0.0:8000 --noreload

# Terminal 3 — frontend (bundled node_modules, no install)
cd /Users/alex/schoolSoftware/schoolSoftware/frontend
./node_modules/.bin/vite --host 0.0.0.0 --port 3001
```

## सामान्य समस्या

| समस्या | समाधान |
|---|---|
| `brew: command not found` | Homebrew install गरेर PATH मा थप्नुहोस् (install script ले बताउँछ) |
| `pg_isready` fail | `brew services start postgresql@16` |
| `psycopg` / port 5432 error | `.env` को DB user/password र Postgres role मिलाउनुहोस् |
| Vite esbuild error | आवश्यक macOS binary (`@esbuild/darwin-arm64` वा `darwin-x64`) `frontend/node_modules` मा छ कि जाँच गर्नुहोस्; काम गर्ने copy बाट `node_modules` फर्काउनुहोस् |
| Port 3001/8000 occupied | अर्को process बन्द गर्नुहोस् वा `lsof -i :3001` ले हेर्नुहोस् |
